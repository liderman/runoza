import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { markdownOptions } from "./markdown.ts";
import type { ComponentProps } from "react";
import { MarkdownRenderer } from "@gravity-ui/aikit";
import { Flex, Text, Label, Link } from "@gravity-ui/uikit";
import type { SkillDocument } from "@runoza/contracts";
type Locale = Language;
export interface SkillVersionView {
  content: string;
  manifest?: Partial<SkillDocument["manifest"]> & {
    digest?: string;
    resourceDigest?: string;
  };
  files?: { path: string; size: number; sha256?: string }[];
}
// Don't let untrusted package markup load remote resources when a card opens.
type MarkdownOptions = NonNullable<
  ComponentProps<typeof MarkdownRenderer>["transformOptions"]
>;
const transform: MarkdownOptions = {
  ...markdownOptions,
  plugins: [
    (md) => {
      md.renderer.rules.image = (tokens, index) =>
        md.utils.escapeHtml(
          String(tokens[index]?.content || tokens[index]?.attrGet("src") || ""),
        );
      const original = md.validateLink;
      md.validateLink = (href) => /^https?:\/\//i.test(href) && original(href);
    },
  ],
};
// Card summaries are part of the clickable target. Keep formatting but avoid nesting links.
const compact: MarkdownOptions = {
  ...transform,
  plugins: [
    ...(transform.plugins ?? []),
    (md) => {
      md.renderer.rules.link_open = md.renderer.rules.link_close = () => "";
      md.renderer.rules.heading_open = md.renderer.rules.heading_close = () =>
        " ";
      md.renderer.rules.paragraph_open = md.renderer.rules.paragraph_close =
        () => " ";
    },
  ],
};
export function SkillSummary({ content }: { content: string }) {
  return /[\n*`_#~\[]/.test(content) ? (
    <MarkdownRenderer
      className="skill-summary"
      content={content}
      transformOptions={compact}
    />
  ) : (
    <Text className="skill-summary">{content}</Text>
  );
}
type ResourceLinks = {
  files?: SkillVersionView["files"];
  url?: (path: string) => string;
};
function linkedDocument({ files, url }: ResourceLinks): MarkdownOptions {
  if (!files?.length) return transform;
  const paths = new Set(files.map((f) => f.path));
  // Resolve only exact package members, never arbitrary local paths or server routes.
  function member(href: string) {
    try {
      const path = decodeURIComponent(href.split("#", 1)[0]!).replace(
        /^\.\//,
        "",
      );
      return paths.has(path) ? path : undefined;
    } catch {
      return undefined;
    }
  }
  return {
    ...transform,
    plugins: [
      ...(transform.plugins ?? []),
      (md) => {
        const original = md.validateLink;
        md.validateLink = (href) => !!member(href) || original(href);
        md.core.ruler.after("inline", "skill-resources", (state) => {
          for (const token of state.tokens) {
            let preview: string | undefined;
            for (const child of token.children ?? []) {
              if (child.type === "link_open") {
                const path = member(String(child.attrGet("href") ?? ""));
                if (!path) continue;
                if (url) child.attrSet("href", url(path));
                else {
                  preview = path;
                  child.type = "text";
                  child.content = "";
                }
              } else if (child.type === "link_close" && preview) {
                child.type = "text";
                child.content = " (" + preview + ")";
                preview = undefined;
              }
            }
          }
        });
      },
    ],
  };
}
export function SkillMarkdown({
  content,
  files,
  url,
}: { content: string } & ResourceLinks) {
  return (
    <div className="skill-markdown">
      <MarkdownRenderer
        content={content}
        openLinksInNewTab
        transformOptions={linkedDocument({ files, url })}
      />
    </div>
  );
}
export function SkillDocumentView({
  data,
  locale,
  url,
}: {
  data: SkillVersionView;
  locale: Locale;
  url?: (path: string) => string;
}) {
  const ru = locale === "ru",
    m = data.manifest ?? {};
  const values = [
    [ru ? "Формат" : translate(locale, "Format"), m.format ?? "Markdown"],
    [ru ? "Автор пакета" : translate(locale, "Package author"), m.author],
    [ru ? "Лицензия" : translate(locale, "License"), m.license],
    [
      ru ? "Совместимость" : translate(locale, "Compatibility"),
      m.compatibility,
    ],
    [ru ? "Аргументы" : translate(locale, "Arguments"), m.argumentHint],
    [
      ru ? "Вызов" : translate(locale, "Invocation"),
      m.manualOnly
        ? ru
          ? "Только вручную"
          : translate(locale, "Manual only")
        : undefined,
    ],
    [
      ru ? "Команда /" : translate(locale, "Slash command"),
      m.userInvocable === false
        ? ru
          ? "Отключена"
          : translate(locale, "Disabled")
        : undefined,
    ],
    [
      ru ? "Без поддержки" : translate(locale, "Unsupported"),
      m.unsupported?.join(", "),
    ],
    ["SHA-256", m.digest ?? m.resourceDigest],
    ...Object.entries(m.metadata ?? {}).filter(
      ([k, v]) => !(k === "author" && v === m.author),
    ),
  ].filter(([, v]) => v);
  return (
    <Flex direction="column" gap="spacing-3" className="skill-document">
      <Text variant="subheader-2">
        {ru ? "Инструменты" : translate(locale, "Tools")}
      </Text>
      <Flex gap="spacing-1" wrap="wrap">
        {m.allowedTools?.length ? (
          m.allowedTools.map((name) => <Label key={name}>{name}</Label>)
        ) : (
          <Text color="secondary">
            {ru ? "Не указаны" : translate(locale, "None declared")}
          </Text>
        )}
      </Flex>
      {values.length > 0 && (
        <>
          <Text variant="subheader-2">
            {ru ? "Метаданные" : translate(locale, "Metadata")}
          </Text>
          <dl className="skill-meta">
            {values.map(([k, v], i) => (
              <div key={i}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {!!data.files?.length && (
        <>
          <Text variant="subheader-2">
            {ru ? "Файлы" : translate(locale, "Files")} · {data.files.length}
          </Text>
          <div className="skill-file-list">
            {data.files.map((f) => (
              <div key={f.path} title={f.sha256}>
                {url ? (
                  <Link href={url(f.path)}>{f.path}</Link>
                ) : (
                  <Text variant="code-1">{f.path}</Text>
                )}{" "}
                <Text color="secondary">
                  {Number(f.size).toLocaleString(locale)}{" "}
                  {ru ? "байт" : translate(locale, "bytes")}
                </Text>
              </div>
            ))}
          </div>
        </>
      )}
      <Text variant="subheader-2">
        {ru ? "Инструкции" : translate(locale, "Instructions")}
      </Text>
      <SkillMarkdown content={data.content} files={data.files} url={url} />
    </Flex>
  );
}
