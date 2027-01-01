---
name: test-environments
description: Use this skill to set up, troubleshoot or clean up isolated integration test environments with Docker or Docker Compose.
---

# Reproduce the environment

1. Identify the failing command, required services, versions, seed data and observable success condition from the repository's CI, lockfiles, Dockerfiles and test documentation. Prefer its tested recipe. Start only the dependencies this scenario needs.
2. Check the actual Docker daemon target, including context and environment overrides, and Compose version. Confirm the daemon is intended for disposable tests. If unavailable, use an existing local test alternative or report exactly what remains unverified.
3. Review build steps and mounts before running anything. Use a clean shell, fresh test credentials, synthetic fixtures and isolated service endpoints. Shell variables can override an explicit env file. Check service-level `env_file` entries too. Replace outbound email, billing and webhook destinations with test doubles.

## Isolate each run

Choose a unique lowercase project name. Keep it and the exact file list across commands. Adapt these paths and service names to the repository.

```bash
test_stack() {
  docker compose -p "${run_id:?}" --env-file "$test_env" -f "$test_compose" "$@"
}
test_stack config --quiet && test_stack config --services
```

Check the merged configuration locally. Keep credentials out of diagnostics. A project name scopes default networks and volumes. Explicit resource names, external volumes, bind mounts, fixed ports, shared image tags and host networking can still collide. Avoid privileged containers and Docker socket mounts. For standalone Docker, use uniquely named containers on a dedicated network and disposable storage.

Inside Compose, connect to the service name and container port, e.g. `db:5432`. For host access publish only on loopback, preferably with a dynamically allocated port. Discover it with `test_stack port db 5432`.

## Verify and diagnose

- Build the intended revision. Start dependencies with a bounded readiness wait. Check a service-specific health probe from the caller's network. A running process may still be initializing.
- Verify the disposable database target before migrations. Check each initialization job's exit status. Seed deterministically, then run the test command, e.g. `test_stack run --rm tests`. Preserve its exit code through cleanup.
- On failure inspect `test_stack ps -a` and bounded service logs. Distinguish build errors, DNS failures, refused connections, authentication and missing schema. Investigate the earliest failing dependency first. Change one variable and repeat the same probe.
- Capture sanitized evidence before teardown. For a disposable project use `test_stack down --volumes` only after verifying ownership of every affected volume. Avoid global pruning. Report the revision, commands, observed results and any resources retained.
