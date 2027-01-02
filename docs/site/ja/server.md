---
title: "サーバー設定"
---

[installation](guide:install/) から始める。標準的なデプロイには`.env` の 6 つのシークレットが必要です。これらの追加設定はリリース`compose.yaml` に適用されます。インストールディレクトリで編集してください。[roles](guide:team/) を参照して Web 設定にアクセスしてください。

## アドレスと接続

- `BIND_ADDRESS` と `PORT` でホストバインディングを設定します。ローカルワークや同じホスト上のプロキシには `127.0.0.1` と `3000` を使用します。ポートが使用されている場合は変更し、プロキシ設定を確認してください。
- `PUBLIC_ORIGIN` を、スキームと任意の非標準ポートを含む正確なブラウザオリジンに設定してください。パスや末尾のスラッシュは含めません。`localhost`、`127.0.0.1`、`[::1]` には HTTP のみを受け付けます。他のホストには HTTPS を使用してください（例：`https://ai.example.org`）。リクエストを Runóza ポートに転送します。ストリーミングされた返信とターミナル接続を確認してください。HTTP イベントストリームのプロキシバッファリングを無効化し、返信が生成されたまま表示できるようにします。
- [アーティファクト](guide:artifacts/)では API とワーカーに同じ `PUBLIC_ORIGIN` を設定します。`/a/` を API に転送し、セキュリティヘッダーを保持してキャッシュを無効にします。一時的なファイル URL はログに記録しないでください。
- オリジンエラーの場合、アドレスバーと `PUBLIC_ORIGIN` を比較してください。変更後、[OIDC callback](guide:team/) も確認してください。`OIDC_ALLOW_INSECURE_HTTP=false` は本番環境で維持してください。

## データベースとファイル

デフォルトでは `COMPOSE_PROFILES=local-db,local-storage` が PostgreSQL と RustFS を起動します。インストール前に外部サービスを設定してください。エンドポイントを変更しても既存のデータは移動されません。[動作するインストールを ](guide:upgrades/) でバックアップしてください。

| サービス | 設定 |
| --- | --- |
| 外部 PostgreSQL | `local-db` をプロファイルから削除します。ホスト、ポート、データベース、認証情報で `DATABASE_URL` を設定します。データベースユーザーにマイグレーション用の権限を付与してください。 |
| 外部 S3 | `local-storage` を削除します。スキーム、専用 `S3_BUCKET`、`S3_REGION`、`S3_ACCESS_KEY`、`S3_SECRET_KEY` で `S3_ENDPOINT` を設定します。`host/bucket/key` のために `S3_PATH_STYLE=true` を維持します。`bucket.host/key` のために `false` を使用します。 |
| 両方とも外部 | `COMPOSE_PROFILES=` を空にし、両方の接続を設定します。コンテナから接続性を確認し、小さなファイルをアップロードしてダウンロードしてください。 |

各インストールに専用ストレージを割り当てます。Cleanup はデータベースから欠落しているオブジェクトを削除します。`SECRETS_KEY` と `PROVIDER_SECRETS_KEY` を移動やアップグレード後も保持します。これらを失うと暗号化された設定にアクセスできなくなります。

## 共有ターミナル

`TERMINAL_MEMORY=2g` と `TERMINAL_CPUS=2` はコンテナ全体を制限します。バンドルされたサービスの場合、`SHARED_TERMINAL_URL` と `SHARED_TERMINAL_API_KEY` を未設定のままにします。`terminal-init` ジョブはキーを作成します。ワークラーを外部の Open Terminal に指向させるには、両方の変数を設定します。バンドルされたターミナルとその初期化ジョブは、標準の Compose プロジェクトで引き続き起動します。`SHARED_TERMINAL_URL` には、認証情報、パス、クエリ、またはフラグメントを含まない HTTP または HTTPS のオリジンを使用してください。単一の行の API キーを、少なくとも 32 文字以上提供してください。`OPEN_TERMINAL_MULTI_USER=true` と空の `OPEN_TERMINAL_USER_PREFIX` を使用した専用インスタンスを使用してください。ワークラーと Open Terminal の間のプロキシは、WebSocket 接続をサポートする必要があります。テストチャットで [実行とファイルの保存](guide:workspace/) を確認してください。

