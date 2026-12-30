import es from "./i18n/es.ts";
import pt from "./i18n/pt-br.ts";
import zh from "./i18n/zh-cn.ts";
import ja from "./i18n/ja.ts";
import ar from "./i18n/ar.ts";
import en from "./i18n/en.ts";
import ru from "./i18n/ru.ts";
export const repo = "https://github.com/liderman/runoza";
export const locales = {
  en,
  ru,
  es,
  "pt-br": pt,
  "zh-cn": zh,
  ja,
  ar,
} satisfies Record<string, typeof en>;
export type Lang = keyof typeof locales;
export const languages = Object.keys(locales) as Lang[];
export const translatedPaths = () =>
  languages
    .filter((lang) => lang !== "en")
    .map((lang) => ({ params: { lang } }));
