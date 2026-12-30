---
title: MCP connections
---

Connect MCP to let the agent use tools provided by another service, such as a search tool for your internal knowledge base. To reuse a workflow, create a [skill](guide:skills/).

Enable **MCP connections** under **Administration → Available features**. Choose a [model](guide:models/) with tool support. Use Streamable HTTP for a service with a URL. For a program that runs in a workspace, choose stdio and enable **Code** as well.

## Connect an HTTP service

1. Open **Extensions → MCP → Add MCP**. Choose who can use the connection. It is personal by default. Sharing with a project requires write access. Administrators can add organization-wide connections. The audience sees the connection settings. Each person supplies their own credentials.
2. Enter a name of up to 100 characters and choose **Streamable HTTP**. Under **MCP endpoint**, enter the service’s final URL (up to 2,000 characters), such as `https://example.org/mcp`. Include the endpoint path. Omit usernames, passwords, query parameters after `?` and fragments after `#`. Redirects are blocked.
3. Leave **Allowed tools** blank if you do not know the exact names yet. This blocks all calls. Keep **Available in chat** checked and select **Save**.
4. If the service requires authorization, connect your account on the MCP card. Skip this step for a public service.
5. Select **Configure → Discover using my key**. Discovery queries the saved endpoint. Select only the tools you need and save. Start with a read-only tool. **Allow all discovered tools** replaces your selection with the entire list, which may include write operations.

You can also enter exact names, one per line. Use up to 2,000 unique names of 1–64 characters each. Use letters A–Z or a–z, digits, `-`, `_` and `.`. Discovering or refreshing tools does not grant access.

### Personal key or OAuth

- For OAuth, select **Connect OAuth → Open authorization**, complete sign-in on the service’s website, return to Runóza and choose **Done**. To switch accounts, use **Reconnect OAuth**.
- For a token, select **My key** or **Change my key**. Paste just the token (up to 8,000 characters) into **Bearer token**, without the `Bearer` prefix. Select **Save**. Saving an empty field deletes your key. **Cancel** keeps it unchanged.
- If you set up both methods, available OAuth authorization takes precedence. To remove both, disconnect OAuth and delete the token separately.

Clearing **Available in chat** and saving disables the connection for everyone using it. To disable it just for yourself, choose **Extensions → Manage → Catalog → For me** and switch off the connection in the list. Renaming or disabling a connection preserves credentials. Saving a different transport, endpoint or command clears the tool cache and removes keys and OAuth credentials **for everyone using that connection**. Reauthorize and refresh the tools after a change.

## Allow an internal address

By default Runóza connects to public HTTPS services on port 443. The server must be able to resolve the host to IPv4 and reach it. In Compose, `localhost` refers to the calling container. Use an address reachable from both the API and worker. For HTTP, an internal network or a different port, a system administrator opens **Administration → MCP**. Under **Allowed internal MCP origins**, enter up to 100 trusted origins, one per line. Include only the scheme, host and port.

| Where to enter it | Example |
| --- | --- |
| Administration allowlist | `http://192.168.1.100:9584` |
| Connection endpoint | `http://192.168.1.100:9584/mcp` |

Omit wildcards, paths and secrets from the allowlist. Select **Save**. Changes apply without a restart, including subsequent requests in open sessions. Clearing the list removes organization exceptions. Additional entries from `MCP_ALLOWED_INTERNAL_ORIGINS` appear as read-only. In the server environment, separate origins with commas. If OAuth uses a separate host, add its exact origin to `MCP_OAUTH_ALLOWED_ORIGINS` as well. This list does not grant network access on its own.

## Run a program over stdio

Choose **Extensions → MCP → Add MCP → stdio · in workspace**. Install the program and dependencies in the target [workspace](guide:workspace/) first. Under **Command and arguments**, enter the executable on the first line and each argument on a separate line. Use up to 32 lines of 2,000 characters each. Keep secrets out of the arguments. For an installed server invoked as `node server.mjs`, enter

