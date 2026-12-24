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
	api.POST("/worlds", func(c *gin.Context) {
		var input struct {
			Name string `json:"name"`
		}
		d := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 4096))
		d.DisallowUnknownFields()
		if c.ContentType() != "application/json" || d.Decode(&input) != nil || d.Decode(new(any)) != io.EOF {
			c.JSON(400, gin.H{"error": "expected JSON with name"})
			return
		}
		w, err := service.Create(c.Request.Context(), input.Name)
		respond(c, 201, w, err)
	})
	api.GET("/worlds/:id", func(c *gin.Context) {
		id, err := strconv.ParseInt(c.Param("id"), 10, 64)
		if err != nil || id < 1 {
			c.JSON(400, gin.H{"error": "invalid id"})
			return
		}
		w, err := service.Get(c.Request.Context(), id)
		respond(c, 200, w, err)
	})
	api.Match([]string{"GET", "POST"}, "/worlds/:id/game", func(c *gin.Context) {
		id, err := strconv.ParseInt(c.Param("id"), 10, 64)
		if err != nil || id < 1 {
			c.JSON(400, gin.H{"error": "invalid id"})
			return
		}
		ctx := c.Request.Context()
		if c.Request.Method == "GET" {
			g, e := service.Load(ctx, id)
			respond(c, 200, g, e)
			return
		}
		var cmd world.Command
		d := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 4096))
		d.DisallowUnknownFields()
		if c.ContentType() != "application/json" || d.Decode(&cmd) != nil || d.Decode(new(any)) != io.EOF {
			c.JSON(400, gin.H{"error": "invalid command"})
			return
		}
		g, e := service.Play(ctx, id, cmd)
		respond(c, 200, g, e)
	})
	return r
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
