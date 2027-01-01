# Runóza extensions

Runóza hosts its own extension catalog. Extensions run on your server or in the selected
workspace, depending on the extension and its configuration.

## Catalog, activation, and pinning

Use **Extensions → Skills** or **Extensions → Skill sets**. Search by
task, name or author. Filter by category, source, installation or likes. The default
ranking counts one like per user and item. Removing a like updates that item's rank.
Select a card to inspect the author, likes, description, Markdown instructions, tools, metadata and downloadable resources. Follow a set member to its skill or open any set containing that skill.

**Administration → Skills and sets** controls automatic installation and pinning.
These defaults apply to existing and new users. Individual choices override a set at the
same level. Disabling one set leaves a shared member available through other installed
sets. **Reset** restores inheritance. Turning off automatic installation leaves the entry
discoverable. Organization restrictions in **Extensions → Manage** and the global skills
feature switch still limit access. Project and conversation overrides retain their scopes.

Pinning puts only the skill’s name and short description in the agent’s context. The agent can choose a skill when its workflow or resources help deliver
the requested result. A topic or file extension alone does not determine the choice.
A manual slash command supplies full instructions for that turn. Pinning MCP preloads cached tool schemas. No skill grants tool
access. Project extensions require membership. Local MCP needs a workspace on its device.

The six built-in sets are installed and pinned by default. Their 24 English skills cover
office files (XLSX, HTML presentations, PPTX, DOCX and PDF), software engineering, research, images,
browser and computer operation, and data analysis. The data analysis set includes [inline widgets](site/en/widgets.md). A widget can snapshot a prepared conversation file under `runoza-files/`, either an HTML document or a JSON array of panels. Changes to the file do not affect a saved version. The software engineering set includes `artifacts` with six built-in MCP tools. See [publishing static apps](site/en/artifacts.md). The [presentations skill](site/en/skills.md) includes a Python script, a JSON example and layout guidance. In Code it can build an offline HTML deck and convert slides between HTML, PPTX and PDF. PDF pages default to images. Imported HTML sections, slide masters and complex PowerPoint objects may require reconstruction. The office skills use workspace
libraries without requiring desktop office software. Library availability and
document fidelity still depend on the input format and environment. In particular,
openpyxl preserves formulas but does not calculate them.

### Sharing and agent tools

