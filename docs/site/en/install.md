---
title: Install Runóza
---

Runóza runs on your server. Once it is up, everyone on your team can use a browser. The [desktop app](guide:desktop/) adds local folders and an embedded browser.

To use an AI agent with terminal access, choose **Copy install prompt** on the [home page](/#agent-install) and paste the text into your agent’s chat. The eye icon opens a preview. The website itself installs nothing. Check where the agent plans to deploy the server. Enter passwords, keys and the first sign-in token in Runóza yourself.

To try it on your computer, [copy the Docker Compose commands](/#docker). They generate the keys and start the server. Follow the manual steps below to configure a server for your team.

For a team deployment, first [plan your pilot](guide:pilot/).

## Download a release

Use **Docker Engine and Docker Compose v2** on a Linux amd64 or arm64 host. The server image includes the application. Compose starts PostgreSQL, RustFS and a shared terminal alongside it.

:::caution[Existing installation?]
Follow the [upgrade guide](guide:upgrades/) to keep your data and keys.
:::

For a new installation, choose a tag from [GitHub Releases](https://github.com/liderman/runoza/releases). Include the leading `v`, for example `{{release}}`. Run the two blocks in the same Linux or macOS shell. The second downloads and checks the files.

<!-- install -->

## Configure the server

After both checks say `OK`, run `cd runoza` and open `.env`. Generate six independent secrets using `openssl rand -hex 32` once for **each of the six fields below**. Leave optional empty fields such as the MCP allowlists unchanged.

- `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` protect the database and storage.
- `SECRETS_KEY` and `PROVIDER_SECRETS_KEY` must each be 64 hex characters. Back them up with the data.
- `BOOTSTRAP_TOKEN` must be at least 32 characters long. Use it to create the first administrator and keep it configured for subsequent server starts.

Keep the local address `http://127.0.0.1:3000` for a test on the same host. For remote use, put an HTTPS reverse proxy in front of the service and set `PUBLIC_ORIGIN` to the exact browser origin, without a trailing slash. If the proxy is on another machine, set `BIND_ADDRESS` to the server’s LAN address and restrict access to that proxy.

## Start and verify

```sh
docker compose config --quiet &&
  docker compose pull &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

In a standard installation look for five healthy services. The one-time jobs `migrate` and `terminal-init` should exit with code 0. Open the configured address, enter `BOOTSTRAP_TOKEN` and create an administrator. [Connect a model](guide:models/) to start your first conversation.

To shut down and keep the named volumes, run `docker compose down`. The shared terminal is intended for a trusted organization. [Check how execution works](guide:workspace/) before giving the team access.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/README.md#quick-start)
