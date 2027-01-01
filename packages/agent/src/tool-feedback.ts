import type { Agent } from "@earendil-works/pi-agent-core";
import { renderResult } from "./tool-output.ts";
import type { ToolResult } from "./result-budget.ts";

// Pi rejects missing tools and invalid parameters before the tool wrapper runs.
// Its default error echoes all arguments, including entire file replacements.
// Preserve field paths and constraints, without duplicating the submitted data.
export function rejectedCall(name: string, args: unknown, result: ToolResult) {
  const part = result.content[0];
  const raw = part?.type === "text" ? part.text : "";
  const text = raw.startsWith("Validation failed for tool ")
    ? raw.split("\n\nReceived arguments:", 1)[0]!.slice(0, 1200) +
      "\nCheck the named fields against the current tool schema."
    : raw.startsWith("Invalid arguments for tool ")
      ? "Invalid arguments. Supply one valid JSON object matching the tool schema."
      : raw === "Tool " + name + " not found"
        ? "Unknown tool. Choose an exact name from the current tool list."
        : raw.slice(0, 1200) || "Tool call rejected.";
  return renderResult(
    name,
    { ...result, isError: true, content: [{ type: "text", text }] },
    (args as { outputFormat?: unknown } | null)?.outputFormat === "json"
      ? "json"
      : "toon",
  ).content;
}

export function handleRejectedCalls(agent: Agent) {
  // Pi emits execution_end before constructing the toolResult for history.
  // Only pre-dispatch failures lack a duration. Never re-render executed calls.
  const inputs = new Map<string, unknown>();
  agent.subscribe((event) => {
    if (event.type === "tool_execution_start")
      inputs.set(event.toolCallId, event.args);
    if (event.type === "tool_execution_end") {
      const args = inputs.get(event.toolCallId);
      inputs.delete(event.toolCallId);
      if (event.isError && event.durationMs === undefined)
        event.result.content = rejectedCall(event.toolName, args, event.result);
    }
  });
}

