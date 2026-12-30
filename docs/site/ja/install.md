---
title: "Runóza をインストール"
---

Runóza はあなたのサーバー上で動作します。起動すると、チームの全員がブラウザを使用できます。[デスクトップアプリ](guide:desktop/) はローカルフォルダと埋め込みブラウザを追加します。

ターミナルアクセスを備えた AI エージェントを使用するには、[ホームページ](/#agent-install) の **インストール用プロンプトをコピー** を選択し、テキストをエージェントのチャットに貼り付けます。目アイコンはプレビューを開きます。ウェブサイト自体は何もインストールしません。エージェントがサーバーをデプロイする場所を確認してください。パスワード、キー、最初のサインイントークンを Runóza で自分で入力してください。

コンピュータで試すには、[Docker Compose コマンドをコピー](/#docker)。これらはキーを生成し、サーバーを起動します。チーム用のサーバーを設定するには、以下の手順に従ってください。

チームデプロイメントの場合、まず [パイロット計画を立て](guide:pilot/)。

## リリースをダウンロード

Linux amd64 または arm64 ホストで **Docker Engine と Docker Compose v2** を使用してください。サーバーイメージにはアプリケーションが含まれています。Compose は PostgreSQL、RustFS、共有ターミナルを同時に起動します。

:::caution[既存のインストールがありますか？]
[upgrade guide](guide:upgrades/) を参照して、データとキーを維持してください。
:::

新しいインストールの場合、[GitHub Releases](https://github.com/liderman/runoza/releases) からタグを選択してください。`v` の先頭に `{{release}}` を含めてください。2 つのブロックを同じ Linux または macOS シェルで実行してください。2 つ目はファイルをダウンロードし、チェックします。

<!-- install -->

## サーバーを構成

両方のチェックが `OK` を示したら、`cd runoza` を実行し、`.env` を開いてください。`openssl rand -hex 32` を使用して、以下の **6 つのフィールドのそれぞれ**に一度ずつ 6 つの独立した秘密を生成してください。MCP の許可リストなどのオプションの空フィールドは変更しないでください。

- `POSTGRES_PASSWORD`、`S3_ACCESS_KEY`、`S3_SECRET_KEY`はデータベースとストレージを保護します。
- `SECRETS_KEY`と`PROVIDER_SECRETS_KEY`はそれぞれ64文字の十六進数である必要があります。データをバックアップしてください。
- `BOOTSTRAP_TOKEN` は少なくとも 32 文字以上である必要があります。最初の管理者を作成し、以降のサーバー起動時に設定を維持します。

同じホストでのテストには、ローカルアドレス `http://127.0.0.1:3000` を使用してください。リモート使用の場合は、サービスの前に HTTPS リバープロキシを配置し、`PUBLIC_ORIGIN` をブラウザの正確なオリジンに設定してください（末尾のスラッシュなし）。プロキシが別のマシンにある場合は、`BIND_ADDRESS` をサーバーの LAN アドレスに設定し、そのプロキシへのアクセスを制限してください。

## 起動して確認

```sh
docker compose config --quiet &&
  docker compose pull &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

標準的なインストールでは、5 つの健全なサービスを確認してください。ワンタイムジョブの `migrate` と `terminal-init` はコード 0 で終了する必要があります。設定されたアドレスを開き、`BOOTSTRAP_TOKEN` を入力して管理者を作成します。[モデルを接続](guide:models/)して最初の会話を開始します。

シャットダウンし、名前付きボリュームを保持するには、`docker compose down` を実行します。共有ターミナルは信頼できる組織向けです。チームにアクセスを与える前に、[実行の仕組みを確認](guide:workspace/)してください。

[GitHub 上の技術リファレンス](https://github.com/liderman/runoza/blob/main/README.md#quick-start)
