import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { FieldLabel } from "@runoza/ui";
import { useState } from "react";
import { Button, Card, Flex, Select, Text, TextInput } from "@gravity-ui/uikit";
import {
  validToolAnswer,
  type ToolQuestion,
  type ToolInputResponse,
} from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";

function fieldLimits(
  field: ToolQuestion["schema"]["properties"][string],
  locale: Language,
) {
  if (field.type === "boolean" || field.enum) return "";
  if (field.format === "date") return translate(locale, "Choose a date.");
  if (field.type === "string") {
    const max = Math.min(4000, field.maxLength ?? 4000);
    const min = field.minLength ?? 0;
    if (!min) return translate(locale, "Up to {0} characters.", max);
    return translate(
      locale,
      "Text length from {0} to {1} characters.",
      min,
      max,
    );
  }
  const integer = field.type === "integer";
  return [
    integer ? translate(locale, "Whole number") : translate(locale, "Number"),
    field.minimum !== undefined &&
      translate(locale, "at least {0}", field.minimum),
    field.maximum !== undefined &&
      translate(locale, "at most {0}", field.maximum),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ToolQuestionForm({
  api,
  runId,
  question: q,
  locale,
  refresh,
}: {
  api: IdentityClient;
  runId: string;
  question: ToolQuestion;
  locale: Language;
  refresh: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(q.schema.properties)
        .filter(([, v]) => v.default !== undefined)
        .map(([k, v]) => [k, String(v.default)]),
    ),
  );
  const [sending, setSending] = useState(false),
    [error, setError] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  async function submit(action: ToolInputResponse["action"]) {
    if (sending) return;
    const body: ToolInputResponse = { action };
    if (action === "accept") {
      body.content = Object.fromEntries(
        Object.entries(values)
          .filter(([, v]) => v !== "")
          .map(([k, v]) => {
            const type = q.schema.properties[k]!.type;
            return [
              k,
              type === "boolean"
                ? v === "true"
                : type === "number" || type === "integer"
                  ? Number(v)
                  : v,
            ];
          }),
      );
      if (!validToolAnswer(q.schema, body)) {
        setInvalid(
          Object.keys(q.schema.properties).filter(
            (key) =>
              !validToolAnswer(
                {
                  ...q.schema,
                  properties: { [key]: q.schema.properties[key]! },
                  required: q.schema.required?.includes(key) ? [key] : [],
                },
                {
                  action: "accept",
                  content: Object.hasOwn(body.content!, key)
                    ? { [key]: body.content![key]! }
                    : {},
                },
              ),
          ),
        );
        setError(translate(locale, "Check the field values"));
        return;
      }
    }
    setSending(true);
    try {
      await api.request("/runs/" + runId + "/questions/" + q.id, "POST", body);
      refresh();
    } catch {
      setError(translate(locale, "Could not submit. Check the tool status."));
      setSending(false);
      refresh();
    }
  }
  return (
    <Card view="outlined">
      <Flex direction="column" gap="spacing-2" padding="spacing-3">
        <Text color="secondary">
          {q.server} · {q.tool}
        </Text>
        <Text variant="subheader-1">{q.message}</Text>
        <Text color="secondary">
          {translate(
            locale,
            "This MCP server receives your answer. Keep passwords and keys out of this form.",
          )}
        </Text>
        {Object.entries(q.schema.properties).map(([key, f]) => {
          const limits = fieldLimits(f, locale);
          const required = q.schema.required?.includes(key);
          const label = (f.title || key) + (required ? " *" : "");
          const options =
            f.enum?.map((value) => ({ value, content: value })) ??
            (f.type === "boolean"
              ? [
                  {
                    value: "true",
                    content: translate(locale, "Yes"),
                  },
                  {
                    value: "false",
                    content: translate(locale, "No"),
                  },
                ]
              : null);
          const set = (v: string) => {
            setInvalid((prev) => prev.filter((k) => k !== key));
            setError("");
            setValues((prev) => ({ ...prev, [key]: v }));
          };
          return (
            <Flex key={key} direction="column" gap="spacing-1">
              <FieldLabel
                label={label}
                help={
                  required
                    ? translate(
                        locale,
                        "This field is required to answer the tool. Check the recipient. Choose Decline if you do not want to share the information.",
                      )
                    : translate(
                        locale,
                        "Empty fields are omitted from the tool response. Check any prefilled value. Keep passwords and access keys out of this form.",
                      )
                }
              />
              {limits && <Text color="secondary">{limits}</Text>}
              {options ? (
                <Select
                  aria-label={label}
                  hasClear={!required}
                  disabled={sending}
                  value={values[key] ? [values[key]!] : []}
                  options={options}
                  onUpdate={(v) => set(v[0] ?? "")}
                />
              ) : f.format === "date" ? (
                <input
                  aria-label={label}
                  type="date"
                  disabled={sending}
                  value={values[key] ?? ""}
                  onChange={(e) => set(e.currentTarget.value)}
                />
              ) : (
                <TextInput
                  controlProps={{ "aria-label": label }}
                  disabled={sending}
                  type={f.type === "string" ? "text" : "number"}
                  value={values[key] ?? ""}
                  onUpdate={set}
                />
              )}
              {invalid.includes(key) && (
                <Text color="danger">
                  {translate(locale, "Enter a valid value")}
                </Text>
              )}
              {f.description && <Text color="secondary">{f.description}</Text>}
            </Flex>
          );
        })}
        {error && (
          <Text role="alert" color="danger">
            {error}
          </Text>
        )}
        <Text color="secondary">
          {translate(
            locale,
            "Decline and Cancel tell the tool your choice without sending the fields. To end the entire run, select Stop response in the chat.",
          )}
        </Text>
        <Flex wrap="wrap" gap="spacing-2">
          {(["accept", "decline", "cancel"] as const).map((action, i) => (
            <Button
              key={action}
              view={i === 0 ? "action" : "flat"}
              disabled={sending}
              onClick={() => void submit(action)}
            >
              {
                (locale === "ru"
                  ? [
                      ruCopy.ToolQuestionForm.send,
                      ruCopy.ToolQuestionForm.decline,
                      ruCopy.ToolQuestionForm.cancel,
                    ]
                  : ["Send answer", "Decline", "Cancel"])[i]
              }
            </Button>
          ))}
        </Flex>
      </Flex>
    </Card>
  );
}
