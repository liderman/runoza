---
title: Skills and sets
---

A skill is a set of instructions you can reuse across conversations. For example, a report review skill could check the period, units and totals every time. A set installs several skills together. To connect external systems, configure [MCP tools](guide:extensions/) separately.

## Find and try a skill

1. Open **Extensions → Catalog**. Search by task, author or name. Search matches all your words and includes set member names. Narrow results by type, category, source or installation status.
2. Open **Instructions** or **View members** to inspect the contents. Use the heart to add an entry to your **Liked** filter and influence the popularity ranking. Click again to remove your like. You can also sort by name.
3. Choose **Install** so the agent can find the skill. For frequent tasks, select **Pin**. The agent sees the name, description and version ID at the start of a request and loads the full instructions when needed. Unpinning keeps the skill installed.
4. In a conversation, open the add menu → **Skills** and select **Try**. Edit the suggested prompt before sending. To supply instructions explicitly for one turn, type `/` at the start of a message, choose a skill with the arrow keys and Enter, then add arguments. Escape dismisses the list. If names match, choose the command with the right prefix. For names unsuitable as commands, Runóza generates a command from the version ID.

You can explicitly include up to 10 skill versions in one request. Their instructions can total up to 64,000 characters after argument substitution. Pinning is handled separately.

You can ask the agent to find and install a skill or set and use it in the same run. Installation grants no command or device permissions. The agent cannot install or publish skills in plan mode.

## Explore the built-in catalog

New installations come with six installed and pinned sets containing 21 skills. An administrator can adjust these defaults.

| Set | Examples |
| --- | --- |
| Office documents | Create or inspect XLSX, PPTX, DOCX and PDF files. The relevant libraries must be available in the workspace. |
| Software engineering | Explore code, fix a bug, review changes, write tests, reproduce behavior, prepare test environments or plan an architecture. |
| Research | Find sources on the web, compare evidence and test hypotheses. |
| Images | Generate, analyze or process images. |
| Browser and computer | Work with a browser tab or a shared Mac window. |
| Data analysis | Process large files, reconcile records and create charts. |

If a skill needs browser access, image generation or commands, enable the relevant feature and check access in the target chat first.

## Write personal or project instructions

Go to **Extensions → Skills → Create skill**. Enter a name of up to 100 characters, such as `weekly-review`. For a matching command, use lowercase English letters and digits, separating words with hyphens. A description of up to 500 characters is optional and helps the agent select the skill. The default audience is just you. To share, choose project members and a project where you can write, or the whole organization.

In **Instructions**, describe the steps, checks and output. For example, “Check the reporting period and totals against the source spreadsheet. List discrepancies with row numbers. If the spreadsheet is missing, ask for it.” Select **Publish**. The chosen audience can read the content.

Owners can select **New version**, edit the instructions and publish to the same audience. Under **Versions**, choose a version and select **Compare with previous version**. Previewing changes nothing. **Pin this version for me** enables that version for your account. A run already in progress keeps its own version snapshot.

**New version** saves only the instruction text, up to 32,000 characters. Package files and settings from the `SKILL.md` header do not carry over. To update a local package, choose **Import / update** from the same source with the original installation scope. Each browser import of a folder or ZIP creates a separate skill.

## Publish a skill or set for everyone in the organization

In **Extensions → Catalog**, choose **Publish skill** or **Create set**. Enter a name up to 100 characters, a description up to 500 and a category up to 64. Use the same spelling for entries that should appear under one category.

- For a skill, supply Markdown instructions up to 32,000 characters.
- For a set, choose 1–256 available shared skills. Sets cannot contain other sets.

Review the text and select **Publish**. Colleagues can see the author, instructions and set members. Omit credentials and personal information. If asking the agent to publish, specify exactly what to share. [Action approval rules](guide:permissions/) apply. Full access can allow publication without an additional prompt.

## Import a package

