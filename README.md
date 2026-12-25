# AI Terrarium

在浏览器里种一片草地，挖一方池塘，放进几只小动物。看看兔子去了哪里，再翻开它的 **Life Story**，读读它记住了什么。

这款单机像素风沙盒游戏支持离线游玩，AI 模型可选。查看[玩法设计与生态规则](docs/creativity.md)。

## 在 Linux 上运行

构建需要 Go 1.27.5、Make、GCC、静态 libc 开发库、Node.js（20.x ≥ 20.19 或 ≥ 22.12）和 npm。首次构建需联网下载依赖。

```sh
make test build
go vet -tags frontend ./...
./ai-terrarium serve
```

打开 <http://127.0.0.1:8080/>，首次进入会自动创建「晨露草地」。发布只需复制 `ai-terrarium`，迁移存档时请另行备份 SQLite 数据库。

## 在草地上试一试

- **布置**　选择工具，点击地块种树、挖池塘，或引入兔子、狐狸、蝴蝶、青蛙和松鼠。每个世界最多容纳 20 只动物。
- **喂养**　选择「喂养」再点击动物，降低饥饿值，增加信任。信任达到 20 后，试着在附近种花，看看它会不会朝你走来。胆小的小白需要喂四次，其他性格通常只要两次。
- **观察**　选择「观察」再点击动物，查看目标、足迹、亲属和朋友。可以调整性格，打开 Life Story 阅读最近 30 条日记和更早的重要经历。
- **跟随**　选中动物，点击「跟随观察」放大地图并打开 Life Story。菱形标出曾经吃到食物的地点，叉号标出最近遇见狐狸的位置，加号表示你最近喂养或种植的地点。选择布置或喂养工具会回到全景。
- **繁殖**　引入两只同种动物，备足食物并留出空地。成年后它们会寻找伴侣，孩子会继承一方的性格。
- **生存**　河流的浅滩可以通行。留意干旱和风暴造成的食物短缺。狐狸会捕食兔子和松鼠，饥饿和衰老也会导致死亡。纪念册保留最近 20 条离世记录。

默认每秒走一步，120 步为一天。可以暂停或切换到 2×、4×。每一步和每次操作都会自动存档，关闭页面后时间停止。点击右上角的世界名称即可新建世界、切换世界或按编号读档。

## 配置与开发

<details>
<summary>接入 AI 模型（可选）</summary>

```sh
export TERRARIUM_AI_URL=http://127.0.0.1:8000/v1/chat/completions
export TERRARIUM_AI_MODEL=your-model
# 需要鉴权时另设 TERRARIUM_AI_KEY
./ai-terrarium serve
```

从第 1 步起，每隔 20 步，服务会将一只动物的状态、日记、地图和时间发送到上述端点。模型可建议性格、行动、重要记忆和日记感想。响应无效或超过 4 秒时，游戏继续按本地规则运行。

</details>

<details>
<summary>服务参数与存档检查</summary>

配置优先级为命令行 > 环境变量 > [YAML 文件](configs/example.yaml) > 默认值。配置文件需用 `--config` 或 `AI_TERRARIUM_CONFIG` 指定。

| 参数 | 环境变量 | 默认值 |
| --- | --- | --- |
| `--listen` | `AI_TERRARIUM_LISTEN` | `127.0.0.1:8080` |
| `--db` | `AI_TERRARIUM_DB` | `ai-terrarium.db` |
| `--rate-limit` | `AI_TERRARIUM_RATE_LIMIT` | 每秒 60 次 API 请求，0 关闭限流 |

服务没有登录验证，建议仅监听本机。以下命令只读检查数据库完整性和表结构，项目不自动迁移表结构。

```sh
./ai-terrarium api db check --db ai-terrarium.db
```

</details>

<details>
<summary>本地开发与浏览器测试</summary>

在仓库根目录分两个终端运行，打开 <http://127.0.0.1:5173/>。更多构建和验证命令见[贡献指南](AGENTS.md)。

```sh
go run ./cmd/app serve --db dev.db
# 另一个终端
make dev
```

测试会写入存档，请使用独立数据库。首次运行前安装 Chromium，或用 `CHROMIUM_PATH` 指定已有浏览器。

```sh
(cd frontend && npx playwright install chromium)
# Vite 开发页面，默认宽度 1280
npm --prefix frontend run test:browser
# 改用 ./ai-terrarium serve --db test.db 启动服务后，测试嵌入页面
GAME_URL=http://127.0.0.1:8080 VIEW_WIDTH=390 npm --prefix frontend run test:browser
```

</details>

<details>
<summary>存档 API</summary>

`POST /api/worlds` 发送 `{"name":"草地"}` 创建世界。用返回的编号替换下方的 `:id`。

- `GET /api/worlds/:id/game` 读取完整快照和版本号 `Revision`。
- `POST /api/worlds/:id/game` 发送命令，如 `{"Revision":0,"Tool":"树苗","Cell":0}` 或 `{"Revision":1,"Tool":"推进"}`。使用最新版本号，成功返回新快照，收到 409 时需重新读取。

地图为 16 列 × 9 行，地块从左上角起按行编号 0–143。

</details>

## 许可证

[MIT](LICENSE)
