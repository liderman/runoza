import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Flex, Text } from "@gravity-ui/uikit";
import type { ChatRun } from "@runoza/contracts";

/** Read only the saved run, never today's catalog or bindings. */
export function RunExtensions({
  run,
  locale,
}: {
  run: ChatRun;
  locale: Language;
}) {
  const ru = locale === "ru";
  const skills =
    run.extensions?.skills ??
    run.skill_versions?.map((s) => ({ ...s, preloaded: true })) ??
    [];
  const mcp =
    run.extensions?.mcp ??
    run.mcp_connections?.map((id) => ({
      id,
      name: id,
      preloadedToolCount: 0,
    })) ??
    [];
  if (!skills.length && !mcp.length) return null;
  return (
    <Flex direction="column" gap="spacing-2">
      <Text variant="subheader-1">
        {ru
          ? "Расширения на старте запуска"
          : translate(locale, "Extensions at run start")}
      </Text>
      <Text variant="caption-2" color="secondary">
        {ru
          ? "Сохранённый набор доступных расширений. Фактические вызовы показаны в действиях; текущие разрешения проверяются при выполнении."
          : translate(
              locale,
              "Saved set of available extensions. Actual calls appear in actions; current permissions are checked at execution.",
            )}
      </Text>
      {skills.map((skill) => (
        <Text key={skill.id}>
          {skill.name} · v{skill.version} ·{" "}
          {skill.preloaded
            ? ru
              ? "Инструкции загружены заранее"
              : translate(locale, "Instructions preloaded")
            : "pinned" in skill && skill.pinned
              ? ru
                ? "Закреплено описание"
                : translate(locale, "Description pinned")
              : ru
                ? "По запросу"
                : translate(locale, "On demand")}
        </Text>
      ))}
      {mcp.map((connection) => (
        <Text key={connection.id}>
          MCP · {connection.name} ·{" "}
          {run.extensions
            ? connection.preloadedToolCount
              ? `${ru ? "Схем загружено заранее" : translate(locale, "Preloaded schemas")}: ${connection.preloadedToolCount}`
              : ru
                ? "Схемы по запросу"
                : translate(locale, "Schemas on demand")
            : ru
              ? "Старый запуск: сохранён только ID"
              : translate(locale, "Legacy run: only ID recorded")}
        </Text>
      ))}
    </Flex>
  );
}
