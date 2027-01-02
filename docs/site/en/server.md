---
title: Server configuration
---

Start with [installation](guide:install/). A standard deployment requires the six secrets in `.env`. These additional settings apply to the release `compose.yaml`. Edit them in the installation directory. See [roles](guide:team/) for access to web settings.

## Address and connectivity

- `BIND_ADDRESS` and `PORT` set the host binding. Use `127.0.0.1` and `3000` for local work or a proxy on the same host. If the port is taken, change it and check the proxy configuration.
- Set `PUBLIC_ORIGIN` to the exact browser origin, including scheme and any nonstandard port, without a path or trailing slash. HTTP is accepted only for `localhost`, `127.0.0.1` and `[::1]`. For other hosts use HTTPS, for example `https://ai.example.org`. Forward requests to the Runóza port. Check a streamed reply and terminal connection. Disable proxy buffering for HTTP event streams so replies appear as they are generated.
- For [Artifacts](guide:artifacts/), use the same `PUBLIC_ORIGIN` for API and worker. Proxy `/a/` to the API without caching or stripping security headers. Keep temporary asset URLs out of access logs.
- For an origin error, compare the address bar with `PUBLIC_ORIGIN`. After changing it, check the [OIDC callback](guide:team/) too. Keep `OIDC_ALLOW_INSECURE_HTTP=false` in production.

## Database and files

By default `COMPOSE_PROFILES=local-db,local-storage` starts PostgreSQL and RustFS. Configure external services before installation. Changing an endpoint alone does not move existing data. [Back up](guide:upgrades/) a working installation first.

| Service | Configuration |
| --- | --- |
| External PostgreSQL | Remove `local-db` from profiles. Set `DATABASE_URL` with the host, port, database and credentials. Grant the database user permissions for migrations. |
| External S3 | Remove `local-storage`. Set `S3_ENDPOINT` with the scheme, a dedicated `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY` and `S3_SECRET_KEY`. Keep `S3_PATH_STYLE=true` for `host/bucket/key`. Use `false` for `bucket.host/key`. |
| Both external | Leave `COMPOSE_PROFILES=` empty and configure both connections. Check connectivity from containers, upload a small file and download it. |

Dedicate storage to each installation. Cleanup removes objects missing from the database. Retain `SECRETS_KEY` and `PROVIDER_SECRETS_KEY` across moves and upgrades. Losing them can make encrypted settings inaccessible.

## Shared terminal

`TERMINAL_MEMORY=2g` and `TERMINAL_CPUS=2` limit the entire container. For the bundled service leave `SHARED_TERMINAL_URL` and `SHARED_TERMINAL_API_KEY` unset. The `terminal-init` job creates a key. To point the worker at an external Open Terminal, set both variables. The bundled terminal and its initialization job still start in the standard Compose project. For `SHARED_TERMINAL_URL` use an HTTP or HTTPS origin without credentials, path, query or fragment. Supply a single-line API key at least 32 characters long. Use a dedicated instance with `OPEN_TERMINAL_MULTI_USER=true` and an empty `OPEN_TERMINAL_USER_PREFIX`. A proxy between the worker and Open Terminal must support WebSocket connections. Check [execution and file persistence](guide:workspace/) in a test chat.

## Optional features

| Variable | When to change it |
| --- | --- |
| `RUNOZA_MAX_SUBAGENT_DEPTH` | Initial delegation depth from 0 to 16, normally 4. Once saved for an organization, adjust it in [Assistant](guide:assistant/). |
| `RUNOZA_READ_BATCH` | Enable grouped reads of saved results and metadata. |
| `RUNOZA_MODEL_JOURNAL` | Enable saved round boundaries and limited recovery after interruptions. |
| `RUNOZA_RESEARCH` | Enable alongside the journal for [read-only researchers](guide:agents/). |
| `RUNOZA_ROLLBACK_PREVIEW` | Check [older saved revisions](guide:workspace/) through the API without writes. This adds no controls to the interface. |
| `RUNOZA_ROLLBACK_APPLY` | Enable alongside preview to permit separately confirmed file restores. |
| `RUNOZA_SKILL_DIRECTORIES` | Set directories visible to the API for [skills and sets](guide:skills/). Mount the directories into the container too. |
| `MCP_ALLOWED_INTERNAL_ORIGINS`, `MCP_OAUTH_ALLOWED_ORIGINS` | Exceptions for internal services and additional HTTPS OAuth endpoints. Empty by default. See [MCP format and access](guide:extensions/). |
| `MCP_CATALOG_MAX_TOOLS` | Maximum tools in a connection catalog. Accepts 1–20,000, normally 2,000. Larger catalogs are rejected. |
| `MCP_FORM_TIMEOUT_SECONDS` | Wait 5–300 seconds for an MCP form response, default 120. |

Batch reads, journal, research and rollback switches default to off. For example, to allow rollback checks without writes, add or update the following values in `.env`.

```dotenv
RUNOZA_ROLLBACK_PREVIEW=true
RUNOZA_ROLLBACK_APPLY=false
```

## Container versions

The release file supplies images for Runóza, PostgreSQL, RustFS and Open Terminal. The RustFS digest is set directly in the Compose file. Leave `RUNOZA_IMAGE`, `POSTGRES_IMAGE` and `SHARED_TERMINAL_IMAGE` unset for a standard installation. For a private registry, specify verified copies with matching versions and digests. Review all overrides on upgrade. An old `RUNOZA_IMAGE` in the environment takes precedence over the new release file.

## Apply changes

Wait for active work to finish. Keep the original Compose project name and any configuration overlays. For a standard installation run these commands from its directory.

```sh
docker compose config --quiet &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

`/health/live` checks the API process. `/health/ready` checks the database schema, object storage and worker heartbeat. If it returns 503, check those three dependencies. Once ready, try a chat request. For startup failures inspect `docker compose logs --tail 100 migrate api worker` locally. For terminal issues check `terminal-init terminal worker`. `LOG_LEVEL` accepts `info` by default, plus `debug`, `warn` and `error`. Keep raw logs and `.env` private. Follow [upgrade instructions](guide:upgrades/) when changing versions.

## Memory

[Personal and project memory](guide:memory/)

Compose uses PostgreSQL 18 with pgvector available. Back up the database before upgrading. In **Status**, enable pgvector, then assign an embedding model. External PostgreSQL needs the matching extension installed and permission to activate it. While rebuilding or if the extension is missing, full-text search remains available. Changing the embedding model starts a new index even at the same dimension.
