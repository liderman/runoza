---
title: Backups and upgrades
---

Read the [release notes](https://github.com/liderman/runoza/releases) and plan a maintenance window. Let running jobs and approvals finish. Record the current image digest, Compose project name and any overlays.

## Make a consistent backup

Stop writers and follow the [recovery procedure](https://github.com/liderman/runoza/blob/main/docs/operations.md#backup-copy). Save the database, object storage, terminal home and key volumes, the previous Compose file and `.env` including both encryption keys. Check that you can restore the backup in isolation.

## Upgrade the stack

Verify the new `compose.yaml` against the release checksums and replace the old Compose file. Keep the existing environment. Review new variables and remove or update any `RUNOZA_IMAGE` override. Use the same project name and overlays as before.

<!-- upgrade -->

Confirm both initialization jobs exited with code 0. Check `/health/ready`, sign in, open a file and run a test chat. Update the desktop client to the same tag. If migration fails, inspect the logs and schema before rollback. Older images may require a full restore.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/releases.md#deploy-or-upgrade)
