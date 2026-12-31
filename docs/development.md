# Development and isolated tests

Start with [CONTRIBUTING.md](../CONTRIBUTING.md) for toolchain setup, the server, Electron and packaging.
The two recipes below reproduce separate jobs in [CI](../.github/workflows/ci.yml).
Run them from the repository root in Bash after `npm run check` finishes. Do not rebuild or package
in the checkout while tests are running. Use a local Docker daemon and a
clean shell without production credentials, exported service URLs or Compose overrides.

## Optional Mac window checks

Run native checks only on an idle test Mac with disposable windows. Set `RUNOZA_TEST_APP_BUNDLE`
to the target application's bundle ID for `--live`, `--navigation` and `--capture`.
For capture, also set `RUNOZA_TEST_APP_TITLE` to the expected window title.
The editor tests use `RUNOZA_TEST_ZED_TITLE` to identify a disposable editor window.
Use `node scripts/build-computer.mjs --test --compile-only` to compile the fixture without interacting with windows.

## Integration tests

The suite runs serially with `node:test` and tsx. It creates and drops databases, writes to object
storage and executes test commands. **Never point it at a development or production installation.**
PostgreSQL needs `CREATE DATABASE` privileges. RustFS credentials and endpoint are required.
The real shared-terminal scenario skips if the terminal URL is absent.

This example uses the project's images, generated credentials, and loopback ports
55449 (PostgreSQL), 59019 (RustFS) and 58059 (Open Terminal). Free those ports or choose
different matching ports before starting. The [test overlay](../deploy/compose/test.yaml)
publishes the first two ports. Keep it out of normal deployments.

```bash
(
  set -eu
  root=$PWD
  mkdir -p work
  tmp=$(mktemp -d "$root/work/integration.XXXXXXXX")
  project="runoza-it-$(node -p 'crypto.randomUUID()')"
  (cd "$tmp" && node "$root/scripts/init-env.mjs")
  set -a
  . "$tmp/.env"
  set +a
  unset DATABASE_URL TEST_RESTART_STORAGE TERMINAL_A_TOKEN TERMINAL_B_TOKEN
  unset TEST_TERMINAL_URL TEST_TERMINAL_TOKEN
  fixtures() {
    docker compose -p "$project" --env-file "$tmp/.env" \
      -f deploy/compose/compose.yaml -f deploy/compose/test.yaml "$@"
  }
  cleanup() {
    if [ -n "${terminal_id:-}" ]; then docker stop "$terminal_id" >/dev/null; fi
    fixtures down -v
  }
  terminal_id=
  trap cleanup EXIT
  fixtures up -d --wait postgres rustfs
  image=$(fixtures config --format json | node --input-type=module -e \
    'console.log((await new Response(process.stdin).json()).services.terminal.image)')
  export TEST_DATABASE_URL="postgres://runoza:$POSTGRES_PASSWORD@127.0.0.1:55449/runoza"
  export TEST_S3_ENDPOINT=http://127.0.0.1:59019
  export TEST_SHARED_TERMINAL_URL=http://127.0.0.1:58059
  export TEST_SHARED_TERMINAL_KEY="$(node -p "crypto.randomBytes(32).toString('hex')")"
  export OPEN_TERMINAL_API_KEY="$TEST_SHARED_TERMINAL_KEY"
  terminal_id=$(docker run --rm -d --user 0:0 -p 127.0.0.1:58059:8000 \
    -e OPEN_TERMINAL_API_KEY -e OPEN_TERMINAL_MULTI_USER=true \
    -e OPEN_TERMINAL_USER_PREFIX= "$image")
  docker exec "$terminal_id" python -c '
import socket, time
for _ in range(60):
    try:
        socket.create_connection(("127.0.0.1", 8000), 2).close()
        break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit("Terminal did not start")'
  npm run test:integration
)
```

To debug one test, replace `npm run test:integration` **inside the block** with, for example,
`node_modules/.bin/tsx --test tests/integration/migrations.test.ts`. Rebuild after source changes.
Record failures and skips separately. The standard CI configuration intentionally omits these additional scenarios.

