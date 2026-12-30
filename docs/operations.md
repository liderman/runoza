# Operating Runóza

## Deployment options

The standard Compose stack includes the API, worker, PostgreSQL, RustFS and a shared
Open Terminal. The legacy isolated pool and egress proxy are optional. Users can
connect through the web or a [desktop client](desktop.md). Test external storage,
sign-in and model capabilities with the actual connections you intend to use.

The default binding is loopback. For team access, configure HTTPS and verify the
reverse proxy. Keep PostgreSQL, storage and terminal test ports private.

## Standard shared-terminal installation

Use the two release files and `docker compose up -d --wait` as in the [quick start](../README.md).
The standard deployment needs neither a host pool manager nor Node.js on the host. Include the `terminal-home` and
`terminal-key` volumes with PostgreSQL, object storage and `.env` in backups. Stop writers
before taking a consistent snapshot. Preserve the database mapping together with user homes.
The local backup helper includes the shared terminal volumes. See [server workspaces](server-code.md)
for limits, lifecycle and diagnosis.

The pool launch/recovery commands below describe the **optional legacy pool**, not prerequisites
for the standard shared-terminal stack.

## Launch and verification

For the legacy pool, run commands from the checkout root with the [repository toolchain](../CONTRIBUTING.md#prepare-a-checkout). Follow the [quick start](../README.md#quick-start) for a standard installation. Keep existing `.env` and `.env.code` files private and preserve their keys.

```sh
docker compose --env-file .env --env-file .env.code -p runoza -f deploy/compose/compose.yaml -f deploy/compose/code.yaml up -d
docker compose --env-file .env --env-file .env.code -p runoza -f deploy/compose/compose.yaml -f deploy/compose/code.yaml ps
```

`/health/live` checks the process, `/health/ready` checks dependency readiness and worker. If you make a mistake, check the state of the containers and `docker logs --tail 100 runoza-worker-1`; do not publish raw logs and configuration with secrets. The worker start diagnostic contains a stage, no secrets values.

## Pool operator

On macOS, `node scripts/install-local-pool-service.mjs` installs a custom LaunchAgent `app.runoza.local-pool`. It starts when the user logs in and restarts when the process is complete. Docker must work. The script only manages fixed terminal-a/b slots, has access to Docker on the host; the Docker socket application does not receive.

```sh
launchctl print gui/$(id -u)/app.runoza.local-pool
launchctl bootout gui/$(id -u)/app.runoza.local-pool
launchctl bootstrap gui/$(id -u) "$HOME/Library/LaunchAgents/app.runoza.local-pool.plist"
```

Logs: `work/pool-service/`. For Linux, there's a `deploy/systemd/runoza-pool.service` template; check it on the selected host. Moving checkout or Node requires re-installing LaunchAgent. During the backup, the operator must be stopped.

## Backup copy

Use the helper in a source checkout of the installed release. It requires the Compose
project’s running PostgreSQL container and a RustFS container with a named volume
mounted at `/data`. Arrange separate snapshots for external services and desktop folders.

Pause schedules, block new work, wait for active jobs and approvals to finish and stop
the optional pool operator. Run from the installation directory containing the actual
`.env` and any `.env.code`. Replace the paths below and set `BACKUP_PROJECT` to the
[Compose project name](https://docs.docker.com/compose/how-tos/project-name/) of
that installation (the helper defaults to `runoza`). Save Compose files and overlays separately.

```sh
BACKUP_PROJECT=runoza node /path/to/checkout/scripts/local-backup.mjs /path/to/new-backup
```

The helper checks for active runs, stops other running project containers and leaves
PostgreSQL running. It saves a database dump, the RustFS and workspace volumes,
terminal volumes and the environment files it finds. Check that the copy includes
`.env` and `manifest.json` with SHA-256 checksums. Missing environment files are
skipped. A directory without a completed manifest is unusable.

By default the helper tries to restart the containers it stopped. To leave them stopped
after a successful copy for an upgrade, also set `BACKUP_KEEP_STOPPED=true`.
Check service status even on failure or interruption. Restart the optional operator,
resume schedules and allow requests once the installation is ready.

The copy includes credentials and personal data. The helper creates the directory
with mode `0700` and files with mode `0600`. Use encrypted storage for backups.

## Verification of recovery

Use an isolated test environment with the source checkout and its dependencies.
Start a disposable test PostgreSQL using the base Compose file and the
`deploy/compose/test.yaml` override in the `runoza-stage7-tests` project.
The verifier expects `runoza-stage7-tests-postgres-1` on port 55449 by default.
If you override `RESTORE_TEST_POSTGRES` and `TEST_DATABASE_URL`, point both at
that same isolated instance. The container name must include `-tests-`.
By default the database client uses the password from the backed-up `.env`. Set
`TEST_DATABASE_URL` to the isolated database URL with test credentials if it differs.
Use a writable working copy of the backup with its `.env` and the PostgreSQL and
RustFS image IDs from the manifest available in Docker. Create the `work` directory
for the report or set `RESTORE_REPORT` to a new file in an existing directory.
From the checkout, run

```sh
node scripts/verify-local-backup.mjs /path/to/new-backup
```

The verifier checks file hashes, restores a new database and temporary volumes,
checks the schema and tests decryption of saved provider credentials. It starts
RustFS on `127.0.0.1:59029` and checks that it can read the objects in the configured
bucket. The default report is `work/stage9-restore.json`. The verifier cleans up its
temporary resources. The test PostgreSQL instance remains running.

For disaster recovery, use a separate Compose project and matching image versions.
Restore `database.dump` to an empty database, extract the object and terminal
archives to the corresponding new volumes and restore the original keys.
The standard terminal keeps user homes in `terminal-home` and its key in
`terminal-key`. Keep the account and conversation mappings in the database with
those volumes. For a legacy pool, also preserve workspace volume mappings and labels.
Start the API and worker only after restoring all components.

## Update and rollback

For published installations use [Deploy or upgrade](releases.md#deploy-or-upgrade).
Record the old image digests, verify backups, and wait for active responses to finish.
For a local candidate, follow [the source build instructions](../CONTRIBUTING.md#run-the-local-server).

Test upgrades on an isolated copy of the previous schema. The optional
`node scripts/verify-local-upgrade.mjs path/to/previous.dump` helper expects a custom-format
dump, the dedicated container `runoza-stage7-tests-postgres-1` on loopback port 55449
and matching test credentials in the working directory's `.env`. Check these assumptions
before using it. Never aim it at an installation or reuse production credentials.

If schemas are incompatible, restore the previous database, objects, terminal volumes,
keys and matching images together in a separate project. Verify login, chat, file retrieval
and queue processing before switching traffic.

## Limits and diagnosis

- The default is ten concurrent responses per user across conversations. Administrators can adjust it. A conversation runs one generation at a time.
- The bundled terminal shares its resource limits across users. An isolated pool has separate limits from its deployment configuration.
- Personal and project library uploads go through the server and allow up to 64 MiB per file within quota. A workspace upload allows up to 10 MiB.
- Each owner can have up to 100 [scheduled tasks](schedules.md). The history shows the latest 100 runs per task.
- After an interruption the model journal can resume eligible runs if enabled. Check external effects and the conversation history before retrying.
- For an offline device, reconnect the desktop app and check the folder grant and pending approvals. Local commands stay on that device.
- Runóza compacts long conversations automatically. Use [context compaction](compaction.md) to request a checkpoint.

## Local delivery

`node scripts/local-release.mjs` creates source.tar.gz, manifest with SHA-256 and image ID, compose.images.yaml, dependencies.json and THIRD_PARTY_NOTICES.txt in work/releases/stage9. Secrets, work data and work/excluded. SBOM is created separately by `npm sbom --sbom-format cyclonedx`. This is the preparation of a local candidate, without Git commit, push, registry upload or publication.

## Supplement: Restoration of functions 29–36

The migration service applies the pending migrations registered in the selected release. Preserve `.env` and `.env.code` with their encryption keys. Legacy pool with credentials to
worker and a new pool with ciphertext in the database are supported. Capabilities show
registered runtime separately from the availability of a free slot. Code in the desktop is
executed in the selected folder, HTTP MCP does not require Open Terminal.

Operator `MCP_CATALOG_MAX_TOOLS` limits the directory (by default 2000) rather than the number
of connections selected. Internal MCP/OAuth origins are only included by the exact allowlist.
Config, scopes, pins and CLI are described in [extensions guide](extensions-guide.md).

Reproducible net acceptance: `tests/manual/recovery-compose.mjs`, only fresh disposable Compose
at 127.0.0.1:53029 with env from `work/recovery-clean-compose/.env`. The test deliberately
refuses to change the already initialized setup. The test is checked bystrap, event
capabilities, API→worker→model, boot package and MCP by hostname. Models/MCP require loopback
fixture at 54129; this exact origin is given only to the test setup. Do not transfer it to
allowlist `.env`.

CLI: `npm run package:cli`; desktop: `npm run package:desktop`. To update a native client,
completely close the previous instance and open a new bundle. The existing user profile is
saved; QA uses a separate directory.

### Local Pool Restoration After Docker Restart

`code-pool-watch.mjs` at the start and return of the connection compares the stopped ready-slots
with the database (generation / CAS), then creates new containers and keys. Occupied slots are
not re-placed by this check. The manager also recovers lost employee connections to existing
internal code-a/code-b by checking the project’s labels. When you manually restart Docker, make
sure that the local pool LaunchAgent is running again. Check the actual execution and failure of
the previous key, not just DB state=ready. Never connect terminals to the application’s default
network to fix the DNS.


### Loss of default worker network in old Docker Desktop

Symptom: migrate successful, API readiness 503, worker reports startup stage schema with
connection timeout. First, compare `docker inspect runoza-worker-1` to networks in
compose.yaml/code.yaml and check the tags com.docker.compose.project/service. If the worker does
not have the intended runoza_default, restore:

```sh
docker network connect --alias worker runoza_default runoza-worker-1
```

Then check the `/health/ready` and the heartbeat worker. Don't connect terminals to this
network. The pool manager doesn't restore the default network automatically; after you recreate
on the old Docker, check the connection manually. Don't turn off readiness or change the schema
gate for green status.

The desktop packaging now refuses to overwrite the output of the working client. Close it
through Cmd+Q or set a separate `RUNOZA_DESKTOP_OUT` for a new build. Do not replace the bundle
before closing; the user profile is not deleted.

### Unconfirmed command outcome

The model receives a command's output and exit code, including nonzero exit codes.
`EXECUTION_UNKNOWN` means the executor could not confirm the outcome. The activity log records the
stage as `start` (launch response), `status` (status lookup), `timeout` (wait expired), or `exit`
(missing reliable exit code). Any output received so far is retained. The model can explain the
result or propose a separate check. Subsequent actions that require permission in this run need
manual approval, and Runóza does not automatically rerun the original command.
