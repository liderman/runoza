# Server deployment and external services

For a new installation, use the [release quick start](../README.md#quick-start).
The default `COMPOSE_PROFILES=local-db,local-storage` starts PostgreSQL and RustFS with
named volumes. Only the API port is published, on loopback by default. Keep the database,
object store and terminal ports private. The [test overlay](../deploy/compose/test.yaml)
is for disposable integration tests only.

## PostgreSQL

To use external PostgreSQL with local storage, set these values in `.env`.

```dotenv
COMPOSE_PROFILES=local-storage
DATABASE_URL=postgresql://user:password@db.example.org:5432/runoza?sslmode=verify-full
```

Percent-encode the password in the URL. Use a dedicated database accessible from the containers.
The migration service needs permission to create schemas and tables. The API, worker and
migration service must all use the same database.

## S3 storage

For external object storage with local PostgreSQL, set `COMPOSE_PROFILES=local-db`.
Set `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` and
`S3_PATH_STYLE` to match the service. Provision the bucket or grant permission to create it.
Keep file access behind the authenticated API.

For external PostgreSQL **and** object storage, leave `COMPOSE_PROFILES=` empty and
supply both configurations.

## Moving data

Changing a URL or profile does not copy data or stop existing containers. Stop writers,
take a consistent backup, transfer the data and verify the new services before retiring
the old ones. Retain the original volumes and keys until restoration has been tested.
The local backup helper expects bundled PostgreSQL and RustFS. Arrange backups and restore
drills for external services with their operators.

## Terminal and upgrades

Compose uses the upstream Open Terminal image in multi-user mode with persistent homes.
The shared terminal assumes a trusted organization. Review [server execution](server-code.md)
and the [optional legacy pool](legacy-server-pool.md) before choosing an execution backend.

Follow [the upgrade procedure](releases.md#deploy-or-upgrade) and keep the release's pinned
image digests. Plan PostgreSQL major upgrades separately. Verify API and worker readiness,
storage, user routing, PTY sessions and file permissions after changes.

Use the [lockfile](../package-lock.json), [source Dockerfile](../deploy/compose/Dockerfile)
and [release template](../compose.yaml) to identify current dependencies. Run a fresh
[security review](security/README.md) for each candidate and complete the
[release checklist](release-checklist.md). Keep upstream packages intact and document
unresolved findings for the exact images and execution profile.