## オプション機能

| 変数 | 変更すべきタイミング |
| --- | --- |
| `RUNOZA_MAX_SUBAGENT_DEPTH` | 組織に保存された後、[Assistant](guide:assistant/) で調整します。初期の委任深さは 0 から 16 まで（通常は 4）です。 |
| `RUNOZA_READ_BATCH` | 保存された結果とメタデータのグループ化された読み取りを有効にします。 |
| `RUNOZA_MODEL_JOURNAL` | 保存されたラウンド境界と中断後の制限された復元を有効にします。 |
| `RUNOZA_RESEARCH` | [read-only researchers](guide:agents/) 用のジャーナルと併せて有効にします。 |
| `RUNOZA_ROLLBACK_PREVIEW` | [older saved revisions](guide:workspace/) を API で書き込みなしで確認します。これによりインターフェースに制御は追加されません。 |
| `RUNOZA_ROLLBACK_APPLY` | プレビューと併せて有効にすることで、個別に確認されたファイル復元を許可します。 |
| `RUNOZA_SKILL_DIRECTORIES` | [skills and sets](guide:skills/) 用の API にアクセス可能なディレクトリを設定します。ディレクトリをコンテナにもマウントします。 |
| `MCP_ALLOWED_INTERNAL_ORIGINS`, `MCP_OAUTH_ALLOWED_ORIGINS` | 内部サービスおよび追加の HTTPS OAuth エンドポイントの例外。デフォルトでは空です。[MCP フォーマットとアクセス](guide:extensions/) を参照。 |
| `MCP_CATALOG_MAX_TOOLS` | 接続カタログ内の最大ツールの数。1〜20,000 を受け付け、通常は 2,000 です。より大きなカタログは拒否されます。 |
| `MCP_FORM_TIMEOUT_SECONDS` | MCP フォームレスポンスを 5〜300 秒待機し、デフォルトは 120 秒です。 |

バッチ読み取り、ジャーナル、リサーチ、ロールバックスイッチはデフォルトでオフです。書き込みなしでロールバックチェックを許可するには、`.env` に以下の値を追加または更新します。

```dotenv
RUNOZA_ROLLBACK_PREVIEW=true
RUNOZA_ROLLBACK_APPLY=false
```

## コンテナバージョン

リリースファイルには、Runóza、PostgreSQL、RustFS、Open Terminal のイメージが提供されます。RustFS のディジェストは Compose ファイルに直接設定されます。標準的なインストールの場合は、`RUNOZA_IMAGE`、`POSTGRES_IMAGE`、`SHARED_TERMINAL_IMAGE` を未設定のままにします。プライベートレジストリの場合、対応するバージョンとディジェストを持つ検証済みコピーを指定します。アップグレード時にすべてのオーバーライドを確認してください。環境にある古い `RUNOZA_IMAGE` が新しいリリースファイルよりも優先されます。

## 変更を適用

アクティブな作業が完了するのを待ちます。元の Compose プロジェクト名と任意の構成オーバーレイを保持します。標準的なインストールの場合、そのディレクトリからこれらのコマンドを実行します。

```sh
docker compose config --quiet &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

`/health/live` は API プロセスを確認します。`/health/ready` はデータベーススキーマ、オブジェクトストレージ、ワーカーのハートビートを確認します。503 を返す場合は、その 3 つの依存関係を確認してください。準備ができたらチャットリクエストを試してください。起動失敗の場合は `docker compose logs --tail 100 migrate api worker` をローカルで確認してください。ターミナルの問題については `terminal-init terminal worker` を確認してください。`LOG_LEVEL` はデフォルトで `info` を受け入れ、さらに `debug`、`warn`、`error` も受け入れます。生ログと `.env` はプライベートに保ちます。バージョン変更時は [アップグレード手順](guide:upgrades/) を参照してください。

## メモリ

[個人とプロジェクトのメモリ](guide:memory/)

Compose は pgvector を導入済みの PostgreSQL 18 を使います。更新前にバックアップしてください。**状態** で pgvector を有効にして埋め込みモデルを指定します。外部 DB には対応する拡張機能と有効化の権限が必要です。再構築中や拡張機能がない場合でも全文検索を利用できます。次元数が同じでもモデル変更時にインデックスを作り直します。
