---
title: Skills and sets
---

A skill is a set of instructions you can reuse across conversations. For example, a report review skill could check the period, units and totals every time. A set installs several skills together. To connect external systems, configure [MCP tools](guide:extensions/) separately.

## Find and try a skill

1. Open **Extensions → Skills** or **Extensions → Skill sets**. Search by task, author or title. Set search also matches member names. Filter by category, source or installation status.
2. Select a card to read the description and Markdown instructions, inspect the author, version, metadata and tools, or download files. Open a member from a set or see which sets include a skill. Use the heart on a card or in the details dialog to add it to **Liked**. Skills and sets have independent rankings. Select the heart again to remove your like. You can also sort by name.
3. Choose **Install** so the agent can find the skill. For frequent tasks, select **Pin**. The pinned list and search results show the agent only names and descriptions. If it chooses a skill, it starts a subagent by skill name. The subagent receives the instructions and reports back. Unpinning keeps the skill installed.
4. In a conversation, open the add menu → **Skills** and select **Try**. Edit the suggested prompt before sending. To supply instructions explicitly for one turn, type `/` at the start of a message, choose a skill with the arrow keys and Enter, then add arguments. Escape dismisses the list. If names match, choose the command with the right prefix. For names unsuitable as commands, Runóza generates a command from the version ID.

You can describe the result you want without a `/` command. The agent may choose a skill when its instructions or resources help with that result. For example, “Create a three-slide presentation” can use `presentations`. “Suggest a title for my presentation” usually needs only a text reply. Pinning makes a skill visible without forcing its use. Select `/presentations` to include its instructions explicitly.

You can explicitly include up to 10 skill versions in one request. Their instructions can total up to 64,000 characters after argument substitution. Pinning is handled separately.

You can ask the agent to find and install a skill or set and use it in the same run. Installation grants no command or device permissions. The agent cannot install or publish skills in plan mode.

## Explore the built-in catalog

New installations come with six installed and pinned sets containing 24 skills. An administrator can adjust these defaults.

The Software engineering set includes [artifacts](guide:artifacts/) with six pinned tools.

The Data analysis set includes [widgets](guide:widgets/) for interactive answers.

| Set | Examples |
| --- | --- |
| Office documents | Create or inspect XLSX, PPTX, DOCX and PDF files. The relevant libraries must be available in the workspace. |
| Software engineering | Explore code, fix a bug, review changes, write tests, reproduce behavior, prepare test environments or plan an architecture. |
| Research | Find sources on the web, compare evidence and test hypotheses. |
| Images | Generate, analyze or process images. |
| Browser and computer | Work with a browser tab or a shared Mac window. |
| Data analysis | Process large files, reconcile records and create charts. |

If a skill needs browser access, image generation or commands, enable the relevant feature and check access in the target chat first.

### Presentations in HTML, PDF and PowerPoint

In Code mode, select `/presentations` or describe the deck to a model that can use tools. For example, “Create three slides about the pilot. Compare 80 orders in January with 100 in February. Use a dark background and save as HTML.” Then ask “Keep the data, switch to a white background with a copper accent and save new HTML, PDF and editable PPTX copies.”

The skill includes a Python generator, four starting themes and an example. You can specify your own colors, fonts, images and layout. Open the standalone HTML offline and use the arrow keys, buttons or swipes. The generator keeps speaker notes in the working JSON and PPTX only.

Upload the original under Files in the [workspace](guide:workspace/) (up to 10 MiB) or use a file in the connected folder. Specify the path and desired output. Attaching a generated file to the chat may require confirmation. Script-free web previews show a scrollable stack of slides. PDF pages become images by default. Ask for a text rebuild if the PDF has selectable text. Scans may need OCR. Other HTML with one section per slide can be rebuilt from text. Check the result. PowerPoint masters, animations and complex formatting may change. Imported charts and tables may become text.

Commands need workspace access and follow normal approval rules. No office suite is required. The bundled shared terminal includes the libraries. For a local workspace, plain HTML needs Python 3. Images use Pillow, PPTX uses python-pptx, and PDF output uses WeasyPrint and pypdf. Reading PDF pages as images also needs pdftoppm or pypdfium2. Install fonts for your language. The [reviewer model](guide:review/) can assess copying a built-in script under its original name to a new file at the workspace root. Running it requires a separate decision.

## Write personal or project instructions

