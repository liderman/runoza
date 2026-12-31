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
        {translate(locale, "Extensions at run start")}
      </Text>
      <Text variant="caption-2" color="secondary">
        {translate(
          locale,
          "Saved set of available extensions. Actual calls appear in actions; current permissions are checked at execution.",
        )}
      </Text>
      {skills.map((skill) => (
        <Text key={skill.id}>
          {skill.name} · v{skill.version} ·{" "}
          {skill.preloaded
            ? translate(locale, "Instructions preloaded")
            : "pinned" in skill && skill.pinned
              ? translate(locale, "Description pinned")
              : translate(locale, "On demand")}
        </Text>
      ))}
      {mcp.map((connection) => (
        <Text key={connection.id}>
          MCP · {connection.name} ·{" "}
          {run.extensions
            ? connection.preloadedToolCount
              ? `${translate(locale, "Preloaded schemas")}: ${connection.preloadedToolCount}`
              : translate(locale, "Schemas on demand")
            : translate(locale, "Legacy run: only ID recorded")}
        </Text>
      ))}
    </Flex>
  );
}
