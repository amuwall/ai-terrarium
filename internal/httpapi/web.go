//go:build frontend

package httpapi

import (
	"embed"
	"io/fs"
	"net/http"

	"github.com/gin-gonic/gin"
)

//go:embed all:web/dist
var assets embed.FS

func registerWeb(r *gin.Engine) {
	index, err := assets.ReadFile("web/dist/index.html")
	if err != nil {
		panic(err)
	}
	home := func(c *gin.Context) {
		c.Header("Cache-Control", "no-cache")
		c.Data(http.StatusOK, "text/html; charset=utf-8", index)
	}
	r.GET("/", home)
	r.HEAD("/", home)
	files, err := fs.Sub(assets, "web/dist/assets")
	if err != nil {
		panic(err)
	}
	r.StaticFS("/assets", http.FS(files))
}
