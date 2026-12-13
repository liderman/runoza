# Build and release

CI runs on pull requests and branch pushes. It checks formatting and types, builds the
application, runs unit and UI tests, exercises the API against disposable PostgreSQL,
RustFS and Open Terminal services, and checks a clean Docker Compose deployment. An npm SBOM is attached
to each successful check run.

## Release a version

Complete the pre-publication checks in the [release checklist](release-checklist.md)
and obtain explicit authorization before tagging or publishing. The [release workflow](../.github/workflows/release.yml) accepts
`vMAJOR.MINOR.PATCH` with an optional `-alpha.N`, `-beta.N`, or `-rc.N` suffix.
Check out the tested commit and verify it is reachable from `origin/main`. Set `RUNOZA_TAG` to the approved, unused tag.

```sh
git tag "${RUNOZA_TAG:?Set the approved tag first}" &&
  git push origin "refs/tags/$RUNOZA_TAG"
```

The workflow reruns CI at the tagged commit and builds the Electron app on native Windows,
macOS, and Linux runners for x64 and ARM64. Each job rebuilds the PTY module against the locked
Electron version and starts a shell through the module in the packaged binary. When CI passes,
the workflow pushes a multi-architecture server image with provenance and an SBOM to
[GitHub Container Registry](https://github.com/liderman/runoza/pkgs/container/runoza). After the server
image and six desktop bundles are ready, it attaches
`compose.yaml`, `env.example`, the six desktop archives, and their SHA-256 checksums to a [GitHub release](https://github.com/liderman/runoza/releases).
The release Compose file already contains that release's image digest. Download it together
with `env.example` for a new installation. Preserve existing environment files on upgrades.
The notes also contain direct download commands and the image digest. Deploy by version or digest.
To trigger the workflow manually for an existing version tag, use `gh workflow run release.yml --ref "$RUNOZA_TAG"`.

GitHub creates a new GHCR package with private visibility. For public distribution, an owner
sets the package visibility to **Public** once in package settings. Workflow publishing uses
GitHub's job token. Preview desktop packages ship without production code signing,
macOS notarization, and automatic updates.

## Deploy or upgrade

For a new installation, use the [quick start](../README.md#quick-start).
For an upgrade, choose a tag from [Releases](https://github.com/liderman/runoza/releases)
and review its migration notes.

1. Schedule downtime. Let active jobs and pending approvals finish. Record the current image
   digests and Compose project name. Follow [operations and recovery](operations.md)
   to take a consistent backup of the database, objects, terminal volumes and secrets.
2. Save the previous Compose file. Verify the new `compose.yaml` against the selected
   release's `SHA256SUMS.txt`. Replace only `compose.yaml` in the deployment directory.
   Retain `.env` and both encryption keys. Review new variables in `env.example`.
   Remove or update any `RUNOZA_IMAGE` override in the shell or `.env` that masks the new digest.
3. Keep the existing project name and any required overlays. The commands below assume the
   default standalone installation. For a custom name, use the original `-p` on every command.

   ```sh
   docker compose config --quiet &&
     docker compose pull &&
     docker compose stop api worker &&
     docker compose up -d --wait --wait-timeout 180
   docker compose ps -a
   ```

4. Verify `migrate` and `terminal-init` exited successfully, check `/health/ready`, then test
   login, chat, file access and terminal execution. Update the [desktop client](desktop.md)
   from the same tag. If migration fails, inspect the logs before retrying. Never start an
   older binary against an incompatible schema.

The migration service runs before the API and worker. The standalone file preserves the
source stack's service and volume names. Existing [legacy pool](legacy-server-pool.md)
deployments should retain their overlay and operator settings.

## Build from source

Follow [the contributor guide](../CONTRIBUTING.md#run-the-local-server).
Source builds use `deploy/compose/compose.yaml`. The standalone root template requires
an explicit `RUNOZA_IMAGE` until the release workflow inserts the published digest.
