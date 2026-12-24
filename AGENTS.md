# 仓库贡献指南

## 项目范围

AI Terrarium 是在浏览器中运行的单机像素风生态模拟沙盒游戏。Phaser 呈现交互地图，Go 引擎推进生态模拟并通过 SQLite 保存快照。可选模型配置见 README。

- [README](README.md) 说明当前功能、环境搭建、启动和部署方式。
- [创意文档](docs/creativity.md) 定义模拟规则、AI 职责、首版（MVP）物种和后续规划。
- [LICENSE](LICENSE) 包含 MIT 许可证全文。

## 代码组织与边界

前后端在同一仓库开发。发布时由 Go 嵌入前端构建产物，Linux 上只需运行单个静态可执行文件 `ai-terrarium`。

- `frontend/` 使用 TypeScript 7 严格模式、Phaser 3、原生 HTML/CSS 和 Vite 8。`src/main.ts` 负责页面交互，`src/game/` 放场景，`src/api/` 封装同源 `/api` 请求。不要在前端源码中写死后端主机或端口。
- `cmd/app/` 处理 Cobra 命令、Viper 配置和信号。`internal/app/` 组装依赖，管理 HTTP 超时和优雅停机。
- `internal/httpapi/` 负责 Gin 路由、输入校验、错误映射和静态资源。修改资源路由时，确保缺失的资源和未知 API 返回 404。
- `internal/world/` 定义业务规则和存储接口，保持独立于 Gin 和 SQLite 驱动。
- `internal/sqlite/` 使用 `database/sql` 和 `mattn/go-sqlite3`，通过 CGO 编入 SQLite。保持读写池分离、写事务串行化和每条物理连接的 PRAGMA 设置。当前直接初始化表结构，不使用 ORM 或版本迁移。
- `configs/` 存放配置示例，`deploy/` 存放 systemd 单元、可选的 Litestream 配置和恢复脚本。

## 模拟进度与存档

完整模拟进度由 Go 后端统一保存到 SQLite。前端通过 API 请求保存和加载进度，后端通过业务层定义的存储接口读写数据。一次存档涉及的世界时间、环境和生物状态应在同一事务中提交，确保读档时各项状态对应同一模拟时刻。

## 本地开发

以下命令均从仓库根目录执行。完整构建需要 Go 1.27.5、Make、GCC、静态 libc 开发库、Node.js 和 npm，版本要求见 [README](README.md)。

1. 在第一个终端运行 `go run ./cmd/app serve --db dev.db`。默认监听 `127.0.0.1:8080`，此时首页只显示开发提示。
2. 在第二个终端运行 `make dev`，打开 <http://127.0.0.1:5173/>。Vite 将 `/api` 转发到 Go 服务，操作会写入上一步指定的数据库。自定义地址可用 `API_TARGET=http://127.0.0.1:9000 make dev`。

使用 npm 管理前端依赖，变更依赖时同步更新 `frontend/package.json` 和 `frontend/package-lock.json`。使用项目本地的 TypeScript 编译器。不要编辑或提交 `frontend/node_modules/`、`internal/httpapi/web/dist/`、根目录可执行文件或本地数据库。Vite 每次构建都会清空输出目录。

## 按改动范围验证

| 改动范围 | 检查方式 |
| --- | --- |
| Go 代码 | 用 `gofmt` 格式化修改的文件，运行 `go test -race ./...` 和 `go vet ./...`。默认不包含嵌入前端的代码。 |
| 前端代码 | `make frontend` 自动准备依赖，执行 `tsc --noEmit` 和 Vite 构建。已有依赖时可用 `npm --prefix frontend run check` 单独检查类型。 |
| 嵌入资源或完整交付 | 先运行 `make test build`，再运行 `go vet -tags frontend ./...`。前者构建前端、执行带 `frontend` 标签的 Go 竞态测试并生成静态程序。 |
| 可见界面或前后端联调 | 用浏览器验证开发代理和 `./ai-terrarium serve --db dev.db` 提供的嵌入页面。检查桌面与移动布局、资源加载和相关 API 请求。 |

Go 测试使用标准库 `testing`，数据库放在 `t.TempDir()` 下。修复缺陷时先补能复现问题的回归测试，再修复并复测。浏览器回归用例位于 `frontend/tests/game.cjs`。使用临时数据库启动服务后，运行 `npm --prefix frontend run test:browser`。默认连接 Vite，测试嵌入页面时设置 `GAME_URL=http://127.0.0.1:8080`。安装 Chromium 和调整视口的步骤见 README。

## 文档检查

变更构建、启动或测试流程时，同步更新本指南和 README。提交文档改动前，在仓库根目录运行以下命令。

- `git status --short` 查看已暂存、未暂存和未跟踪的文件。
- `git diff --check` 检查已跟踪文件的未暂存改动是否存在空白字符错误。
- `git diff --cached --check` 检查已暂存的改动是否存在空白字符错误，包括新加入暂存区的文件。

预览修改后的 Markdown，逐一确认相对链接可用。修改 `README.md` 时，请对照创意文档核实内容，尤其要检查首版功能范围是否一致。

## 文档风格与命名

面向玩家的文档使用简体中文，统一使用 **AI Terrarium** 和 **Life Story** 两个名称。Markdown 标题应概括本节内容，仓库内的链接使用相对路径。新增设计文档的文件名使用小写英文单词，单词间用连字符分隔，例如 `docs/animal-memory.md`。明确标注待定的技术选型和计划中的功能。

## 模拟与测试

由确定性模拟引擎负责推进时间、处理移动、判断资源是否可用并验证行动是否合法。AI 可以建议行动、叙述已核实的事件。即使 AI 服务不可用，生物也应能继续觅食、休息等基本生存活动。

编写模拟测试时，固定初始条件，并在测试名称中说明预期行为。例如，兔子回到食物已耗尽的地点时，能量不应增加，系统也不应生成进食事件。

## 提交与合并请求

提交标题使用类型前缀和简短的中文说明，例如 `docs: 说明记忆如何影响兔子的觅食行为`。

在合并请求中概述改动，关联相关议题，并列出已完成的检查。涉及可见界面变化的改动请附上截图。
