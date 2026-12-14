---
title: Skills and MCP
---

A skill stores reusable instructions. An MCP server provides tools that can read or change data.

## Reuse a workflow

Create a skill package with `SKILL.md` at its root and optional `references/`, `assets/` and `scripts/` folders. Import it in Extensions. Enable it for the next request. Pin it to load instructions up front or invoke a manual skill with `/`. Compare versions in **Skills → Versions**.

## Connect tools

Add a remote MCP endpoint or use a local server with the linked desktop folder. Keep credentials in the appropriate connection settings or environment. Check the available tools and approvals with a read-only request first. Organization policy takes precedence over personal settings.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md)
