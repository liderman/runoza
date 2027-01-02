---
title: Backups and upgrades
---

Read the [release notes](https://github.com/liderman/runoza/releases) and plan a maintenance window. Let running jobs and approvals finish. Record the current image digest, Compose project name and any overlays.

## Make a consistent backup

Prevent new requests and pause scheduled tasks. Save the previous `compose.yaml`, overlays and `.env` with both encryption keys. Take a consistent snapshot of the database, objects and terminal volumes (`terminal-home` and `terminal-key`) with writers stopped.

- **Bundled PostgreSQL and RustFS.** The [backup script in the source repository](https://github.com/liderman/runoza/blob/main/docs/operations.md#backup-copy) requires a running PostgreSQL container and a named RustFS volume. Run it from the installation directory with the correct `BACKUP_PROJECT`. It stops writers and normally restarts them. Set `BACKUP_KEEP_STOPPED=true` to keep them stopped after a successful backup. Save Compose files separately.
- **External services.** Coordinate backups of external databases, buckets and terminal files with their operators. The local script cannot capture an external installation.

Back up local desktop folders separately. Verify restoration in isolation before upgrading.

## Upgrade the stack

Verify the new `compose.yaml` against the release checksums and replace the old Compose file. Keep the existing environment. Review new variables and remove or update any `RUNOZA_IMAGE` override. Use the same project name and overlays as before.

<!-- upgrade -->

Confirm both initialization jobs exited with code 0. Check `/health/ready`, sign in, open a file and run a test chat. Check terminal access, update the desktop client to the same tag and resume the schedules you paused. If migration fails, inspect the logs and schema before rollback. Older images may require a full restore.

## If the upgrade fails

1. Restrict access during investigation. In the installation directory inspect `docker compose ps -a` and `docker compose logs --tail 100 migrate api worker`. Keep error details free of credentials and personal information.
2. For an incompatible schema, restore the previous image and Compose file, database, objects, terminal volumes and original keys together in a separate project. Start API and worker only after restoring every component. Back up desktop folders separately.
3. Verify sign-in, an earlier chat, a file download, the model connection, terminal and queue processing. Prevent live external calls and duplicate scheduled tasks during a restore drill. Switch traffic after verification.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/releases.md#deploy-or-upgrade)

## Personal and project memory

Back up before applying migration 068. Earlier messages start excluded from memory. Keep the same major PostgreSQL version. If you enabled pgvector, restore to a database with that extension available. Stop workers and check pending batches before resuming. For rollback, restore the application, database, storage and keys from the same backup.

[Personal and project memory](guide:memory/)
