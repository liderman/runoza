import assert from "node:assert/strict";
// Check first-party instructions only. User input and tool data can be in any language.
export function checkInstructionLanguage(text: string, context: string) {
  assert.doesNotMatch(text, /(?!\p{Script=Latin})\p{Letter}/u, context);
}

export function checkSystemMessages(body: { messages?: unknown }) {
  assert.ok(Array.isArray(body.messages));
  const system = body.messages.filter(
    (m) => m.role === "system" || m.role === "developer",
  );
  assert.ok(system.length, "Missing system instructions");
  for (const m of system)
    checkInstructionLanguage(JSON.stringify(m.content), m.role);
}

type Field = {
  description?: string;
  properties?: Record<string, Field>;
  items?: Field;
};

function checkFields(path: string, schema: Field) {
  for (const [field, property] of Object.entries(schema.properties ?? {})) {
    const key = path + "." + field;
    assert.ok(
      property.description && property.description.trim(),
      key + " needs a field description",
    );
    checkInstructionLanguage(property.description, key);
    checkFields(key, property);
  }
  if (schema.items) checkFields(path + "[]", schema.items);
}

export function checkToolDescriptions(tools: unknown[]) {
  for (const entry of tools) {
    const { name, description, parameters } = (
      entry as {
        function: { name: string; description: string; parameters: Field };
      }
    ).function;
    assert.ok(description.trim(), name + " needs a description");
    checkInstructionLanguage(description, name);
    if (
      name === "skills_search" ||
      name.startsWith("memory_") ||
      name === "chat_read" ||
      name === "chat_search"
    )
      assert.equal(parameters.properties?.outputFormat, undefined);
    else
      assert.ok(
        parameters.properties?.outputFormat,
        name + " needs outputFormat",
      );
    checkFields(name, parameters);
    if (name === "edit_file") {
      const hash = parameters.properties?.expectedHash?.description ?? "";
      assert.match(hash, /sha256/i);
      assert.doesNotMatch(hash, /null/i);
    }
  }
}
