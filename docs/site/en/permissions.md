---
title: Agent modes and saved permissions
sidebar:
  label: Agent permissions
---

For a first task, select a [test folder](guide:workspace/) and **Ask me**. Try “Find the command for running tests in the README. Don’t edit anything or run the tests.” This lets you see which files the agent uses before granting longer access.

## Choose a conversation mode

Open **Agent mode** next to the message box before sending a request. Wait for the current run to finish before changing approval modes. In a project you need owner or editor access. The approval mode applies to your own runs in that conversation and becomes the default for new chats. If the menu is missing, ask an administrator to check **Code** or **MCP connections**. Plan mode also requires a configured server workspace or a selected local folder.

| Mode | When to use it |
| --- | --- |
| **Ask me** | Decide yourself. Actions requiring consent wait for you unless an existing rule covers them. |
| **Approve for me** | A [reviewer model](guide:review/) checks eligible actions. You decide if the check does not grant approval. An administrator must enable this mode first. |
| **Full access** | The agent can run available commands and use tools without routine confirmation. Choose **Enable full access**. The mode stays active until you switch it. |
| **Plan mode** | In a workspace, explore the task and agree on a [plan](guide:agents/) first. Choose an approval mode for execution. |

**Full access** still respects explicit blocks, project access and device permissions. Interactive MCP forms are unavailable. A tool may return an error if it needs additional access. [Tasks](guide:schedules/) have their own approval settings. Changing the chat mode leaves existing task settings intact.

## Decide what to allow

When an action card appears, review the execution location, file, command or URL, arguments and expected effect. Only the person who started the run can approve it. Action details show whether a person, a reviewer or a saved rule made the decision.

- **Allow once** covers only this action with the proposed parameters.
- **Decline** skips the action. Under **Explain a refusal**, you can add brief guidance, such as “Open the file for reading. Don’t run the script.”
- **Approval options → Block this action in chat… → Block** stores a block for these exact parameters in this conversation. It lasts until revoked, even with full access. Changed arguments are assessed separately.

### Allow repeats

Select the arrow beside **Allow once** to choose a scope and duration. Options depend on the operation. Sensitive actions may be ineligible for saved permissions.

1. Choose this conversation or, for a local folder, all chats using it. Keep **Allow once** for a single action.
2. Check the match. A file rule may allow the same operation on later versions of the file. A command ending in an ellipsis allows different arguments after the listed prefix. Such a rule excludes shell chains, substitutions and redirects.
3. Reopen the menu to change the duration if needed. The default is 30 days. Other choices are **This run**, **Until revoked** and, where supported, **Until this window closes**. The last option also expires after a minute offline.
4. Review the scope and duration in the card. Choose **Allow and remember**.

### Check what a group rule covers

- A file group covers ordinary files throughout the workspace and its subfolders. **Read and edit files** includes creating files. Hidden paths, keys, agent instructions and attachments are checked separately.
- An inspection group covers supported forms of `pwd`, `ls`, `wc`, `cat`, `head` and `tail`. A single command rule with an ellipsis covers just the indicated prefix.
- Site permissions are limited to one HTTPS origin in this chat. **Open and read** includes waiting and scrolling. **Read and interact** can also cover clicks. Typing and submitting forms require separate checks.
- A supported MCP group applies to the same method, connection and configuration. Only the pagination values `page`, `offset` and `limit` can vary within the range 0–500. Check the parameters in the action card.

In **Ask me**, for a [Mac window](guide:desktop/) you may allow navigation until disconnected. Typing, saving and sending require separate checks.

## Trust a project or folder

Go to **Settings → Account → Agent permissions → Trusted workspaces**. The list includes server projects you own or edit and workspace folders on your linked devices. You can also use **Server project trust** inside a project. The section appears when there is at least one eligible workspace. For local execution, set trust on the folder even if the chat belongs to a project.

In a project chat, the default trust rule covers creating and editing ordinary workspace files with `write_file` and `edit_file`. A shell command that changes the same file gets a separate check, as do protected paths. Saving your own selection for the server project or local folder replaces the default, even if you clear every option.

Creating a new working file such as `app/.test.js` follows the same rules as creating `app/test.js`. A leading dot alone does not require confirmation. Hidden folders, sensitive files such as `.env` and `.npmrc`, and changes to existing hidden files still require separate review.

Expand a workspace, select operations and choose **Save permissions**. The permissions apply to your runs across all chats in this workspace until revoked. Explicit blocks still apply. A sensitive action or one outside your request can still need review.

| Permission | What it covers |
| --- | --- |
| Read, list and search files | Find and read ordinary files. The model may receive their contents. |
| Create new files | Write a new file. Later changes may require edit access. |
| Edit existing files | Change existing file contents. Back up important work first. |
| Inspection and syntax checks | Supported forms of `ls`, `git status`, `node --check` and other checks. Git and Node may run code from local configuration. |
| Build and test | Examples include `npm test`, `cargo build`, `go test` and `pytest`. These can run project code. |
| Install locked dependencies without scripts | Examples include `npm ci --ignore-scripts` and `cargo fetch --locked`. Network requests and disk changes are possible. |

Only supported command forms qualify. Combined operations require every applicable permission. Commands run with the environment user’s privileges, can follow symbolic links and may reach outside the workspace folder. Grant trust only to familiar projects.

## Revoke a rule and verify

- For workspace trust, clear individual options or select **Clear all**, then **Save permissions**.
- Under saved permissions, check the tool, scope and duration in the 200 most recent active rules. Select **Revoke**. Lifting a block makes the action eligible for regular review again.
- Repeat the test request in **Ask me** mode. If an action still runs automatically, check the other active rules and workspace trust. Changing trust or revoking a rule sends actions it approved back for review if execution has not started. Revocation does not undo completed actions. Revoke device and folder access [separately](guide:desktop/).
