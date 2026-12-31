# Contributing to Runóza

Use this guide for source changes. For a published installation, follow the
[quick start](README.md#quick-start). Contributors and coding agents share the same checks.
Agents should first read [AGENTS.md](AGENTS.md) and inspect `git status --short` to preserve existing work.

## Prepare a checkout

Create a topic branch from the current `main`. Run the Bash examples from the repository root in a clean shell without deployment credentials
or Compose overrides. Use Docker Engine with Compose v2 and the versions in [`.nvmrc`](.nvmrc)
and [`package.json`](package.json) (`packageManager`). With nvm, run the following.

```bash
nvm install
nvm use
npm install --global "$(node -p "require('./package.json').packageManager")"
npm ci --ignore-scripts
npm run build
```

If your toolchain already matches, skip the version setup and start with `npm ci --ignore-scripts`.
The build produces server packages, the web UI, the Electron frontend and, on macOS, a Swift helper.
Install Xcode Command Line Tools on macOS. Keep the lockfile intact during setup.

**Run builds and tests sequentially in each checkout.** Workspace imports read compiled
`dist/` files. The build replaces these directories, including during `npm run check`,
packaging and agent evaluations. Wait for one command to finish before starting another.
Rebuild after changing shared packages.

## Run the local server

Generate private settings **once**. The helper refuses to overwrite an existing file.
Use separate credentials for development. Keep the generated encryption keys across restarts.

```bash
mkdir -p work/dev
(cd work/dev && node ../../scripts/init-env.mjs)
```

Define the function again in each new shell. Building `api` produces the image shared by
the migration job, API, worker, and terminal initializer.

```bash
dev_stack() {
  RUNOZA_IMAGE=runoza:dev docker compose -p runoza-dev \
    --env-file work/dev/.env -f deploy/compose/compose.yaml "$@"
}
dev_stack build api &&
  dev_stack up --no-build -d --wait --wait-timeout 180
dev_stack ps -a
curl -fsS http://127.0.0.1:3000/health/ready
```

Expect a readiness response with `"status":"ok"`, healthy long-running services, and exit code 0 for `migrate` and
`terminal-init`. For failures, inspect `dev_stack logs --tail 80 migrate api worker` locally.
If port 3000 is busy, change both `PORT` and `PUBLIC_ORIGIN` in `work/dev/.env` and use
the new origin throughout. Keep the project name and any custom image tag unique per checkout.

1. Open [the web app](http://127.0.0.1:3000). Use `BOOTSTRAP_TOKEN` from the generated file to create the first administrator.
2. Add a test connection under **Model providers** and enable a model under **Models**.
3. Start a conversation and check that a reply survives reload. An empty installation has no model credentials.

Repeat the build and startup commands after server or shared UI edits. The desktop client
loads the served UI. For schema changes, stop writers first with `dev_stack stop api worker`.
Use `dev_stack stop` to pause the stack without deleting volumes. The shared terminal is intended for trusted users. Never run untrusted code on a shared test host.

## Run the desktop client

Install Python and the native C++ build tools for your platform. After each clean install,
download Electron and rebuild the terminal module against its installed version.
The separate absolute profile path keeps test connections and folder grants away from your usual client.

```bash
node node_modules/electron/install.js
electron_version=$(node -p "require('electron/package.json').version")
npm exec -- node-gyp rebuild --directory=node_modules/node-pty --target="$electron_version" --dist-url=https://www.electronjs.org/headers --devdir="$PWD/work/electron-gyp"
node node_modules/node-pty/scripts/post-install.js
npm run build
mkdir -p work/dev/profile
RUNOZA_USER_DATA="$PWD/work/dev/profile" \
RUNOZA_CONFIG_DIR="$PWD/work/dev/profile" \
RUNOZA_SERVER=http://127.0.0.1:3000 npm run desktop
```

Check the displayed server address, sign in through the browser, and confirm the matching device code.
Use a disposable folder for local execution. Rebuild the desktop frontend with `npm run build:desktop`
after desktop edits. For a local bundle with a packaged PTY smoke test, close any running copy
from the output directory and run the following.

```bash
RUNOZA_DESKTOP_SMOKE=1 npm run package:desktop
```

Find the platform bundle under `work/desktop-release/`. Launch it with the same profile variables
when testing. On macOS, if the active toolchain lacks the compiler but the standalone tools
are installed, set `DEVELOPER_DIR=/Library/Developer/CommandLineTools` in the build shell.
See [desktop support](docs/desktop.md) for signing and platform limitations.

For the optional [CLI](docs/extensions-guide.md#cli-and-local-sources), run
`npm run package:cli` and verify `node work/cli/runoza.mjs --help`.

## What belongs in a change

Write implementation, comments, automation and tests in English. Keep translations, language-specific patterns and localized fixtures in locale files. Write translated guides and website content in their target language.

Use ignored `work/` for local notes and diagnostic output. Check `git diff --cached` before committing. Keep private reports, examples drawn from user data and links to internal material out of public changes.

## Test and submit

| When               | Run                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Iterating          | `npm test` for unit tests or `npm run test:ui` for React components                                                     |
| Targeting one case | `node_modules/.bin/tsx --test tests/unit/chat.test.ts` or `npm run test:ui -- tests/ui/browser-panel.test.tsx`          |
| Before review      | `npm run check` for boundaries, formatting, types, builds, unit/UI tests and licenses                                   |
| Before release     | Run both [isolated test recipes](docs/development.md), then complete the [release checklist](docs/release-checklist.md) |

Use `npm run format` to apply Prettier and review the diff for unrelated edits.
Add a regression test for each fix. Follow the [architecture](docs/architecture.md)
and [UI conventions](AGENTS.md#coding-style-and-ui). Keep client imports free of server dependencies.

Use an imperative commit subject. In the PR, explain the behavior, link related issues,
list commands and skipped cases, and document migration and recovery steps. Include synthetic
screenshots for UI changes. Agents must obtain explicit authorization before pushing, tagging,
publishing, or deploying.