Go to **Extensions → Versions → Create skill**. Enter a name of up to 100 characters, such as `weekly-review`. For a matching command, use lowercase English letters and digits, separating words with hyphens. A description of up to 500 characters is optional and helps the agent select the skill. The default audience is just you. To share, choose project members and a project where you can write, or the whole organization.

In **Instructions**, describe the steps, checks and output in up to 32,000 characters. For example, “Check the reporting period and totals against the source spreadsheet. List discrepancies with row numbers. If the spreadsheet is missing, ask for it.” Select **Publish**. The chosen audience can read the content.

Owners can select **New version**, edit the instructions and publish to the same audience. Under **Versions**, choose a version and select **Compare with previous version**. Previewing changes nothing. **Pin this version for me** enables that version for your account. A run already in progress keeps its own version snapshot.

For a text skill, **New version** opens the instructions editor with a limit of 32,000 characters. For a packaged skill, upload the complete revised package, including supporting files. The audience and earlier versions are preserved. For a local source, you can also use **Import / update** with the same scope. A separate publication creates a new entry.

## Publish a skill or set for everyone in the organization

1. Go to **Extensions → Skills → Publish skill**. Choose a ZIP, a folder or several files. Include exactly one `SKILL.md`, at the top level or inside a common folder. Choose a folder or ZIP to preserve paths like `scripts/check.py`. Selecting individual files preserves only their names.
2. Check the preview of the name, description, instructions, metadata and `allowed-tools` extracted from `SKILL.md`. Choose a category from the fixed list. An unknown category defaults to **General**. Check the files, including scripts, and remove private information and credentials. Only **Publish** uploads them and shares them with the organization.
3. To group skills, open **Skill sets → Create set**. Enter a name of up to 100 characters, a multiline Markdown description of up to 4,000 characters and a category. Preview the description. Check 1–256 shared skills in the list. Searching preserves previous selections. Sets cannot include other sets.

You can ask the agent to publish a text skill or a set. Use the publication form to include files. [Action approval rules](guide:permissions/) apply. Full access allows publication without an additional prompt.

Runóza asks the agent to write new skill names, descriptions and instructions in English. You can still request the skill and receive its results in your language.

In `description`, briefly say when to use the skill and what it helps the user accomplish. Include likely requests even if they omit the file format. Check with both a real task and a similar request that needs only a short answer.

## Import a package

Create a `weekly-review` folder with a UTF-8 file named `SKILL.md` at its root.

```markdown
---
name: weekly-review
description: Use this skill to check a weekly report for dates and totals that differ from the source records.
category: Business
metadata:
  author: Operations team
  version: "1.0"
allowed-tools: read_file
---
Review the report for $ARGUMENTS. Compare dates and totals with the source.
List discrepancies and the row numbers where you found them.
```

1. Open **Extensions → Manage → Catalog**. Choose **Import folder** or **Import ZIP**. An enclosing folder inside the ZIP is supported. You can organize supporting files in `references/`, `assets/` and `scripts/`.
2. Review file names and size. Keep it personal or select a project. **Import and enable** uploads the package to your server and enables it without pinning. Importing never runs scripts.
3. In a chat with access to the relevant files, try `/weekly-review April 1–7`. The argument text replaces `$ARGUMENTS`.

The agent running the skill receives the package file paths and can read supporting text with `skills_resource`. In Code mode the agent can use `skills_copy` to copy a script and its inputs into the workspace, then invoke its interpreter in a separate command. This requires the interpreter and appropriate permissions. Importing never runs code.

**If import fails**, check the header between the `---` lines. Include `name` (up to 64 lowercase letters and digits, with optional hyphens between words) and a nonempty `description` (up to 1,024 characters). Add nonempty instructions after the closing `---`. In `metadata`, use a flat mapping with text, number or boolean values. Limits are 128,000 bytes for `SKILL.md`, 128 files, 10 MiB per file and 20 MiB per package. Remove hidden files, unsafe paths and case-insensitive duplicate names.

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
  "category": "Business",
  "skills": ["weekly-review"]
}
```

Apply the API configuration. The files are shared with all organizations on the installation. Place supporting files in `scripts/`, `references/` and `assets/` beside `SKILL.md`. A refresh snapshots those directories with each skill version. Keep links and sensitive data out of them. After edits, choose **Administration → Skills and sets → Refresh catalog** and check the **Server** filter. Changes create new versions. Removed entries disappear after a successful scan. If any configured directory is unreadable or has an invalid manifest, Runóza keeps the last successful snapshot of all server directories. Fix the problem and refresh again to publish changes from any of them.
