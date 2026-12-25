package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"

	"ai-terrarium/internal/world"
)

func New(service world.Service, n int) http.Handler {
	r := gin.New()
	r.Use(gin.Recovery())
	registerWeb(r)
	api := r.Group("/api")
	if n > 0 {
		limiter := rate.NewLimiter(rate.Limit(n), n)
		api.Use(func(c *gin.Context) {
			if !limiter.Allow() {
				c.AbortWithStatusJSON(429, gin.H{"error": "rate limited"})
			}
		})
	}
	api.GET("/modes", func(c *gin.Context) { c.JSON(200, world.Modes()) })
	api.GET("/challenges", func(c *gin.Context) {
		entries, err := service.Challenges(c.Request.Context())
		respond(c, 200, entries, err)
	})
	api.POST("/worlds", func(c *gin.Context) {
		var input struct {
			Name string `json:"name"`
			Mode string `json:"mode"`
		}
		if !decode(c, &input) {
			return
		}
		w, err := service.CreateWithMode(c.Request.Context(), input.Name, input.Mode)
		respond(c, 201, w, err)
	})
	worlds := api.Group("/worlds/:id", func(c *gin.Context) {
		id, err := strconv.ParseInt(c.Param("id"), 10, 64)
		if err != nil || id < 1 {
			c.AbortWithStatusJSON(400, gin.H{"error": "invalid id"})
			return
		}
		c.Set("id", id)
	})
	worlds.GET("", func(c *gin.Context) {
		w, err := service.Get(c.Request.Context(), c.GetInt64("id"))
		respond(c, 200, w, err)
	})
	worlds.Match([]string{"GET", "POST"}, "/game", func(c *gin.Context) {
		ctx, id := c.Request.Context(), c.GetInt64("id")
		var g world.Game
		var err error
		if c.Request.Method == "GET" {
			g, err = service.Load(ctx, id)
		} else {
			var cmd world.Command
			if !decode(c, &cmd) {
				return
			}
			g, err = service.Play(ctx, id, cmd)
		}
		// Large, immutable recordings travel only when the notebook requests them.
		g.Archive = nil
		respond(c, 200, g, err)
	})
	worlds.GET("/archive", func(c *gin.Context) {
		revision, err := strconv.Atoi(c.Query("revision"))
		if err != nil || revision < 0 {
			respond(c, 400, nil, world.ErrAction)
			return
		}
		g, err := service.Load(c.Request.Context(), c.GetInt64("id"))
		if err == nil && revision != g.Revision {
			err = world.ErrConflict
		}
		if err != nil {
			respond(c, 400, nil, err)
			return
		}
		respond(c, 200, g.Playback(), nil)
	})
	worlds.POST("/ask", func(c *gin.Context) {
		var q world.Question
		if !decode(c, &q) {
			return
		}
		answer, err := service.Ask(c.Request.Context(), c.GetInt64("id"), q)
		respond(c, 200, answer, err)
	})
	return r
}

func decode(c *gin.Context, target any) bool {
	d := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 4096))
	d.DisallowUnknownFields()
	if c.ContentType() != "application/json" || d.Decode(target) != nil || d.Decode(new(any)) != io.EOF {
		c.JSON(400, gin.H{"error": "invalid request"})
		return false
	}
	return true
}

func respond(c *gin.Context, status int, w any, err error) {
	switch {
	case err == nil:
		c.JSON(status, w)
	case errors.Is(err, world.ErrMissing):
		c.JSON(404, gin.H{"error": err.Error()})
	case errors.Is(err, world.ErrConflict):
		c.JSON(409, gin.H{"error": err.Error()})
	case errors.Is(err, world.ErrInvalid), errors.Is(err, world.ErrAction):
		c.JSON(400, gin.H{"error": err.Error()})
	default:
		log.Printf("world: %v", err)
		c.JSON(500, gin.H{"error": "storage error"})
	}
}
