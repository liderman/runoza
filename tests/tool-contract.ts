import assert from "node:assert/strict";
type Field = {
  description?: string;
  properties?: Record<string, Field>;
  items?: Field;
};

function checkFields(path: string, schema: Field) {
  for (const [field, property] of Object.entries(schema.properties ?? {})) {
    const key = path + "." + field;
    assert.ok(property.description?.trim(), key + " needs a field description");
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
