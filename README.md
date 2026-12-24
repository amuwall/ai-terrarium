# AI Terrarium

*A Tiny World Full of Life.*

AI Terrarium 是一款开发中的 2D 像素风生态模拟沙盒游戏。你在浏览器里种下一片草地、挖出一方池塘，再引入几种小动物。接下来，放下鼠标，看看它们会去哪里、遇见谁，又会记住什么。

**项目进度**　单机 Go 服务已内置前端，支持预览像素场景、创建和查询世界名称。生态模拟和 AI 仍在设计中。下文介绍计划中的玩法和技术方案，完整设计见[创意文档](docs/creativity.md)。

## 在 Linux 上运行

完整构建需要 Go 1.27.5、Make、GCC、静态 libc 开发库、Node.js（20.19+ 的 20.x 或 22.12 及以上）和 npm。首次构建需要下载 Go 模块和 npm 依赖。SQLite 源码由 go-sqlite3 通过 CGO 编入单个可执行文件，无需安装数据库服务。

```sh
make test build
go vet -tags frontend ./...
./ai-terrarium --help
./ai-terrarium serve --config configs/example.yaml
```

打开 http://127.0.0.1:8080/ 创建世界，或在另一个终端运行以下命令。首次启动会在工作目录创建数据库。按 Ctrl+C 停机。

```sh
curl -H 'Content-Type: application/json' -d '{"name":"草地"}' http://127.0.0.1:8080/api/worlds
# 将 1 换成创建时返回的 id
curl http://127.0.0.1:8080/api/worlds/1
./ai-terrarium api db check --db ai-terrarium.db
```

检查命令以只读方式核对 SQLite 完整性和世界表结构。数据库缺失或结构不兼容时会报错。项目不执行版本迁移。

### 前端开发

前端使用 TypeScript 7 严格模式，当前[锁文件](frontend/package-lock.json)固定为 7.1.2。Vite 8 负责开发服务器和生产构建，无需全局安装 TypeScript 或 Vite。更多开发约定见[仓库贡献指南](AGENTS.md)。

在仓库根目录打开两个终端。第一个运行 Go API，无需先构建前端。

```sh
go run ./cmd/app serve
```

第二个启动 Vite，首次运行会按锁文件安装依赖。打开 http://127.0.0.1:5173/ 预览，修改源码后浏览器自动更新。

```sh
make dev
```

Vite 将 `/api` 转发到本机 8080 端口。如果 Go 监听其他地址，使用 `API_TARGET=http://127.0.0.1:9000 make dev`。开发代理会写入当前 Go 服务的数据库。需要隔离时可在启动 Go 时加 `--db dev.db`。

- `frontend/index.html`、`frontend/src/main.ts` 和 `frontend/src/style.css` 负责页面、表单和样式。
- `frontend/src/api/` 封装同源 HTTP 请求，`frontend/src/game/` 存放 Phaser 3 场景。当前草地预览与存档数据相互独立。
- `make frontend` 执行 TypeScript 类型检查和 Vite 构建。安装依赖后，单独检查类型可运行 `npm --prefix frontend run check`。输出目录 `internal/httpapi/web/dist/` 每次构建都会清空重建，不能在其中维护源码。
- `make test` 构建前端后执行带竞态检测的 Go 测试，覆盖嵌入资源。只开发后端时可用 `go test -race ./...`。
- `make build` 启用 `frontend` 构建标签，将 HTML、脚本和样式嵌入 `ai-terrarium`。发布时只需复制这一个文件。普通 `go run ./cmd/app serve` 的首页仅显示开发提示。

### 配置与目录

优先级从高到低为命令行、环境变量、[YAML 配置](configs/example.yaml)、默认值。用 `--config` 或 `AI_TERRARIUM_CONFIG` 指定文件，默认不加载文件。

| 参数 | 环境变量 | YAML 字段 | 默认值 |
|---|---|---|---|
| `--listen` | `AI_TERRARIUM_LISTEN` | `listen` | `127.0.0.1:8080` |
| `--db` | `AI_TERRARIUM_DB` | `db` | `ai-terrarium.db` |
| `--rate-limit` | `AI_TERRARIUM_RATE_LIMIT` | `rate-limit` | 60 |

限流采用全局令牌桶，每秒补充指定数量的令牌，容量等于每秒速率。0 关闭限流。仅 API 请求消耗令牌。服务没有登录验证，建议仅监听本机。

