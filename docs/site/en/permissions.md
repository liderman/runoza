---
title: Agent modes and saved permissions
---

For a first task, select a [test folder](guide:workspace/) and **Ask me**. Try “Find the command for running tests in the README. Don’t edit anything or run the tests.” This lets you see which files the agent uses before granting longer access.

## Choose a conversation mode

Open **Agent mode** next to the message box before sending a request. Wait for the current run to finish before changing approval modes. In a project you need owner or editor access.

| Mode | When to use it |
| --- | --- |
| **Ask me** | Decide yourself. Actions requiring consent wait for you unless an existing rule covers them. |
| **Approve for me** | A [reviewer model](guide:review/) checks eligible actions. You decide if the check does not grant approval. An administrator must enable this mode first. |
| **Full access** | The agent can run available commands and use tools without routine confirmation. Choose **Enable for this conversation**. The mode stays active until you switch it. |
| **Plan mode** | In a workspace, explore the task and agree on a [plan](guide:agents/) first. Choose an approval mode for execution. |

**Full access** still respects explicit blocks, project access and device permissions. Interactive MCP forms are unavailable. A tool may return an error if it needs additional access. [Tasks](guide:schedules/) have their own approval settings. Changing the chat mode leaves existing task settings intact.

## Decide what to allow

When an action card appears, review the execution location, file, command or URL, arguments and expected effect. Only the person who started the run can approve it. Action details show whether a person, a reviewer or a saved rule made the decision.

- **Allow once** covers only this action with the proposed parameters.
- **Decline** skips the action. Under **Explain a refusal**, you can add brief guidance, such as “Open the file for reading. Don’t run the script.”
- **More options → Block this action in chat… → Block** stores a block for these exact parameters in this conversation. It lasts until revoked, even with full access. Changed arguments are assessed separately.

### Allow repeats

If the card offers **More options**, open **Approval scope** and read the explanation below the selection. Options depend on the operation. Sensitive actions may be ineligible for saved permissions.

1. Choose this conversation or, for a local folder, all chats using it. Keep **Only once** for a single action.
2. Check the match. A file rule may allow the same operation on later versions of the file. A command ending in an ellipsis allows different arguments after the listed prefix. Such a rule excludes shell chains, substitutions and redirects.
3. Choose **Permission duration**. The default is 30 days. Other choices are **This run**, **Until revoked** and, where supported, **Until this window closes**. The last option also expires after a minute offline.
4. Choose **Allow and remember**. For repeated requests Runóza may suggest a rule. Check its scope or select **Not now** or **Don’t suggest again**.

Group rules can cover reading or editing files in subfolders, inspection commands, pages on one site or a specific MCP method. Read the card before agreeing. For example, permission to read a site excludes form submission. For a [Mac window](guide:desktop/), you may allow navigation until disconnected. Typing, saving and sending require separate checks.

## Trust a project or folder

Go to **Settings → Account → Agent permissions → Trusted workspaces**. The list includes server projects you own or edit and workspace folders on your linked devices. You can also use **Server project trust** inside a project.

Expand a workspace, select operations and choose **Save permissions**. The selected permissions cover your runs in every chat in that workspace until revoked, without individual prompts.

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
- Under saved permissions, find the tool, scope and duration. Select **Revoke**. Lifting a block makes the action eligible for regular review again.
- Repeat the test request in **Ask me** mode. If an action still runs automatically, check the other active rules and workspace trust. Revocation does not undo completed actions. Revoke device and folder access [separately](guide:desktop/).