- The real Pi workflow needs a dedicated test terminal (`TEST_TERMINAL_URL` and `TEST_TERMINAL_TOKEN`). The [legacy pool](legacy-server-pool.md) tests use isolated slots with `TERMINAL_A_TOKEN` and `TERMINAL_B_TOKEN`.
- The RustFS restart test runs Docker Compose with the checkout's root `.env`. Use a separate disposable checkout with matching fixture settings. Set `TEST_RESTART_STORAGE=true` and `TEST_COMPOSE_PROJECT` to its exact test project only for that run.

Never enable these flags against live services.

## Standalone Compose smoke test

Run `node scripts/check-deployment.mjs` to validate release packaging, required settings,
image pinning, profiles and volume compatibility. Build the candidate with
`dev_stack build api` from [the local server guide](../CONTRIBUTING.md#run-the-local-server).
The script below tests that image using the root release template and a newly generated
environment. Set `CANDIDATE_IMAGE` to test a different locally available candidate.

**Use a fresh project without an administrator.** This test stops the worker, recreates storage
and terminal containers, repeats migrations and creates synthetic users. It needs loopback
port 53019. The cleanup command removes the temporary project's volumes.

```bash
(
  set -eu
  root=$PWD
  mkdir -p work
  tmp=$(mktemp -d "$root/work/smoke.XXXXXXXX")
  (cd "$tmp" && node "$root/scripts/init-env.mjs")
  cp compose.yaml "$tmp/compose.yaml"
  export COMPOSE_PROJECT_NAME="runoza-smoke-$(node -p 'crypto.randomUUID()')"
  export COMPOSE_ENV_FILE="$tmp/.env" COMPOSE_FILE="$tmp/compose.yaml"
  export PORT=53019 PUBLIC_ORIGIN=http://127.0.0.1:53019
  export COMPOSE_SMOKE_BASE_URL="$PUBLIC_ORIGIN"
  export RUNOZA_IMAGE="${CANDIDATE_IMAGE:-runoza:dev}"
  printf '\nPORT=%s\nPUBLIC_ORIGIN=%s\n' "$PORT" "$PUBLIC_ORIGIN" >> "$tmp/.env"
  smoke() { docker compose --env-file "$COMPOSE_ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
  trap 'smoke down -v' EXIT
  smoke up -d --no-build --wait --wait-timeout 180
  node scripts/compose-smoke.mjs
)
```

Expect `Compose smoke: PASS` and a fresh `work/reports/compose-smoke.json`.
Both examples use unique Docker project names and leave generated environment files in
ignored `work/`. Keep diagnostics private. If interrupted, identify the exact temporary
project before cleanup. Never run `down -v` against a shared installation.

## Migrations and recovery

Add a migration in `packages/db/src/`, append it to the registry and update `SCHEMA_VERSION`
in [the database package](../packages/db/src/index.ts). Preserve published migrations.
Add an upgrade test with existing records and verify a second migration applies zero changes.
Exercise rollback on disposable data when the migration supports it.

The migration service locks PostgreSQL, runs Kysely migrations, updates pg-boss and provisions
the object bucket. These operations do not share one transaction. Resolve the cause of a failure
and rerun the matching migration service. API and worker reject incompatible schemas.
Never fill gaps by editing `kysely_migration` or running old binaries against a new schema.
See [operations and recovery](operations.md) for backups and restore drills.

## Troubleshooting

- `/health/live` tests HTTP liveness. `/health/ready` also checks schema compatibility, object storage and a recent worker heartbeat. Inspect the migration and worker logs if readiness fails.
- Use `x-request-id` to correlate an API error with logs. Redact secrets, URLs containing credentials, and user content. Avoid printing resolved Compose configuration.
- For custom PostgreSQL or S3, see [external services](upstream-delivery.md). Keep storage behind the authenticated API and preserve resource permissions.
- CI runs `npm run licenses` as part of `npm run check`. It also exports a CycloneDX SBOM. Platform-specific dependencies need separate review on the release target.
