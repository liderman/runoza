import en from "./i18n/en.ts";
import ru from "./i18n/ru.ts";
export const repo = "https://github.com/liderman/runoza";
export const locales = { en, ru } satisfies Record<string, typeof en>;
export type Lang = keyof typeof locales;
export const languages = Object.keys(locales) as Lang[];
export const translatedPaths = () =>
  languages
    .filter((lang) => lang !== "en")
    .map((lang) => ({ params: { lang } }));
