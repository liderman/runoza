// Applied to the model's copy only. Device input validators and permission
// matchers keep their original schemas. Explicit descriptions take priority.
export type FieldSchema = {
  properties?: Record<string, FieldSchema>;
  items?: FieldSchema;
  description?: string;
};
const fields: Record<string, string> = {
  path: "File relative to the workspace root.",
  expectedHash: "Current destination SHA-256, or null to create.",
  destination: "Relative workspace path with an existing parent.",
  content: "UTF-8 text to write.",
  append: "Append instead of replacing. Default false.",
  oldText: "Copy a unique fragment. Include surrounding lines for context.",
  newText: "Replacement text. Empty deletes the fragment.",
  query: "Search terms. Empty lists available entries.",
  offset: "Zero-based item index. Continue with nextOffset.",
  connectionId: "Connection UUID from mcp_search.",
  tool: "Exact tool name within the connection.",
  arguments: "Object matching the selected tool's input schema.",
  versionId: "Package versionId supplied with the active skill.",
  command: "Shell command in the selected workspace.",
  checkLabel: "Optional label for a command outcome in the activity panel.",
  task: "Assignment in English with constraints, paths and required evidence.",
  input: "Self-contained skill assignment in English.",
  "run_skill.name":
    "Exact skill name from the pinned catalog or skills_search.",
  "skills_search.offset": "Zero-based index. Add 20 for the next full page.",
  name: "Exact name of your direct child.",
  message: "Plain text for the recipient.",
  "send_message.message":
    "Instructions in English. Preserve quoted data verbatim.",
  snapshot: "ID from the latest observation.",
  ref: "Element number in that snapshot.",
  text: "Replacement text. Empty clears the field.",
  key: "Key or shortcut to press.",
  direction: "Scroll direction.",
  pixels: "Scroll distance in pixels.",
  url: "Absolute HTTP(S) URL.",
  tabId: "Exact ID from browser_tab_list.",
  x: "Pixel column from the left.",
  y: "Pixel row from the top.",
  "edit_file.expectedHash":
    "Optional file sha256. Omit to use the last read or matching search excerpt.",
  "write_file.expectedHash":
    "Optional file sha256. Omit for automatic revision checks. Null forces exclusive creation.",
  "workspace_list.path": "Relative directory. Use . for the root.",
  "workspace_search.path":
    "Relative file or directory. Use . for the project root.",
  "workspace_search.query": "Case-sensitive text or pattern for one line.",
  "workspace_search.mode":
    "literal by default. Use regex for RE2 patterns without delimiters.",
  "workspace_search.before": "Lines before each match (default 0).",
  "workspace_search.after": "Lines after each match (default 0).",
  "workspace_search.context":
    "Lines on both sides. Overrides before and after.",
  "workspace_search.limit":
    "Matching lines per page (default 30, maximum 100).",
  "workspace_search.glob":
    "Pattern with * or ? relative to the directory, or the basename for a single file.",
  "workspace_search.offset":
    "Matching lines to skip. Copy nextOffset, starting at 0.",
  "files_list.prefix": "Filter virtual paths by prefix.",
  "files_list.limit": "Maximum files. Default 50.",
  "files_read.limit": "Maximum UTF-16 characters.",
  "files_search.query": "Literal case-sensitive text.",
  "files_search.limit": "Maximum matching excerpts.",
  "files_write.expectedHash": "Current sha256 from files_read or files_list.",
  "files_delete.expectedHash": "Current sha256 from files_read or files_list.",
  "files_export.path":
    "Source path under runoza-files/ or attachment:<imageId> from this conversation.",
  "skills_copy.path": "Relative resource path from the active skill.",
  "skills_resource.path": "Relative resource path from the active skill.",
  "history_read.actionId": "Saved action UUID from this conversation.",
  "history_read.offset": "Unicode code point index from nextOffset.",
  "history_read.limit": "Page size, up to 12000 characters.",
  "web_read.sourceId": "ID from web_search in this run.",
  "plan_update.expectedVersion": "Current plan version for this run.",
  "plan_update.plan": "Complete updated plan.",
  "plan_update.summary": "Goal and approach.",
  "plan_update.steps": "Ordered steps with stable IDs.",
  "plan_update.id": "Unique, stable step ID.",
  "plan_update.title": "Concrete step to perform.",
  "plan_update.status": "At most one step may be in progress.",
  "plan_update.reason": "Required for blocked steps.",
  "research_readonly.context": "Relevant facts to share with the researcher.",
  "read_batch.calls": "Independent reads in desired result order.",
  "read_batch.id": "Unique ID within this batch.",
  "read_batch.tool": "One of the listed read tools.",
  "analyze_image.width": "Crop width in pixels.",
  "analyze_image.height": "Crop height in pixels.",
  "analyze_image.zoom": "Magnification after cropping.",
  "browser_history.command": "Navigation action for the active tab.",
  "browser_wait.condition": "Page condition to await.",
  "browser_wait.value":
    "Observed text, control name or URL fragment. Omit for load.",
  "browser_wait.timeoutMs": "Timeout in milliseconds. Default 5000.",
  "browser_drag.fromRef": "Source element in this snapshot.",
  "browser_drag.toRef": "Drop target in the same snapshot.",
  "computer_request_access.app": "Exact application name or bundle ID.",
  "computer_request_access.purpose": "Brief reason in the user's language.",
  "computer_select.id": "Shared window ID from computer_windows.",
  "computer_launch.id": "Launchable app ID from computer_windows.",
  "computer_find.text": "Substring of a label, value, placeholder or role.",
  "computer_wait.text": "Known accessible text to await.",
  "computer_read.offset":
    "Start at zero or use nextOffset with a fresh snapshot.",
  "computer_action.action": "Operation listed for this element.",
  "computer_pointer.action": "Pointer gesture at these coordinates.",
  "computer_drag.toX": "Destination pixel column.",
  "computer_drag.toY": "Destination pixel row.",
  "computer_type.text": "One line for the focused field.",
};

export function describeFields(name: string, schema: FieldSchema): FieldSchema {
  const result = { ...schema };
  if (schema.items) result.items = describeFields(name, schema.items);
  if (schema.properties)
    result.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([field, value]) => {
        const description =
          value.description ?? fields[name + "." + field] ?? fields[field];
        return [
          field,
          describeFields(name, description ? { ...value, description } : value),
        ];
      }),
    );
  return result;
}
