package httpapi

import (
	"embed"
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

//go:embed web
var assets embed.FS

func New(service world.Service, n int) http.Handler {
	r := gin.New()
	r.Use(gin.Recovery())
	r.GET("/", func(c *gin.Context) {
		page, err := assets.ReadFile("web/index.html")
		if err != nil {
			c.Status(500)
			return
		}
		c.Data(200, "text/html; charset=utf-8", page)
	})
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
	return r
}

func respond(c *gin.Context, status int, w world.World, err error) {
	switch {
	case err == nil:
		c.JSON(status, w)
	case errors.Is(err, world.ErrMissing):
		c.JSON(404, gin.H{"error": err.Error()})
	case errors.Is(err, world.ErrInvalid):
		c.JSON(400, gin.H{"error": err.Error()})
	default:
		log.Printf("world: %v", err)
		c.JSON(500, gin.H{"error": "storage error"})
	}
}
