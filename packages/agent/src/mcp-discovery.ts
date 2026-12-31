import { dataBlock } from "./tool-output.ts";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { sql, type Database } from "@runoza/db";
import { ExecutionError } from "@runoza/execution";
import { extensionCatalog } from "@runoza/resources";
export function createMcpDiscovery(
  db: Database,
  runId: string,
  authorize: () => Promise<{
    owner_id: string;
    organization_id: string;
    project_id: string | null;
  }>,
  onTool?: (id: string) => Promise<void>,
): AgentTool[] {
  return ["mcp_search", "mcp_schema"].map((name) => ({
    name,
    label: name,
    replay: "never",
    description:
      name === "mcp_search"
        ? "Find allowed MCP tools and connection IDs by task. Returns names only for uncached tools. Inspect inputs with mcp_schema."
        : "Read one cached MCP tool schema. Refresh missing schemas with mcp_list if available. Metadata never grants permission.",
    parameters: {
      type: "object",
      properties:
        name === "mcp_search"
          ? {
              query: { type: "string", maxLength: 1000 },
              offset: { type: "integer", minimum: 0 },
            }
          : { connectionId: { type: "string" }, tool: { type: "string" } },
      required: name === "mcp_search" ? ["query"] : ["connectionId", "tool"],
      additionalProperties: false,
    },
    execute: async (_id, args) => {
      const scope = await authorize();
      const a = args as {
        query?: string;
        offset?: number;
        connectionId?: string;
        tool?: string;
      };
      const rows = (
        await sql<{
          id: string;
          name: string;
          allowed_tools: string[];
          tool_catalog: {
            appOnly?: boolean;
            name: string;
            description?: string;
            inputSchema: Record<string, unknown>;
          }[];
        }>`SELECT m.id,m.name,m.allowed_tools,COALESCE(tc.catalog,'[]'::jsonb) AS tool_catalog FROM mcp_connections m JOIN chat_runs r ON r.mcp_connections ? m.id::text JOIN conversations c ON c.id=r.conversation_id LEFT JOIN mcp_tool_catalog tc ON tc.connection_id=m.id AND tc.owner_id=r.owner_id WHERE r.id=${runId}::uuid AND r.status='running' AND m.enabled AND m.organization_id=c.organization_id`.execute(
          db,
        )
      ).rows;
      const run = (
        await sql<{
          conversation_id: string;
        }>`SELECT conversation_id FROM chat_runs WHERE id=${runId}::uuid`.execute(
          db,
        )
      ).rows[0];
      if (!run) throw new ExecutionError("RUN_CANCELLED");
      const available = await extensionCatalog(
        db,
        { id: scope.owner_id, organization_id: scope.organization_id },
        scope.project_id,
        run.conversation_id,
        "mcp",
      );
      const allowed = new Set(
        available
          .filter((x) => x.kind === "mcp" && x.available && x.enabled)
          .map((x) => x.id),
      );
      const tools = [];
      for (const row of rows) {
        if (!allowed.has(row.id)) continue;
        for (const tool of row.allowed_tools) {
          const cached = row.tool_catalog.find((x) => x.name === tool);
          if (cached?.appOnly) continue;
          tools.push({
            connectionId: row.id,
            connection: row.name,
            name: tool,
            namespace: row.id + ":" + tool,
            description: cached?.description ?? "",
            schema: cached?.inputSchema ?? null,
          });
        }
      }
      let result: unknown;
      if (name === "mcp_search") {
        const words = (a.query ?? "")
          .toLocaleLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        const matches = tools
          .map((t) => ({
            t,
            score: words.reduce(
              (n, w) =>
                n +
                Number(
                  (t.name + " " + t.description + " " + t.connection)
                    .toLocaleLowerCase()
                    .includes(w),
                ),
              0,
            ),
          }))
          .filter((x) => !words.length || x.score > 0)
          .sort(
            (a, b) =>
              b.score - a.score || a.t.namespace.localeCompare(b.t.namespace),
          )
          .map((x) => x.t);
        const offset = a.offset ?? 0;
        result = {
          tools: matches
            .slice(offset, offset + 20)
            .map(({ schema, ...tool }) => ({
              ...tool,
              description: tool.description.slice(0, 480),
              cached: Boolean(schema),
            })),
          total: matches.length,
          nextOffset: offset + 20 < matches.length ? offset + 20 : null,
        };
      } else {
        const tool = tools.find(
          (t) => t.connectionId === a.connectionId && t.name === a.tool,
        );
        if (!tool) throw new ExecutionError("MCP_TOOL_DENIED");
        result = tool.schema
          ? tool
          : {
              ...tool,
              message: "Schema not cached. Use mcp_list for this connection.",
            };
      }
      await authorize();
      const block = dataBlock(result);
      const action = (
        await sql<{
          id: string;
        }>`INSERT INTO code_actions(run_id,tool,input,status,output) VALUES (${runId}::uuid,${name},${JSON.stringify(args)},'completed',${block.text}) RETURNING id`.execute(
          db,
        )
      ).rows[0]!;
      await onTool?.(action.id);
      return {
        content: [block],
        details: { actionId: action.id },
      };
    },
  }));
}
