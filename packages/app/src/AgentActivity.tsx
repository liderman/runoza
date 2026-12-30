import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Disclosure, Flex, Label, Text } from "@gravity-ui/uikit";
import type { CodeAction } from "@runoza/contracts";
export function isAgent(tool: string) {
  return tool === "run_subagent" || tool === "run_skill";
}
export function agentInfo(action: CodeAction) {
  if (!isAgent(action.tool)) return;
  try {
    const { name, parent, task } = JSON.parse(action.input);
    if ([name, parent, task].every((x) => typeof x === "string"))
      return { name, parent, task };
  } catch {}
}
export function AgentRoster({
  actions,
  label,
}: {
  actions: CodeAction[];
  label: (status: string) => string;
}) {
  const agents = actions.flatMap((action) => {
    const info = agentInfo(action);
    return info
      ? [
          {
            id: action.id,
            status: action.status,
            name:
              (info.parent === "main" ? "" : info.parent + " → ") + info.name,
          },
        ]
      : [];
  });
  if (!agents.length) return null;
  return (
    <div role="status">
      <Flex wrap="wrap" gap="spacing-2" paddingBlockEnd="spacing-2">
        {agents.map((a) => (
          <Label
            key={a.id}
            theme={
              a.status === "completed"
                ? "success"
                : a.status === "running"
                  ? "info"
                  : a.status === "failed"
                    ? "danger"
                    : "normal"
            }
          >
            {a.name} · {label(a.status)}
          </Label>
        ))}
      </Flex>
    </div>
  );
}
export function AgentActivity({
  action,
  locale,
}: {
  action: CodeAction;
  locale: Language;
}) {
  const ru = locale === "ru";
  let details: { calls?: number; reasoning?: string; answer?: string } = {};
  try {
    details = JSON.parse(action.output || "{}") ?? {};
  } catch {}
  const info = agentInfo(action);
  return (
    <Flex direction="column" gap="spacing-2">
      {info && <Text variant="body-1">{info.task}</Text>}
      {typeof details.calls === "number" && (
        <Text variant="caption-2" color="secondary">
          {ru ? "Запросы к модели" : translate(locale, "Model calls")} ·{" "}
          {details.calls}
        </Text>
      )}
      {typeof details.reasoning === "string" && details.reasoning.trim() && (
        <Disclosure
          summary={ru ? "Рассуждения" : translate(locale, "Reasoning")}
        >
          <pre className="code-output" tabIndex={0}>
            {details.reasoning}
          </pre>
        </Disclosure>
      )}
      {typeof details.answer === "string" && details.answer && (
        <pre className="code-output" tabIndex={0}>
          {details.answer}
        </pre>
      )}
    </Flex>
  );
}