- `cmd/app` 处理命令、配置与退出信号，`internal/app` 管理 HTTP 服务和数据库生命周期。
- `internal/httpapi` 提供 Gin 路由并嵌入前端构建产物，`internal/world` 定义业务规则与存储接口。
- `internal/sqlite` 管理读写连接、建表、检查和事务。服务每分钟执行一次被动 WAL 检查点。
- `configs/` 存放配置示例，`deploy/` 存放可选的部署和恢复文件。

### 可选的 systemd 与备份

使用 [systemd 单元](deploy/ai-terrarium.service) 前创建系统用户 `ai-terrarium`，将程序安装到 `/usr/local/bin/ai-terrarium`，示例配置放到 `/etc/ai-terrarium.yaml`，单元文件放到 `/etc/systemd/system/`。执行 `systemctl daemon-reload` 和 `systemctl enable --now ai-terrarium`。默认数据目录为 `/var/lib/ai-terrarium`。

如需备份，另装 Litestream，将[配置](deploy/litestream.yml)放到 `/etc/litestream.yml`，准备可写的备份挂载点 `/mnt/backup`，以同一用户运行 `litestream replicate`。恢复前停止 API 和复制进程，保留原数据库及其所有旁文件的副本并将它们移出数据目录，再以同一用户执行[恢复脚本](deploy/restore.sh)。脚本拒绝覆盖已有数据库，恢复后自动检查。检查成功后再启动服务。

## 同一片草地上的两只兔子

小白胆子小，总在树下徘徊。小灰好奇心强，第一天就跑到了森林深处。它在那里发现了一片胡萝卜地，往后几天，饿了就会沿着熟悉的路回去。

你也可以留在树下，给小白送一根胡萝卜。几次之后，它也许会在你靠近时主动迎上来。

这就是 AI Terrarium 想让你观察到的变化。**性格**影响一只动物最初的选择，**记忆**影响它下一次的决定。你可以通过种植、喂养和改变环境参与其中。即使你只是静静看着，模拟也会继续推进。

## Life Story · 生命日记

每只动物都将拥有一本自己的日记。AI 会从实际发生的事件中挑出重要经历，用动物的口吻写下来。翻开小白的日记，你或许会读到这样几页。

> **第 1 天 · 树下**<br>
> 草地好大。我在树下坐了一天，耳朵倒是一直没闲着。
>
> **第 3 天 · 胡萝卜**<br>
> 今天有人带来一根胡萝卜。我等那个人走远了，才把它拖回树下。
>
> **第 7 天 · 老朋友**<br>
> 今天我认出了那个人的脚步声。胡萝卜还没放下，我就跑过去了。

## 首版计划

首版的目标是让玩家在一张可交互的地图上，单看行动就能分辨出五种生命各自的生活习性。

| 生命 | 可以观察到的行为 |
| --- | --- |
| 兔子 | 在草地上进食，寻找胡萝卜，累了就休息 |
| 狐狸 | 探索周围的环境，寻找猎物 |
| 蝴蝶 | 在花朵之间飞行 |
| 青蛙 | 在水中游动，捕食昆虫 |
| 树木 | 随时间生长，为周围的生物提供资源 |

首版还计划支持种植、喂养、环境互动、昼夜变化和本地存档。生物会根据饥饿、能量等状态自主行动，AI 则参与人格生成、记忆整理、行为建议和生态事件叙述。

繁殖与遗传、复杂食物链和季节变化留待后续探索。首版不包含多人联机或云端账号。

## 模拟引擎与 AI 如何协作

**模拟引擎决定世界里实际发生了什么。** 例如，AI 可以根据小灰的记忆建议它回到胡萝卜地。引擎负责检查路线是否可达、那里是否还有食物。只有小灰真的吃到了胡萝卜，日记里才能写下这顿饭。

- **模拟引擎**负责时间、资源、生物状态、移动和碰撞，按生态规则验证行动。AI 服务不可用时，基础模拟仍应正常运行。
- **AI 层**生成人格、整理记忆、提出行动建议，并依据引擎核实的事实撰写生态事件和生命日记。
- **交互层**让玩家布置环境、与生物互动、观察关系变化，或翻阅某只动物的日记。

游戏计划在浏览器本地运行，优先支持桌面端，兼顾移动端。前端采用 TypeScript 7、Phaser 3 和原生 HTML/CSS，后续计划通过 Go 服务对接兼容 OpenAI API 的模型。

当前 SQLite 仅保存世界 ID 和名称。首版将由 Go 后端把完整模拟进度保存在本机 SQLite 数据库中，玩家再次打开世界时可从上次存档继续。

## 许可证

本项目采用 [MIT 许可证](LICENSE)。
