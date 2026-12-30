# Release checklist

Use a clean checkout of the candidate commit. Record the commit SHA, platforms, commands,
results and skipped scenarios in the PR. Keep raw logs and generated reports under ignored
`work/`. Stop on unexpected failures. A skipped scenario still needs an explanation.

## 1. Run the required checks

Follow [toolchain setup](../CONTRIBUTING.md#prepare-a-checkout). Run each step in order from the repository root. Packaging and evaluations rebuild shared files, so wait for tests to finish.

```bash
npm ci --ignore-scripts
npm run check
node scripts/check-deployment.mjs
mkdir -p work/reports
npm sbom --sbom-format cyclonedx > work/reports/sbom.json
git diff --check
git diff --cached --check
git status --short
```

- [ ] `npm run check` passes boundaries, Prettier, types, builds, unit and UI tests, and license validation.
- [ ] Run [integration tests](development.md#integration-tests) separately. Confirm the real shared-terminal case ran. Review skipped legacy-pool and storage-restart cases.
- [ ] Build the candidate image from this checkout and run the [standalone smoke test](development.md#standalone-compose-smoke-test). Expect a fresh PASS report for readiness, queue processing, persistence, concurrent migration, terminal routing and PTY checks.
- [ ] Verify both jobs in [CI](../.github/workflows/ci.yml) for the candidate. Confirm the CycloneDX artifact, applicable licenses and notices. Review the index, release files and reachable history for credentials, private paths and user data.

## 2. Verify user-facing changes

| Area                  | Acceptance checks                                                                                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server and models     | Bootstrap a disposable installation, enable a test model, send two messages in one conversation and reload. Check streaming, cancellation, tool results and permission prompts.                                                                                   |
| Access and storage    | Exercise two users with different project permissions. Check revoked access, uploads, downloads and separate conversation folders. Test optional pool isolation when affected.                                                                                    |
| Database and upgrades | Upgrade an isolated copy of the previous supported schema. Verify existing records, encrypted credentials and files. Rerun migrations and expect zero applied. Rehearse [restoration](operations.md#verification-of-recovery) with the matching keys and volumes. |
| UI and desktop        | Check every supported language, Arabic RTL, both themes, keyboard focus, hover and a narrow window. Pair a fresh desktop profile, test a local folder and terminal, then reconnect. Include screenshots with synthetic data.                                      |

For changes to agent behavior, run the relevant evaluations in disposable environments.
These are separate from CI. Live evaluations require an approved test endpoint and can consume tokens
or interact with a desktop. Report scenarios and outcomes, including any that could not run.

- Coding and context changes — [`npm run eval:coding`](coding-evaluation.md#воспроизводимые-проверки).
- Approval decisions and complete tasks — [`npm run eval:permissions`](../tests/evaluation/permissions.ts) and [`npm run eval:workflows`](../tests/evaluation/workflows.ts). Supply `TEST_DATABASE_URL`, `REVIEW_URL`, `REVIEW_MODEL` and `REVIEW_KEY` for the permissions runner. Workflows also use `AGENT_MODEL`.
- Browser or macOS interaction — [`npm run eval:browser` or `npm run eval:computer`](../tests/evaluation/browser.ts). Use a test profile, `TEST_DATABASE_URL`, `RUNOZA_BROWSER_EVAL_BASE_URL` and `RUNOZA_BROWSER_EVAL_MODEL`.

### Verify documentation in every supported language

Complete this review for every release, including patch releases. Resolve missing,
outdated or unverified instructions in every language before tagging or publishing.

- [ ] Compare the candidate with the previous published release. Map changes in features, fixes, defaults, permissions, APIs, installation and upgrades to the guides they affect.
- [ ] List every language registered in [website/src/locales.ts](../website/src/locales.ts). For each language, check the affected `docs/site/<locale>/` guides against the candidate's code, tests, UI and shipped configuration. Verify steps, examples, limits and platform differences.
- [ ] Add missing guides and correct outdated content in all languages. Update affected links, navigation, screenshots and technical references. Check the installation and upgrade examples imported from [README.md](../README.md#quick-start) and [docs/releases.md](releases.md#deploy-or-upgrade) when those procedures change.
- [ ] Follow the [website instructions](../website/README.md) in `website/`. Run `npm run typecheck`, `npm run build` and, with the preview running, `npm run check`. The build checks that guide filenames match across languages. Open each affected page in every language to verify that the instructions match the implementation.
- [ ] Record the languages, pages reviewed, corrections and check results in the PR. If the review finds no documentation changes necessary, explain why.

## 3. Package and verify delivery

- [ ] Follow [desktop setup](../CONTRIBUTING.md#run-the-desktop-client) and run `RUNOZA_DESKTOP_SMOKE=1 npm run package:desktop` on the target platform. Verify packaged PTY startup.
- [ ] Document migration, recovery, platform limitations and known issues. Use `docs/release-notes/<tag>.md` for tag-specific notes. Obtain explicit authorization before [tagging or publishing](releases.md#release-a-version).
- [ ] Check the release workflow's native x64 and ARM64 artifacts for Windows, Linux and macOS. Preview packages lack production signing and macOS notarization.
- [ ] Verify the Linux amd64/arm64 image, digest, provenance, SBOM and [security findings](security/README.md). Check that the release Compose file pins that digest.
- [ ] Verify the six archives, `compose.yaml` and `env.example` against `SHA256SUMS.txt`. Rehearse the [quick start](../README.md#quick-start) in a fresh directory before recommending an upgrade.
