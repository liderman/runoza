import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { Server, type JSONValue } from "@modelcontextprotocol/server";

export type BuiltinTool = {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, JSONValue>;
    required: string[];
    additionalProperties: false;
  };
};

// Each channel has exactly one caller and one already reviewed operation.
// No credentials, ports or shared state survive the call.
export async function callBuiltinMcp(
  catalog: BuiltinTool[],
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
  invoke: (input: Record<string, unknown>) => Promise<unknown>,
) {
  const [local, remote] = InMemoryTransport.createLinkedPair();
  const server = new Server(
    { name: "runoza-artifacts", version: "1" },
    { capabilities: { tools: {} } },
  );
  const client = new Client({ name: "runoza", version: "1" });
  server.setRequestHandler("tools/list", async () => ({ tools: catalog }));
  let failure: unknown;
  server.setRequestHandler("tools/call", async (request) => {
    if (request.params.name !== name || !catalog.some((t) => t.name === name))
      throw Error("MCP_TOOL_DENIED");
    try {
      signal.throwIfAborted();
      const value = await invoke(request.params.arguments ?? {});
      return { content: [{ type: "text", text: JSON.stringify(value) }] };
    } catch (error) {
      failure = error;
      return {
        content: [{ type: "text", text: "Action failed" }],
        isError: true,
      };
    }
  });
  try {
    await server.connect(remote);
    await client.connect(local);
    const result = await client.callTool(
      { name, arguments: args },
      { signal, timeout: 600000 },
    );
    if (failure) throw failure;
    const block = result.content[0];
    if (result.isError || block?.type !== "text") throw Error("MCP_RESPONSE");
    return JSON.parse(block.text) as unknown;
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
}
