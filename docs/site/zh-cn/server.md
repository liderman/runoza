---
title: "服务器配置"
---

从 [安装](guide:install/) 开始。标准部署需要 `.env` 中的六个密钥。这些额外设置适用于发布 `compose.yaml`。在安装目录中编辑它们。查看 [角色](guide:team/) 以访问 Web 设置。

## 地址和连接性

- `BIND_ADDRESS` 和 `PORT` 设置主机绑定。使用 `127.0.0.1` 和 `3000` 进行本地工作或同一主机的代理。如果端口被占用，请更改它并检查代理配置。
- 将 `PUBLIC_ORIGIN` 设置为精确的浏览器源，包括方案和非标准端口，不包含路径或尾随斜杠。HTTP 仅接受 `localhost`、`127.0.0.1` 和 `[::1]`。对于其他主机请使用 HTTPS，例如 `https://ai.example.org`。将请求转发到 Runóza 端口。检查流式回复和终端连接。禁用 HTTP 事件流的代理缓冲，以便回复在生成时立即出现。
- 使用[作品](guide:artifacts/)时，API 和工作进程须使用相同的 `PUBLIC_ORIGIN`。将 `/a/` 转发到 API，保留安全响应头，禁用缓存。请勿记录临时文件链接。
- 对于源错误，请将地址栏与 `PUBLIC_ORIGIN` 进行比较。更改后，也检查 [OIDC 回调](guide:team/)。在生产环境中保留 `OIDC_ALLOW_INSECURE_HTTP=false`。

## 数据库和文件

默认情况下，`COMPOSE_PROFILES=local-db,local-storage` 启动 PostgreSQL 和 RustFS。在安装前配置外部服务。仅更改端点不会移动现有数据。[在开始之前先备份](guide:upgrades/) 一个可用的安装。

| 服务 | 配置 |
| --- | --- |
| 外部 PostgreSQL | 从配置文件中移除 `local-db`。使用主机、端口、数据库和凭据设置 `DATABASE_URL`。授予数据库用户迁移权限。 |
| 外部 S3 | 移除 `local-storage`。使用方案、专用的 `S3_BUCKET`、`S3_REGION`、`S3_ACCESS_KEY` 和 `S3_SECRET_KEY` 设置 `S3_ENDPOINT`。保留 `S3_PATH_STYLE=true` 用于 `host/bucket/key`。使用 `false` 用于 `bucket.host/key`。 |
| 两者均为外部 | 将 `COMPOSE_PROFILES=` 留空并配置两个连接。从容器中检查连通性，上传一个小文件并下载它。 |

为每个安装分配专用存储。清理会移除数据库中缺失的对象。保留 `SECRETS_KEY` 和 `PROVIDER_SECRETS_KEY` 以跨越移动和升级。丢失它们可能导致加密设置无法访问。

## 共享终端

`TERMINAL_MEMORY=2g` 和 `TERMINAL_CPUS=2` 限制整个容器。对于捆绑服务，请保持 `SHARED_TERMINAL_URL` 和 `SHARED_TERMINAL_API_KEY` 未设置。`terminal-init` 作业会生成密钥。要将 worker 指向外部 Open Terminal，请同时设置这两个变量。捆绑终端及其初始化作业仍将在标准 Compose 项目中启动。对于 `SHARED_TERMINAL_URL`，请使用不带凭据、路径、查询或分段的 HTTP 或 HTTPS 源。提供一个至少 32 个字符的单行 API 密钥。使用带有 `OPEN_TERMINAL_MULTI_USER=true` 和空 `OPEN_TERMINAL_USER_PREFIX` 的专用实例。worker 与 Open Terminal 之间的代理必须支持 WebSocket 连接。在测试聊天中检查 [执行和文件持久性](guide:workspace/)。

## 可选功能

| 变量 | 何时更改 |
| --- | --- |
| `RUNOZA_MAX_SUBAGENT_DEPTH` | 初始委派深度从 0 到 16，通常为 4。保存给组织后，可在 [Assistant](guide:assistant/) 中调整。 |
| `RUNOZA_READ_BATCH` | 启用已保存结果的分组读取及元数据。 |
| `RUNOZA_MODEL_JOURNAL` | 启用已保存的回合边界及中断后的有限恢复。 |
| `RUNOZA_RESEARCH` | 为 [read-only researchers](guide:agents/) 启用与日志同步的功能。 |
| `RUNOZA_ROLLBACK_PREVIEW` | 通过 API 检查 [older saved revisions](guide:workspace/) 而无需写入。此操作不会在界面上添加任何控制。 |
| `RUNOZA_ROLLBACK_APPLY` | 与预览同步启用，以允许单独确认的文件恢复。 |
| `RUNOZA_SKILL_DIRECTORIES` | 为 [skills and sets](guide:skills/) 设置对 API 可见的目录。同时将这些目录挂载到容器中。 |
| `MCP_ALLOWED_INTERNAL_ORIGINS`, `MCP_OAUTH_ALLOWED_ORIGINS` | 内部服务和额外 HTTPS OAuth 端点的异常。默认为空。参见 [MCP 格式和访问](guide:extensions/)。 |
| `MCP_CATALOG_MAX_TOOLS` | 连接目录中的工具数量上限。接受 1–20,000，通常为 2,000。较大的目录将被拒绝。 |
| `MCP_FORM_TIMEOUT_SECONDS` | 等待 MCP 表单响应 5–300 秒，默认 120 秒。 |

批量读取、日志、研究和回滚开关默认关闭。例如，若要允许回滚检查而不进行写入，请在`.env` 中添加或更新以下值。

```dotenv
RUNOZA_ROLLBACK_PREVIEW=true
RUNOZA_ROLLBACK_APPLY=false
```

## 容器版本

发布文件为 Runóza、PostgreSQL、RustFS 和 Open Terminal 提供镜像。RustFS 的 digest 直接设置在 Compose 文件中。对于标准安装，请保持 `RUNOZA_IMAGE`、`POSTGRES_IMAGE` 和 `SHARED_TERMINAL_IMAGE` 未设置。对于私有仓库，请指定具有匹配版本和 digests 的已验证副本。升级时请审查所有覆盖项。环境中旧的 `RUNOZA_IMAGE` 优先级高于新的发布文件。

## 应用更改

等待活跃工作完成。保留原始的 Compose 项目名称和任何配置覆盖层。对于标准安装，请从其目录运行这些命令。

```sh
docker compose config --quiet &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

`/health/live` 检查 API 进程。`/health/ready` 检查数据库架构、对象存储和工作进程心跳。如果返回 503，请检查这三个依赖项。准备好后，尝试一个聊天请求。对于启动失败，请在本地检查 `docker compose logs --tail 100 migrate api worker`。对于终端问题，检查 `terminal-init terminal worker`。`LOG_LEVEL` 默认接受 `info`，以及 `debug`、`warn` 和 `error`。保留原始日志并将 `.env` 设为私有。在更改版本时，遵循 [升级说明](guide:upgrades/)。

## 记忆

[个人和项目记忆](guide:memory/)

Compose 使用已安装 pgvector 的 PostgreSQL 18。升级前请备份数据库。在**状态**中启用 pgvector，再指定嵌入模型。外部数据库需安装兼容的扩展并具备启用权限。重建索引期间或扩展不可用时仍可使用全文搜索。更换模型会创建新索引，即使维度不变。
