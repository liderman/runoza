# Dependency security

Runóza uses published upstream packages, a committed npm lockfile and image digests.
Update the parent package first. Refresh its transitive dependencies within supported
ranges. Keep upstream code intact and avoid npm overrides or locally patched releases.

## 1.7.1 review

- The server image uses the official Node.js 24.24.0 binary and the nonroot Debian 13
  Distroless C++ runtime. The builder retains npm. The API, worker and migration image
  ships without the package manager or a shell. Use Node for in-container diagnostics.
- The production npm audit of the API, worker and migration workspaces returned zero
  findings on 2026-12-28. The full lockfile still includes the Cheerio and CSS trees
  required by Diplodoc Transform 5.0.5. npm reports 13 high and one moderate affected
  packages, including parent packages. No supported dependency update cleared those
  chains at review time. Recheck new releases of AIKit and Transform.
- Runóza's chat and skill Markdown options disallow raw HTML and general Markdown
  attributes. The HTML sanitizer drops styles and skips Diplodoc's CSS preprocessing
  step that loads content into Cheerio. Keep HTML sanitization enabled. Verify links,
  code, images, tables and skill documents when updating the renderer.
- The Debian 13 runtime scan flags [CVE-2026-146838](https://security-tracker.debian.org/tracker/CVE-2026-146838)
  in glibc. Debian had no stable fix at review time. Runóza does not configure the
  affected locale. Refresh the runtime digest when an upstream fix ships.

## Release checks

CI audits the full lockfile for critical findings and checks production server
workspaces for high and critical findings. It also scans the built image with
Trivy and reports all high and critical findings. Critical findings and high
findings with an available fix block the image check.

Scan both published image architectures before deployment and review remaining
findings against the actual execution profile. Check the PostgreSQL, Open Terminal
and RustFS images separately when updating those services. Keep raw reports in
ignored `work/`. See [deployment and services](../upstream-delivery.md) and the
[release checklist](../release-checklist.md).
