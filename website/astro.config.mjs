import { defineConfig } from "astro/config";
import "./guides.mjs";
import { copyFileSync } from "node:fs";
import starlight from "@astrojs/starlight";
import { locales, repo } from "./src/locales.ts";
const groups = {
  start: ["", "install", "desktop", "pilot"],
  use: [
    "chat",
    "memory",
    "widgets",
    "dictation",
    "projects",
    "artifacts",
    "images",
  ],
  agent: [
    "agents",
    "permissions",
    "workspace",
    "browser",
    "skills",
    "extensions",
    "schedules",
  ],
  models: ["models", "providers", "capabilities", "assistant", "review"],
  admin: ["team", "server", "upgrades"],
};
export default defineConfig({
  site: "https://runoza.app",
  trailingSlash: "always",
  integrations: [
    {
      name: "site-assets",
      hooks: {
        "astro:build:done": ({ dir }) => {
          for (const name of ["favicon.ico", "apple-touch-icon.png"]) {
            copyFileSync(
              new URL("../apps/web/public/" + name, import.meta.url),
              new URL(name, dir),
            );
          }
          for (const dependency of [
            "@fontsource-variable/inter",
            "@fontsource-variable/manrope",
            "@lucide/astro",
          ]) {
            const license = new URL(
              "./node_modules/" + dependency + "/LICENSE",
              import.meta.url,
            );
            copyFileSync(
              license,
              new URL(dependency.replace("/", "-") + "-LICENSE.txt", dir),
            );
          }
        },
      },
    },
    starlight({
      title: "Runóza",
      logo: { src: "../packages/ui/src/assets/runoza-mark.png" },
      favicon: "/mark.png",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: repo,
        },
      ],
      locales: Object.fromEntries(
        Object.entries(locales).map(([code, l]) => [
          code === "en" ? "root" : code,
          {
            lang:
              code === "pt-br" ? "pt-BR" : code === "zh-cn" ? "zh-CN" : code,
            label: l.name,
            dir: code === "ar" ? "rtl" : "ltr",
          },
        ]),
      ),
      sidebar: Object.entries(groups).map(([key, pages]) => ({
        label: locales.en.sidebar[key],
        translations: Object.fromEntries(
          Object.entries(locales).map(([lang, copy]) => [
            lang,
            copy.sidebar[key],
          ]),
        ),
        items: pages.map((slug) => (slug ? "docs/" + slug : "docs")),
      })),
      customCss: ["./src/docs.css"],
    }),
  ],
});
