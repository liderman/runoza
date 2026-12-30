import es from "./locales/es.ts";
import pt from "./locales/pt-br.ts";
import zh from "./locales/zh-cn.ts";
import ja from "./locales/ja.ts";
import ar from "./locales/ar.ts";

export const languages = {
  en: "English",
  ru: "Русский",
  es: "Español",
  "pt-br": "Português (Brasil)",
  "zh-cn": "简体中文",
  ja: "日本語",
  ar: "العربية",
};
export type Language = keyof typeof languages;
export function languageFor(value: string): Language {
  const normalized = value.toLowerCase().replaceAll("_", "-");
  if (Object.hasOwn(languages, normalized)) return normalized as Language;
  const base = normalized.split("-")[0];
  if (base === "pt") return "pt-br";
  if (base === "zh") return "zh-cn";
  return Object.hasOwn(languages, base) ? (base as Language) : "en";
}

const catalogs: Record<
  Exclude<Language, "en" | "ru">,
  Record<string, string>
> = { es, "pt-br": pt, "zh-cn": zh, ja, ar };

// Use English source strings as message IDs. Interpolate only after lookup so
// file names, user input and provider data never become translation keys.
export function translate(
  locale: Language,
  source: string,
  ...values: unknown[]
) {
  const key = source.trim();
  const table =
    locale === "en" || locale === "ru" ? undefined : catalogs[locale];
  const text =
    table && Object.hasOwn(table, key)
      ? source.replace(key, () => table[key])
      : source;
  return values.length
    ? text.replace(/\{(\d+)\}/g, (_, n) => String(values[Number(n)]))
    : text;
}

export function translatedLabels<T extends Record<string, string>>(
  locale: Language,
  labels: T,
): T {
  return Object.fromEntries(
    Object.entries(labels).map(([k, value]) => [k, translate(locale, value)]),
  ) as T;
}
export function localize<T extends Record<string, string>>({
  en,
  ru,
}: {
  en: T;
  ru: Record<keyof T, string>;
}) {
  return Object.fromEntries(
    (Object.keys(languages) as Language[]).map((lang) => [
      lang,
      lang === "ru" ? ru : lang === "en" ? en : translatedLabels(lang, en),
    ]),
  ) as Record<Language, Record<keyof T, string>>;
}
export function localizedPair(
  locale: Language,
  pair: readonly string[],
): string;
export function localizedPair(
  locale: Language,
  pair: readonly string[] | undefined,
): string | undefined;
export function localizedPair(
  locale: Language,
  pair: readonly string[] | undefined,
) {
  return pair && (locale === "ru" ? pair[0] : translate(locale, pair[1]));
}