const hints: Record<string, string> = {
  TEMP_PATH:
    "No file was accessed. Use the literal path $RUNOZA_TMPDIR/filename with the regular file tools. Do not traverse or guess the parent directory.",
  FILE_PATH:
    "Use a relative path with an existing parent directory in the workspace, or the provided scratch directory for temporary files.",
  FILE_RANGE:
    "Check page bounds. Use the previous nextOffset or omit the range.",
  FILE_READ_REQUIRED:
    "Read this file with read_file first. Retry with the current text and omit expectedHash.",
  FILE_CONFLICT:
    "Read the current file again and preserve changes. Omit expectedHash on retry.",
  FILE_UNAVAILABLE:
    "Check that the parent directory exists and the path points to an accessible regular file.",
  FILE_CHUNK_SIZE: "Reduce the chunk and append with the latest sha256.",
  FILE_SIZE: "The file exceeds this tool's size limit. Select a smaller file.",
  FILE_QUOTA: "Storage quota reached. Do not retry until space is available.",
  FILE_LIST_LIMIT: "Choose a narrower directory or use a bounded search.",
  FILE_SEARCH_PATTERN:
    "Use a valid RE2 pattern without backreferences or lookaround, or choose literal mode.",
  FILE_SEARCH_INPUT:
    "Use a single-line query, mode literal or regex, a glob with * or ?, offset >= 0, limit 1–100 and 0–100 lines for before, after or context.",
  FILE_EDIT_AMBIGUOUS:
    "Multiple matches. Include unique surrounding lines in oldText and keep them in newText.",
  FILE_EDIT_MATCH:
    "No matching fragment. Read the current lines and copy a short unique block into oldText.",
  FILE_EDIT_INPUT: "Use a UTF-8 file and a nonempty exact oldText fragment.",
  ARTIFACT_PATH: "Choose a relative path to the requested deliverable.",
  ARTIFACT_INVALID: "Choose a nonempty regular workspace file.",
  ARTIFACT_SIZE:
    "The snapshot exceeds 64 MiB. Provide a smaller file or use the workspace download.",
  NOT_FOUND: "Use a saved actionId from this conversation.",
  UNKNOWN_AGENT: "Use the exact name of a direct child in this run.",
  EMPTY_AGENT_INPUT: "Provide nonblank values for all required fields.",
  AGENT_COUNT_LIMIT:
    "Use an existing child by name or finish the work directly.",
  AGENT_DEPTH_LIMIT: "Finish the assignment directly at this depth.",
  READ_BATCH_INPUT: "Use distinct item IDs and only the listed read tools.",
  SKILL_PUBLICATION_INVALID:
    "Provide name, category, description and exactly one of content (instructions) or members (shared skill names).",
  SKILL_MEMBERS_INVALID:
    "Use distinct names of shared individual skills. Exclude sets and private skills.",
  SKILL_MANUAL_ONLY_PIN:
    "Manual-only skills cannot be pinned. Install without pinning.",
  SKILL_UNAVAILABLE:
    "Check the exact name in skills_search. If needed and authorized, use skills_install(name) before retrying.",
  SKILL_RECURSION:
    "This skill is already running in your delegation chain. Complete your assignment using the supplied instructions or report any blocker. Do not invoke this skill again.",
  SKILL_AMBIGUOUS:
    "Multiple skills have this name. Ask the user to select one explicitly or rename it.",
  SKILL_CHANGED: "Refresh skill metadata before using its resources.",
  SKILL_RESOURCE_MISSING: "Use an exact resource path from the active skill.",
  SKILL_RESOURCE_INVALID:
    "Use the versionId and relative resource path from the active skill.",
  SKILL_RESOURCE_LIMIT: "Use skills_copy for larger resources if available.",
  MCP_TOOL_DENIED:
    "Choose a permitted connectionId and tool name from mcp_search.",
  MCP_CHANGED:
    "The connection changed. Refresh discovery before a new request.",
  MCP_WORKSPACE_REQUIRED: "Select a compatible workspace for this connection.",
  MCP_DEVICE_REQUIRED: "Reconnect the workspace's desktop device.",
  MCP_UNAVAILABLE: "Check enabled connections with mcp_search.",
  MCP_INVALID: "Check the tool name and arguments against mcp_schema.",
  MCP_INPUT_LIMIT: "Reduce the argument size.",
  MCP_OUTPUT_LIMIT: "Request fewer rows or a narrower range.",
  MCP_AUTH: "Ask the user to reconnect the integration.",
  MCP_REAUTHORIZE: "Ask the user to authorize the integration again.",
  MCP_OAUTH_EXPIRED: "Ask the user to reconnect the integration.",
  PLAN_TOOL_DENIED: "Use read-only tools in planning mode.",
  PLAN_CONFLICT: "Use the current plan version and preserve existing steps.",
  PLAN_ORDER_INVALID: "Keep existing step IDs in order and append new steps.",
  PLAN_INVALID:
    "Use distinct step IDs, at most one active step and a reason for each blocker.",
  SEARCH_INVALID_SOURCE: "Use a sourceId returned by web_search in this run.",
  SEARCH_INVALID_INPUT: "Check the public query, provider and result count.",
  SEARCH_PRIVATE_OR_RESTRICTED:
    "Respect source restrictions. Never send private data.",
  COMPUTER_INPUT_INVALID:
    "Check required fields and use a current window observation.",
  BROWSER_INPUT_INVALID:
    "Check the parameters and use fresh tab and element references.",
  BROWSER_VERIFICATION_REQUIRED:
    "Pause browser actions until verification is complete.",
  TEMP_CONTENT:
    "Supply content for the temporary file write, including empty text if intended.",
  TEMP_UNAVAILABLE:
    "This executor does not support conversation temp files. Check the desktop version.",
  LOCAL_EXECUTION_FAILED: "Check the selected folder and desktop connection.",
  ENVIRONMENT_FAILED: "Workspace setup failed. Check environment availability.",
  DEVICE_OFFLINE: "Reconnect the selected desktop before continuing.",
};
export function errorHint(name: string, code: string) {
  if (name === "edit_file" && code === "FILE_READ_REQUIRED")
    return "Use a complete, unclipped search excerpt containing oldText or read the target lines with read_file. Omit expectedHash.";
  if (name === "files_export" && code === "FILE_PATH")
    return "Use a runoza-files/ source or attachment:<imageId> and a relative destination with an existing parent directory in the workspace.";
  if (name.startsWith("files_") && code === "FILE_PATH")
    return "Use a virtual path beginning with runoza-files/.";
  if (name === "write_file" && code === "FILE_RANGE")
    return "Use offset and deleteCount together within existing UTF-8 text. Count UTF-16 units, preserve whole characters, use the latest hash and omit append.";
  if (name === "read_file" && code === "FILE_RANGE")
    return "Use one range mode. Omit bounds for the first page, then follow nextOffset.";
  if (name === "files_create" && code === "FILE_CONFLICT")
    return "Choose an unused path or read the existing file before files_write.";
  if (name === "files_export" && code === "FILE_CONFLICT")
    return "Check the source and use the latest destination sha256.";
  if (Object.hasOwn(hints, code)) return hints[code]!;
  if (code.startsWith("VERIFICATION_"))
    return "Pause browser actions and ask the user to complete the check.";
  if (code.startsWith("MCP_"))
    return "Check the connection and tool schema before continuing.";
  if (code.startsWith("SEARCH_"))
    return "Stop using this provider and report any evidence gaps.";
  if (code.startsWith("RESEARCH_"))
    return "Use available evidence or investigate directly.";
  return "Check the tool requirements and report any remaining blocker.";
}
export function diagnosticText(name: string, code: string, input?: unknown) {
  if (
    name === "read_file" &&
    code === "FILE_RANGE" &&
    input &&
    typeof input === "object"
  ) {
    const { startLine, endLine, continueAt, offset, limit } = input as {
      startLine?: number;
      endLine?: number;
      continueAt?: number;
      offset?: number;
      limit?: number;
    };
    if (startLine !== undefined && endLine !== undefined && endLine < startLine)
      return (
        "FILE_RANGE. endLine (" +
        endLine +
        ") is an inclusive line number, not a count. It must be at least startLine (" +
        startLine +
        "). Omit endLine for a full page."
      );
    if (
      (startLine !== undefined && continueAt !== undefined) ||
      ((offset !== undefined || limit !== undefined) &&
        (startLine !== undefined ||
          endLine !== undefined ||
          continueAt !== undefined))
    )
      return "FILE_RANGE. Mixed units. Choose startLine with optional endLine, continueAt from nextOffset, or character offset with limit.";
    return "FILE_RANGE. Requested position is outside the file or splits a character. Check totalLines, or omit bounds and copy nextOffset into continueAt.";
  }
  return code + ". " + errorHint(name, code);
}
