import test from "node:test";
import assert from "node:assert/strict";
import { languages, languageFor, translate } from "@runoza/ui/language";
import russian from "../../packages/ui/src/locales/ru.ts";
import { supportedLanguages } from "@runoza/contracts";
import { dictionaries, translator } from "../../packages/app/src/locales.ts";
import { chatDictionaries } from "../../packages/app/src/chat-locales.ts";
import { resourceLocales } from "../../packages/app/src/resource-locales.ts";
import { uxLocales } from "../../packages/app/src/ux-locales.ts";

test("Russian labels preserve placeholders and exact whitespace", () => {
  const placeholders = (text: string) => text.match(/\{\d+\}/g)?.sort() ?? [];
  for (const [source, label] of Object.entries(russian)) {
    assert.ok(label.trim(), source);
    assert.deepEqual(placeholders(label), placeholders(source), source);
    assert.equal(translate("ru", source), label, source);
  }
  assert.equal(translate("ru", "constructor"), "constructor");
});

test("language preferences agree with profile validation and resolve browser regions", () => {
  assert.deepEqual(Object.keys(languages), [...supportedLanguages]);
  for (const [tag, lang] of Object.entries({
    "es-MX": "es",
    pt_BR: "pt-br",
    "zh-Hans": "zh-cn",
    "ja-JP": "ja",
    "ar-SA": "ar",
    "ru-RU": "ru",
    fr: "en",
    constructor: "en",
  }))
    assert.equal(languageFor(tag), lang);
  for (const locale of supportedLanguages) {
    const t = translator(locale);
    assert.equal(t("signIn"), dictionaries[locale].signIn);
    if (locale !== "en") assert.notEqual(t("signIn"), dictionaries.en.signIn);
    for (const catalog of [
      dictionaries,
      chatDictionaries,
      uxLocales,
      resourceLocales,
    ]) {
      assert.deepEqual(
        Object.keys(catalog[locale]).sort(),
        Object.keys(catalog.en).sort(),
      );
      for (const value of Object.values(catalog[locale]))
        assert.ok(typeof value === "string" && value.trim());
    }
    assert.ok(
      translate(locale, "Help for {0}", "$& {0} <recording>").includes(
        "$& {0} <recording>",
      ),
    );
  }
});
