---
title: "安装 Runóza"
---

Runóza 运行在您自己的服务器上。一旦启动完成，团队中的每个人都可以使用浏览器。[桌面应用](guide:desktop/) 添加了本地文件夹和嵌入式浏览器。

要使用具有终端访问权限的 AI 代理，请在 [主页](/#agent-install) 上选择 **复制安装提示**，然后将文本粘贴到您的代理聊天中。眼睛图标会打开预览。网站本身不会安装任何东西。检查代理计划部署服务器的位置。请在 Runóza 中自行输入密码、密钥和首次登录令牌。

要在您的电脑上尝试它，[复制 Docker Compose 命令](/#docker)。它们会生成密钥并启动服务器。按照下面的手动步骤为您的团队配置服务器。

对于团队部署，首先 [规划您的试点](guide:pilot/)。

## 下载发布版本

在 Linux amd64 或 arm64 主机上使用 **Docker Engine 和 Docker Compose v2**。服务器镜像包含应用程序。Compose 会启动 PostgreSQL、RustFS 以及共享终端。

:::caution[现有安装？]
遵循 [升级指南](guide:upgrades/) 以保留您的数据和密钥。
:::

对于新安装，从 [GitHub 发布](https://github.com/liderman/runoza/releases) 中选择标签。包含前缀 `v`，例如 `{{release}}`。在相同的 Linux 或 macOS  shell 中运行这两个代码块。第二个代码块下载并检查文件。

<!-- install -->

## 配置服务器

当两个检查都显示 `OK` 时，运行 `cd runoza` 并打开 `.env`。使用 `openssl rand -hex 32` 为以下**六个字段中的每一个**生成六个独立的密钥。保持可选的空白字段（如 MCP 白名单）不变。

- `POSTGRES_PASSWORD`、`S3_ACCESS_KEY`、`S3_SECRET_KEY` 保护数据库和存储。
- `SECRETS_KEY` 和 `PROVIDER_SECRETS_KEY` 必须各自为 64 个十六进制字符。用数据备份它们。
- `BOOTSTRAP_TOKEN` 必须至少 32 个字符长。用它创建第一个管理员，并配置为后续服务器启动使用。

在相同主机上进行测试时，保留本地地址 `http://127.0.0.1:3000`。用于远程访问时，在服务前放置 HTTPS 反向代理，并将 `PUBLIC_ORIGIN` 设置为精确的浏览器源（不带尾随斜杠）。如果代理在另一台机器上，请将 `BIND_ADDRESS` 设置为服务器的局域网地址，并限制对该代理的访问。

## 启动并验证

```sh
docker compose config --quiet &&
  docker compose pull &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

在标准安装中，请查找五个健康运行的服务。一次性任务 `migrate` 和 `terminal-init` 应退出代码为 0。打开配置好的地址，输入 `BOOTSTRAP_TOKEN` 并创建管理员。[连接模型](guide:models/) 以开始您的第一次对话。

要关闭并保留命名卷，请运行 `docker compose down`。共享终端旨在供受信任的组织使用。[在授予团队访问权限之前，请检查执行方式](guide:workspace/)。

[GitHub 技术参考](https://github.com/liderman/runoza/blob/main/README.md#quick-start)