```text
node
server.mjs
```

Enter the exact names of allowed tools and save. The program starts when requested in a suitable workspace. Server execution requires Open Terminal. For local work, connect the [desktop app](guide:desktop/) and select a folder on the right device in the chat.

### Connect a local configuration

Add a definition to your user `config.toml` or to `.runoza/config.toml` in the selected workspace. The example uses an environment variable named `MY_MCP_TOKEN` on the device. Replace `search` with your tool’s name.

```toml
[mcp_servers.docs]
command = "node"
args = ["server.mjs"]
allowed_tools = ["search"]
env = { TOKEN = "env:MY_MCP_TOKEN" }
```

For stdio, set `cwd` to a workspace subdirectory using a relative path without `..`. In `env`, use references such as `env:MY_MCP_TOKEN` only. Both variable names must start with an ASCII letter or underscore and may also contain digits after the first character. For HTTP, replace `command`, `args`, `env` and `cwd` with `url = "https://example.org/mcp"`. The Runóza server connects without a device binding. For either transport, `enabled = false` disables the connection and an empty `allowed_tools` blocks calls.

In the desktop app, open **Extensions → Manage → Local sources → Refresh**. Choose **Connect** on the entry. Review the command, arguments, working directory, variable references and installation scope, then confirm. Runóza registers variable references and resolves the values on the device. The local program receives the values and can include them in its output. Connect only programs you trust. Update the registration after configuration changes. A device-bound stdio connection can be personal or shared with a project. It requires a workspace on that device.

In the [CLI](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md#cli-and-local-sources), `mcp list --local` shows local entries and `mcp test docs --local` starts the saved program in the current folder to check the connection and tool list. Preview compatible TOML or JSON imports with `mcp import ./mcp.json`. Add `--apply` to save entries to the user’s `config.toml` or include `--scope project` to write to `.runoza/config.toml` in the current folder. Review name conflicts before replacing entries with `--replace`. Connect the entries under Local sources.

## Verify access in a chat

Open **Extensions → Manage → Catalog**, choose the project and check **Settings scope**. Changing projects resets the scope to **For me**. Enabling takes effect immediately. Shared project settings require write access. Organization settings require a system administrator. The card shows your effective access after organization restrictions.

The **Enabled** tab lists extensions enabled for you. Availability also depends on server settings, workspace and device. For HTTP, select **Refresh tools**. Compare the counts of allowed tools and schemas in your cache. **Pin** preloads available schemas and becomes available once you have schemas to load. Without pinning, the agent requests schemas when needed. Authorization and [action approvals](guide:permissions/) are separate checks.

In a chat, open the add menu → **MCP connections → Try**. Edit the example, such as “Use Knowledge base to find the return policy and give me its link. Leave everything unchanged.” Send it and check the tool in the activity history. If the agent searched the catalog or looked up a schema, check for a separate MCP tool call and its result. If a connection drops during a write, verify the external result before retrying.

### If a tool asks a question

Open the marked chat. Verify the server, tool and question on the activity card. Only the run owner can send an answer, decline or cancel. Forms support up to 16 fields. A tool can ask for text of up to 4,000 characters, a date, a number, a whole number, a yes or no answer or a single choice. An asterisk marks required fields. Review the limits and prefilled values. Clear optional fields to omit them.

**Send answer** passes the values to the tool. **Decline** and **Cancel** tell the tool your choice without sending field values. To end the entire run, select **Stop response** in the chat. An answer supplies data to the current call without granting additional permissions. Enter passwords and keys only in the connection settings.

Enable **Questions from MCP tools** in **Administration → Available features**. Forms are unavailable in Full access and [tasks](guide:schedules/). The default response window is 120 seconds. Set `MCP_FORM_TIMEOUT_SECONDS` in the worker environment to an integer from 5 to 300. You can reopen a chat while the call is active. Expired forms no longer accept responses.
