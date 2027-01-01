# Skills and MCP

See the [catalog and configuration guide](extensions-guide.md) for bundled skills,
server directories, shared sets, administrator defaults, personal settings and agent tools.

## Skills

In Extensions, **Skills** lists organization skills and **Skill sets** groups them. Open a card to inspect details and switch between a set and its members. Publish a ZIP, folder or individual files with a single `SKILL.md`, or create a set from the searchable member list. **Versions** manages personal and project instructions and the history of shared skills. Each published
version is immutable. A conversation stores the selected versions, and each read rechecks
live access. Use slash commands to include full instructions for a specific turn. The
agent sees the names and descriptions of pinned skills and can delegate a task by skill name. The subagent receives the instructions.

## MCP connections

The system administrator creates connections in Extensions → MCP: Streamable HTTP address or stdio command, list of allowed tool names, availability for selection. For the saved HTTP connection, you can request a tool catalog. Detection does not automatically allow tools. Each user saves the Bearer key separately; it is encrypted with a user-specific connection and is not issued to other users. Changing the configuration resets the private keys so that the previously issued secret is not sent to the new address.

In the conversation, select the workspace and up to four connections. The agent receives `mcp_list` and `mcp_call`. Before the action requires confirmation in the chat; you can see the server, command/address and arguments, but not the key. Unauthorized tool is rejected before accessing the server. The connection is disabled or changed after the confirmation request is not executed.

HTTP is executed by the server infrastructure and does not occupy Open Terminal. Stdio runs only in the selected executor: on the local device or in the server workspace. The command is set by an array of arguments (one per line), without interpreting the shell. Runoza does not install programs automatically and does not load plugins into a trusted worker. The executable file and Python 3 must already be present in the work environment.

## Network and limitations

By default, public HTTPS is allowed on port 443. URLs with credentials, query or fragment are prohibited; redirect is not executed. DNS addresses are verified and the selected address is assigned to the connection. For internal corporate servers, the operator sets the exact origins through `MCP_ALLOWED_INTERNAL_ORIGINS`; metadata/link-local addresses remain prohibited. Do not use this parameter as a global circumvention of network policy.

Implemented tools and Streamable HTTP (JSON/SSE response to POST) on MCP 2025-06-18, coordination also from 2024-11-05 and 2025-03-26. Operation limits: 30 seconds and 1 MiB response; directory up to 100 tools/10 pages. Unknown call result is not repeated automatically.

While there are no OAuth MCP, legacy HTTP+SSE, resources/prompts/sampling, permanent stdio sessions, packet installation or marketplace. Each stdio operation runs a separate process: servers with a state between calls require further work. POSIX/Python 3 implementation tested; Windows is not declared supported. IPv6-only remote endpoints are not yet supported. Stdio keys through the environment are not yet transmitted. This is a limited implementation of the client tools, not a full implementation of the entire MCP standard.

Protocol sources: [Transports](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports), [Tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools).
