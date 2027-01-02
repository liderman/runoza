---
title: "备份与升级"
---

阅读 [发布说明](https://github.com/liderman/runoza/releases) 并规划维护窗口。让正在运行的任务和审批完成。记录当前镜像摘要、Compose 项目名称以及任何覆盖层。

## 制作一致的备份

阻止新请求并暂停计划任务。使用两个加密密钥保存之前的 `compose.yaml`、覆盖层和 `.env`。在写入停止时，对数据库、对象和终端卷 (`terminal-home` 和 `terminal-key`) 进行一致快照。

- **Bundled PostgreSQL and RustFS.** [source repository 中的备份脚本](https://github.com/liderman/runoza/blob/main/docs/operations.md#backup-copy) 需要一个正在运行的 PostgreSQL 容器和一个命名的 RustFS 卷。请使用正确的 `BACKUP_PROJECT` 从安装目录运行它。它会停止写入器，并在正常情况下重新启动它们。设置 `BACKUP_KEEP_STOPPED=true` 以在备份成功后保持它们停止。单独保存 Compose 文件。
- **外部服务。** 与外部数据库、存储桶和终端文件的操作员协调备份。本地脚本无法捕获外部安装。

单独备份本地桌面文件夹。在升级前，在隔离环境中验证恢复。

## 升级堆栈

验证新的 `compose.yaml` 与发布校验和，替换旧的 Compose 文件。保留现有环境。审查新变量并移除或更新任何 `RUNOZA_IMAGE` 覆盖项。使用相同的项目名称和覆盖层。

<!-- upgrade -->

确认两个初始化作业均以代码 0 退出。检查 `/health/ready`，登录、打开文件并运行测试聊天。检查终端访问权限，将桌面客户端更新为相同标签并恢复已暂停的调度。如果迁移失败，在回滚前检查日志和模式。较旧的镜像可能需要完全恢复。

## 如果升级失败

1. 调查期间限制访问。在安装目录中检查 `docker compose ps -a` 和 `docker compose logs --tail 100 migrate api worker`。确保错误详情不包含凭据和个人信息。
2. 对于不兼容的架构，请在单独的项目中一起恢复之前的镜像和 Compose 文件、数据库、对象、终端卷和原始密钥。仅在恢复每个组件后启动 API 和 worker。单独备份桌面文件夹。
3. 验证登录、之前的聊天、文件下载、模型连接、终端和队列处理。在恢复演练期间防止实时外部调用和重复调度任务。验证后切换流量。

[GitHub 技术参考](https://github.com/liderman/runoza/blob/main/docs/releases.md#deploy-or-upgrade)

## 个人和项目记忆

执行迁移 068 前请备份。早期消息默认不纳入记忆。保持 PostgreSQL 主版本一致。若启用了 pgvector，请恢复到提供该扩展的数据库。停止工作进程，在恢复处理前核对待完成的批次。回滚时，从同一份备份恢复应用、数据库、存储和密钥。

[个人和项目记忆](guide:memory/)
