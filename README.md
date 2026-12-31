# Runóza

Runóza is a self-hosted, multi-user AI workspace for the web and desktop. Connect local models or hosted APIs, organize conversations into projects, and work with files, skills, MCP tools, and scheduled tasks. The interface and [documentation](https://runoza.app/docs/) are available in English, Russian, Spanish, Brazilian Portuguese, Simplified Chinese, Japanese and Arabic.

## Quick start

Install with **Docker Engine and Docker Compose v2**. Choose a published tag on
[GitHub Releases](https://github.com/liderman/runoza/releases), including the leading `v`.
Check whether it is a prerelease. Use the same tag for the server and desktop client.
The release's `compose.yaml` pins the matching server image by digest. No checkout or Node.js is required.

**New installation only.** Download `compose.yaml`, `env.example`, and `SHA256SUMS.txt`
from that release. Verify both files before copying `env.example` to `.env`.
For an existing installation, follow [the upgrade instructions](docs/releases.md#deploy-or-upgrade)
to preserve your keys and volumes.

On Linux or macOS, run this from the parent directory. Paste the selected tag when prompted.
Automation can set `RUNOZA_TAG` directly and skip the prompt.

```sh
printf 'Release tag: '
read -r RUNOZA_TAG
```

```sh
(
  set -eu
  umask 077
  base="https://github.com/liderman/runoza/releases/download/${RUNOZA_TAG:?Set RUNOZA_TAG first}"
  mkdir runoza
  cd runoza
  for file in compose.yaml env.example SHA256SUMS.txt; do
    curl -fsSL "$base/$file" -o "$file"
  done
  for file in compose.yaml env.example; do
    awk -v file="$file" '$2 == file { print }' SHA256SUMS.txt > "$file.sha256"
    if command -v sha256sum >/dev/null; then
      sha256sum -c "$file.sha256"
    else
      shasum -a 256 -c "$file.sha256"
    fi
  done
  cp env.example .env
)
```

After both checks report `OK`, enter the new directory with `cd runoza`.

1. Fill the six empty secrets in `.env` using the comments in the file. Use different
   random values. `SECRETS_KEY` and `PROVIDER_SECRETS_KEY` must each contain exactly
   64 hexadecimal characters. A password manager or `openssl rand -hex 32` can generate them.
2. Set `PUBLIC_ORIGIN` to the address you will open in your browser. The default is
   `http://127.0.0.1:3000`. For access from another computer, use an HTTPS reverse proxy
   and set an address such as `https://runoza.example.org`. If the proxy is on another
   host, bind `BIND_ADDRESS` to the server’s LAN address and restrict access to the proxy.
3. Start the stack from this directory.

   ```sh
   docker compose config --quiet &&
     docker compose pull &&
     docker compose up -d --wait --wait-timeout 180
   ```

4. Check `docker compose ps -a`. The API, worker, database, storage, and terminal should be healthy. `migrate` and `terminal-init` should exit with code 0.
5. Open `PUBLIC_ORIGIN` and enter `BOOTSTRAP_TOKEN` from `.env` to create the first administrator.

The Compose file already pins a published image for Linux amd64 and arm64. PostgreSQL
and RustFS are included, with data in named volumes. A ready-made Open Terminal image
provides server commands and interactive terminals. Each user has a persistent Linux home
and each conversation its own folder. This shared container is intended for a trusted
organization. It does not isolate hostile code or impose per-user resource limits. Keep `.env`, including both encryption
keys, across upgrades. For external services see the [deployment guide](docs/upstream-delivery.md).
For version-specific files, upgrades, and source builds see the [release guide](docs/releases.md).

### Start using Runóza

1. Open **Model providers**, add a connection, and enable the models you want to use.
2. Start a conversation and select a model.
3. Enable code execution in the organization settings to use server commands and the terminal.
4. To work with shared instructions or files, create a project and start a conversation in it. Use **+ → Attachments** to add files to a message. For cited answers, open the project’s **Files** tab, enable indexing for a PDF, Markdown or text file, then choose **+ → Search project files** in chat. Select a named collection to narrow the search.

The [readiness endpoint](http://127.0.0.1:3000/health/ready) and [OpenAPI specification](http://127.0.0.1:3000/openapi.json) use the same port. When changing `PORT`, update `PUBLIC_ORIGIN` to match the browser address.

To stop the stack while preserving its data:

```sh
docker compose down
```

## Desktop downloads

Choose the server’s tag and download the archive for your OS and CPU from [GitHub Releases](https://github.com/liderman/runoza/releases). Start the Runóza server first, then connect the client with its browser-based sign-in. See the [desktop guide](docs/desktop.md) for platform requirements and signing status.

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md) to run the server and desktop client from source, test changes, and prepare a release. Coding agents should also read [AGENTS.md](AGENTS.md).

## Documentation

- [Context compaction](docs/compaction.md) and [bounded tool results and conversation files](docs/tool-result-files.md)
- [Chat](docs/chat.md), [models](docs/models.md), and [projects and files](docs/files-and-projects.md), [static web artifacts](https://runoza.app/docs/artifacts/)
- [Desktop client](docs/desktop.md) and [server workspaces](docs/server-code.md)
- [Skills and sets (Russian)](docs/skill-library.ru.md) · [Skill catalog and server directories](docs/extensions-guide.md#server-directories)
- [Skills, MCP, and the CLI](docs/extensions-guide.md) and [scheduled tasks](docs/schedules.md)
- [Users and SSO](docs/identity.md), [deployment](docs/upstream-delivery.md), and [operations and recovery](docs/operations.md)
- [Development and testing](docs/development.md), [architecture](docs/architecture.md), and [roadmap](docs/roadmap.md)
- [Themes and branding](docs/design/theme.md), [dependencies](docs/dependencies.md), and [release checklist](docs/release-checklist.md)

## License

Runóza is licensed under the [Apache License 2.0](LICENSE). Third-party components retain their own licenses and notices; see [Third-party notices](docs/licenses/THIRD_PARTY_NOTICES.md).
