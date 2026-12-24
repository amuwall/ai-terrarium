//go:build !frontend

package httpapi

import "github.com/gin-gonic/gin"

// Keep backend development independent of Node and generated files.
func registerWeb(r *gin.Engine) {
	r.GET("/", func(c *gin.Context) {
		c.String(200, "AI Terrarium API · 请运行 make dev 启动前端，或使用 make build 构建完整应用。")
	})
}