1. Go to **Extensions → Skills → Publish skill**. Choose a ZIP, a folder or several files. Include exactly one [`SKILL.md`](https://agentskills.io/specification), at the top level or inside a common folder. Choose a folder or ZIP to preserve paths like `scripts/check.py`. Selecting individual files preserves only their names.
2. Check the preview of the name, description, instructions, metadata and `allowed-tools` extracted from `SKILL.md`. Choose a category from the fixed list. An unknown category defaults to **General**. Check the files, including scripts, and remove private information and credentials. Only **Publish** uploads them and shares them with the organization.
3. To group skills, open **Skill sets → Create set**. Enter a name of up to 100 characters, a multiline Markdown description of up to 4,000 characters and a category. Preview the description. Check 1–256 shared skills in the list. Searching preserves previous selections. Sets cannot include other sets.

Use **Extensions → Versions** for personal or project instructions and version history. For a new version of an imported skill, upload the complete revised package. The text-only endpoint rejects changes to a packaged version.

- `skills_search({query, offset})` finds installed and discoverable skills and sets.
  Like the pinned catalog, it contains only `name` and `description` in TOON.
  An empty query sorts by likes. If a page contains 20 rows, add 20 to the offset to continue.
- `skills_install({name, pin})` enables a skill or set by its exact name and returns the
  names and descriptions of usable members for this run. Pinning applies from the next request.
- `run_skill({name, input})` sends an assignment to a new subagent. For a pinned skill
  the agent can use the name directly. Runóza checks access and resolves the version
  recorded for this run. Only the subagent receives its instructions and package index.
  Disabled and manual-only skills cannot be launched this way. An ambiguous name fails
  without starting a subagent. Select the intended skill with its slash command or rename it.
- `skills_resource({versionId, path, offset, limit})` reads UTF-8 text. Continue at `nextOffset`. Binary resources return metadata. In Code mode, create destination directories, then use `skills_copy({versionId, path, destination, expectedHash: null})` for new files. Preserve relative paths. Running a script with `execute` is a separate action governed by workspace permissions.
- `skills_publish({name, description, category, content})` shares a skill when requested.
  To share a set, replace `content` with `members`, an array of exact names of shared skills.
  Choose one of the categories listed in the tool schema. Use the UI for packages containing files.
  Publication uses the action review flow. Full access permits autonomous publication.
  Neither mutation tool is offered while planning.

### Server directories

Provide a list of absolute paths with `RUNOZA_SKILL_DIRECTORIES` on the API process.
Separate paths with a colon on Unix or a semicolon on Windows. For Docker Compose,
mount the directories read-only. For example, add this to a Compose override.

```yaml
services:
  api:
    environment:
      RUNOZA_SKILL_DIRECTORIES: /catalog/team:/catalog/guides
    volumes:
      - ./team:/catalog/team:ro
      - ./guides:/catalog/guides:ro
```

The API recursively scans each root on startup, at bootstrap and on
**Administration → Skills and sets → Refresh catalog**. Use trusted, dedicated
directories. The files are shared with all organizations on this installation.
Symbolic links inside roots, hidden directories and node_modules are skipped.
Keep skill names unique within each root. A minimal `team/weekly/SKILL.md` follows.

```markdown
---
name: weekly-review
description: Use this skill to check a weekly report for dates and totals that differ from the source records.
author: Operations team
category: Business
---
Compare the reporting interval, units and totals with the source. List any differences.
```

A `team/SKILLSET.json` references skills by name within the same root.

```json
{
  "name": "Operations",
  "description": "Review recurring reports.",
  "category": "Business",
  "skills": ["weekly-review"]
}
```

Server discovery snapshots files in `scripts/`, `references/` and `assets/` next to each `SKILL.md`. Keep links and private files out of those directories. For other file layouts, use package import. Changes create new skill versions while retaining
likes, preferences and stable IDs. Removing a file hides the entry after a successful
scan. If a directory cannot be read or a manifest fails validation, the last successful
server snapshot is retained. The API does not execute files during discovery.

Migration `062_skill_library` adds source metadata, set membership, likes and defaults.
Back up PostgreSQL before a downgrade. Rolling this migration back removes managed entries,
sets, likes and their configuration. User-created individual skills and their versions
remain. Restore the backup to recover all catalog settings.

Migration `063_skill_assets` stores managed file snapshots in PostgreSQL so workers can read an exact version without a directory mount. Rolling back 063 removes those snapshots. User uploads remain in object storage. Back up the database to preserve historical snapshots.

Each run stores a snapshot of the versions and manifest it used. In **Extensions → Versions**,
compare instructions and select an older version for your account. Runóza rechecks access on
each resource read and tool call, so revocation also applies to conversations already in progress.

## Delegating work

`run_subagent({task})` starts an independent conversation on the same model.
`run_skill({name, input})` loads the selected version into a new agent’s system
instructions before passing the input. A launch returns the assigned name and
`in-progress`. A skill can use another skill, but the same skill cannot occur twice in a single chain of active calls. Independent branches may use it separately. Children share the execution target, access checks, cancellation
signal and active-time budget. Give each child its constraints and the paths it owns.
Up to eight independent reads can overlap. A batch that includes a dependent
mutation runs in order. Workspace writes and device actions remain exclusive.
Model calls and independent child launches may overlap.

Use `send_to_parent({message})` for an interim report. A parent can send
`send_message({name,message})` to steer a running direct child. A finished child
starts over under its existing name with an empty conversation and fresh step
budget. Include the complete follow-up assignment. Each task, skill input or
message accepts up to 30,000 characters. The parent receives final text
automatically. `wait_for_agent({})` waits for a message or completion. A parent
with outstanding work cannot finish. The live roster is appended at dispatch.
The activity panel shows each name, status, model call count, available reasoning
and answer. Child actions are attributed to the child in the journal and excluded
from the main conversation’s historical tool output.

The main agent starts at depth zero. Administration → Assistant sets the maximum
depth (default 4) and total number of children per run (default 32). A zero in either
field disables delegation. Launch controls disappear at the final level. Restarting
a child keeps its name and leaves the shared creation count unchanged.
See [run limits](chat.md#agent-limits) for step and time settings.
The optional read-only researcher shares the creation limit and keeps its additional, narrower limits.

Use `tools_search` for the current tool menu, `mcp_search` and `mcp_schema` for
enabled external tools, and `skills_search` for the skills catalog. In a skill manifest
`allowed-tools` accepts a YAML list or names separated by spaces or commas.
Matching tools are highlighted in the skill context. For MCP, prefer
`mcp__connection__tool` or `connectionId:tool`. Pinning supplies available schemas
for `mcp_call` and grants no additional access. Manual-only versions require
explicit user invocation. See [tool output formats](tool-result-files.md).

Migration `057_agent_team` adds nullable action owner and output format columns.
Stop writers before upgrading. To roll back, restore the matching pre-upgrade
backup or run the down migration before starting the previous server. Dropping
these columns loses attribution and output preferences for existing actions.

## Skill packages

The package contains the root `SKILL.md` and, if necessary, `references/`, `assets/`,
`scripts/`. Example:

```markdown
---
name: render-stl
description: Use this skill to render an STL model and explain the visible features.
license: MIT
---
Use references/format.md. Task arguments: $ARGUMENTS
```

Use **Extensions → Manage → Catalog** to import a ZIP or folder for yourself or a project. The browser accepts one enclosing directory. Access to uploaded files goes through the Runóza API. Searching, publishing and copying a file never execute a script.

Enter `/` in the composer, select skill and add arguments. Enter, Arrows, Escape and IME are
supported. Inserted `/render-stl part.stl` can also be used. For the same names, the catalog
shows the namespace. A manual selection supplies instructions for that request.
For automatic use the agent delegates by name. It can search with `skills_search` on
request or when no listed skill covers the specialized work. The subagent reads
supporting files with `skills_resource`. The catalog respects `disable-model-invocation` and `user-invocable`.
Claude-specific hooks, subagents, and dynamic shell interpolation are not performed; unsupported
fields are visible in the directory. `$ARGUMENTS` is substituted as text without shell
expansion.

Package limitations: 128 files, 20 MiB total, 10 MiB per resource, 128,000 bytes for `SKILL.md`.
Traversal paths, hidden components and symlinks are not imported. Empty files are supported.
Basic instructions and supporting files are better separated.

## CLI and local sources

Use the [repository toolchain](../CONTRIBUTING.md#prepare-a-checkout).
After building, run `npm run runoza -- --help` from the checkout.
For a portable copy, run `npm run package:cli` and distribute the entire `work/cli/` directory,
including third-party notices. Its `README.txt` lists the Node.js requirement from
[`package.json`](../package.json). Run the following examples from the extracted CLI directory.

```sh
node runoza.mjs auth login --server https://runoza.example.org
node runoza.mjs skill add ./render-stl --scope user
node runoza.mjs skill add https://github.com/example/skills.git --path skills/render-stl
node runoza.mjs skill add ./render-stl --scope project --project PROJECT_UUID
node runoza.mjs mcp add files --stdio -- node server.mjs
node runoza.mjs mcp test files --local
node runoza.mjs mcp remove files --local
node runoza.mjs mcp add docs --url https://mcp.example.org/mcp --tools search,read
```

Sign-in is confirmed in the browser. CLI credential is attached to the server, stored in a
personal file with `0600` rights and recalled through the list of devices. Config —
`<configDir>/config.toml`: macOS `~/Library/Application Support/Runoza`, Linux
`${XDG_CONFIG_HOME:-~/.config}/runoza`, Windows `%APPDATA%/Runoza`. `RUNOZA_CONFIG_DIR` sets a
separate profile. Secrets and profiles do not add to Git.

Canonical skills: `<configDir>/skills`; design: `.agents/skills` inside the selected work
folder. **Local sources** on the desktop show files, digests and changes when updating the
list; import/update is done explicitly. Remote worker does not read home devices. Folders of
another application can be imported explicitly through `skill add`, without changing the
original.

## MCP and Compatible Configs

HTTP MCP works without Open Terminal and without code flag. Stdio processes require code
execution enabled and a suitable workspace. Local processes run the desktop broker; server
processes run the transport bridge inside Open Terminal. Sessions belong to the user/run, save
the state between calls, close at the end; unknown mutating call result is not repeated.

```toml
[mcp_servers.files]
command = "node"
args = ["server.mjs"]
allowed_tools = ["search", "read"]
# Links only; the value remains in the environment of the device.
env = { TOKEN = "env:MY_MCP_TOKEN" }
```

Design Config: `.runoza/config.toml`. Native broker correlates command, cwd, and secret refs
with trusted local config. Changed config requires registration update. Starting a process with
secret refs is not automatically approved by the arbiter without exact prior permission.

Compatibility is checked before import:

```sh
node runoza.mjs mcp import ~/.codex/config.toml
node runoza.mjs mcp import ./claude-mcp.json --apply
node runoza.mjs marketplace inspect ./marketplace.json
node runoza.mjs marketplace import ./marketplace.json --apply
```

Without `--apply`, it's a preview. Conflicting entries are not overwritten without `--replace`.
Literal env secrets are replaced by links with variables to configure. Other configs don't
change. Normalization of local/Git sources of compatible marketplace, skill packages, and MCP
configs is supported; it's not a promise of full compatibility of other people's plugin
runtimes.

## Authorization and diagnosis

Personal Bearer/OAuth credentials are not included in the package or general directory. OAuth
uses PKCE, disposable state, session binding, refresh and generation fence at recall.
Rename/disable MCP retains credentials; change identity requires reauthorization. schemas cache
is also separate for each user.

System administrators can allow exact internal HTTP/HTTPS origins in **Administration → MCP**
(one origin per line, for example `http://192.168.1.100:9584`, without a path or token).
The organization-scoped list is stored in the database and applies to saving connections,
discovery, tool calls and OAuth without a restart. Removing an origin blocks subsequent
requests, including requests in reused sessions. Existing `MCP_ALLOWED_INTERNAL_ORIGINS`
entries remain additive and are displayed read-only; remove those in server configuration.
Migration `035_mcp_network` creates the settings table; deploy matching API and worker builds. Additional
origins OAuth are resolved explicitly through `MCP_OAUTH_ALLOWED_ORIGINS`; redirect/DNS pinning
is not disabled. The directory limit is `MCP_CATALOG_MAX_TOOLS` (default 2000). Agent
search/schema loads only the necessary tools; `mcp_list` returns pages, and the limited output
tool is explicitly marked.

In an MCP card, you can update tools. Detection doesn't automatically allow them: the
owner/administrator selects allowed tools. No work environment, no function, offline device, and
no cache are different states.

`mcp test <name> --local` explicitly runs the saved stdio process in the current folder,
executes handshake/tools/list and completes it. The last 8,000 stderr characters are available
only to this CLI call; they do not fall into the general directory or telemetry. `remove --local` disables the recording, saving settings and env refs. Changing or disabling the local
config is re-checked before calling. A `tools/list_changed` notification invalidates the
personal cache; the next search may request a fresh schema. A mutating call is not repeated
after an unknown outcome.


## Questions from remote MCP tools

During an interactive HTTP or stdio tool call, a server can request a short form. The run owner sees the server, tool and question in the activity card. **Send answer**, **Decline** and **Cancel** respond to the same call. The sidebar marks chats needing input. A form answer supplies data and grants no new tool permissions. Other project members cannot retrieve the form or submit a response.

The initial form supports text, dates, numbers, integers, booleans and simple single-choice fields. Unsupported schemas are declined. Local desktop and isolated workspace stdio brokers keep the process alive across questions. Only the active call may resume with its single-use response. URL prompts and credential collection are outside the supported form schema. Scheduled runs do not advertise interactive forms. The worker waits 120 seconds by default. Set `MCP_FORM_TIMEOUT_SECONDS` in the worker environment to an integer from 5 to 300. A disconnected browser can reopen the chat while the call is live. Stopping or losing the live call closes the question. An expired form cannot restart the tool. Administrators can disable **Questions from MCP tools** in feature settings.

## Action approvals

New conversations use your last selected approval mode, initially **Ask me**.
Confirming **Full access** also makes it the default for new chats until you switch modes. Eligible actions proceed automatically and the activity log
records the approval source. Project permissions, feature flags, allowed MCP tools, server
workspace isolation, and local folder consent still apply. Protected file operations, stdio MCP
with secrets, and actions after an unconfirmed command outcome require manual approval.

In **Approve for me**, a separate model selected by the administrator evaluates the command in
the context of the current branch. Risk, uncertainty, or a failed review prompts you to decide.
You can take over while review is in progress. Local commands run on the host with the desktop
application's permissions.

With manual resolution, select a single call, conversation, or work folder for 30 days. If the
UI offers a related rule, the exact file/operation or supported command prefix is shown next to
it. It's not universal "allow everything." Complex Pipes don't inherit the simple command rule.
You can view and revoke the rules in permission settings; feedback is checked before the next
execution.