Create a `weekly-review` folder with a UTF-8 file named `SKILL.md` at its root.

```markdown
---
name: weekly-review
description: Check a weekly report against the source data.
category: Reporting
---
Review the report for $ARGUMENTS. Compare dates and totals with the source.
List discrepancies and the row numbers where you found them.
```

1. Open **Extensions → Manage → Catalog**. Choose **Import folder** or **Import ZIP**. Place `SKILL.md` at the top level of the ZIP. You can organize supporting files in `references/`, `assets/` and `scripts/`.
2. Review file names and size. Keep it personal or select a project. **Import and enable** uploads the package to your server and enables it without pinning. Importing never runs scripts.
3. In a chat with access to the relevant files, try `/weekly-review April 1–7`. The argument text replaces `$ARGUMENTS`.

**If import fails**, check the header between the `---` lines. Include `name` (up to 64 lowercase letters and digits, with optional hyphens between words) and a nonempty `description` (up to 1,024 characters). Limits are 128,000 bytes for `SKILL.md`, 128 files, 10 MiB per file and 20 MiB per package. Remove hidden files, unsafe paths and case-insensitive duplicate names.

Set `disable-model-invocation: true` for manual invocation only. This also prevents pinning. Set `user-invocable: false` to hide the skill from the `/` menu and disable **Try**. Disabling both automatic and manual invocation prevents use from the chat interface. In `allowed-tools`, provide up to 128 names of up to 256 characters each as a list or a string separated by spaces or commas. This suggests tools without granting access. Runóza does not execute `hooks`, `context` or `agent` fields.

In the desktop app, open **Extensions → Manage → Local sources** and select **Refresh**. Runóza checks `skills` under the configuration directory and `.agents/skills` in selected workspaces. Choose **Import / update** to transfer changes to the server. For folder, ZIP or Git installation from a terminal, see the [CLI guide](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md#cli-and-local-sources).

### Import a plugin catalog

For a compatible plugin catalog, run `marketplace inspect ./marketplace.json` in the CLI and review the sources. The command `marketplace import ./marketplace.json --apply` processes local directories and HTTPS Git repositories, imports skill packages and saves `.mcp.json` entries to the local configuration. Review and connect these entries under [MCP local sources](guide:extensions/) before use.

## Configure installation defaults

System administrators can open **Administration → Skills and sets**. Installation and pinning preferences take effect immediately for existing and new users. Disabling automatic installation leaves the item in the catalog.

- At the same level, an individual skill preference takes precedence over a set. Disabling one set keeps shared skills available through other installed sets.
- **Use set default** clears an individual administrator setting. **Reset** in the personal catalog clears your own choice.
- In **Extensions → Manage**, check the project and settings scope. Chat preferences take precedence over personal ones, which take precedence over project preferences. Organization restrictions always apply. If all skills are unavailable, check **Administration → Available features → Skills**.

## Add server directories

Set `RUNOZA_SKILL_DIRECTORIES` to absolute paths accessible to the API process. Separate paths with a colon on Linux or a semicolon on Windows. For Docker Compose, add a section like this to an override file.

```yaml
services:
  api:
    environment:
      RUNOZA_SKILL_DIRECTORIES: /catalog/team
    volumes:
      - ./team:/catalog/team:ro
```

Save the file from “Import a package” in `team/weekly/SKILL.md`. To add a set, create `team/SKILLSET.json`. Skill names must be unique within the root. Reference members from the same root.

```json
{
  "name": "Report checks",
  "description": "Reconcile reports with source files",
  "category": "Reporting",
  "skills": ["weekly-review"]
}
```

Apply the API configuration. The files are shared with all organizations on the installation. Server discovery reads instructions and set definitions. Use package import for supporting files. After edits, choose **Administration → Skills and sets → Refresh catalog** and check the **Server** filter. Changes create new versions. Removed entries disappear after a successful scan. An unreadable directory or invalid manifest keeps the last successful snapshot.
