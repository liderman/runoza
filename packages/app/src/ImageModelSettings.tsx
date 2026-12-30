import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { modelHelp } from "./model-help.ts";
import { FieldHelp, FieldLabel } from "@runoza/ui";
import {
  Button,
  Disclosure,
  Flex,
  Select,
  Switch,
  Text,
} from "@gravity-ui/uikit";
import {
  imageProfile,
  imageApis,
  type CatalogModel,
  type ImageOverride,
  type ImageProfile,
} from "@runoza/contracts";

const protocols = {
  openai: "OpenAI Images · LiteLLM",
  openrouter: "OpenRouter Images",
  chat: "Chat Completions · modalities",
};
export function imageSummary(profile: ImageProfile, locale: Language) {
  return [
    profile.generate
      ? locale === "ru"
        ? "Создание изображений"
        : translate(locale, "Image generation")
      : "",
    profile.edit
      ? locale === "ru"
        ? "Редактирование"
        : translate(locale, "Image editing")
      : "",
    profile.useMasks
      ? locale === "ru"
        ? "Маски"
        : translate(locale, "Masks")
      : "",
  ].filter(Boolean);
}
export function imageFacts(p: ImageProfile, locale: Language) {
  return [
    protocols[p.api],
    p.edit
      ? (locale === "ru" ? "Исходников" : translate(locale, "Input images")) +
        " " +
        (p.minInputs === p.maxInputs
          ? p.maxInputs
          : p.minInputs + "–" + p.maxInputs)
      : "",
    p.edit
      ? p.useMasks
        ? p.mask
          ? locale === "ru"
            ? "Маска передаётся редактору"
            : translate(locale, "Mask sent to editor")
          : locale === "ru"
            ? "Локальная маска"
            : translate(locale, "Local mask")
        : locale === "ru"
          ? "Маски выключены"
          : translate(locale, "Masks off")
      : "",
    p.size
      ? (p.sizes?.join(", ") ??
        (locale === "ru"
          ? "Размер в пикселях"
          : translate(locale, "Pixel size")))
      : "",
    p.resolutions?.join(", "),
    p.aspectRatios?.length
      ? (locale === "ru" ? "Пропорции" : translate(locale, "Aspect ratios")) +
        " " +
        p.aspectRatios.join(", ")
      : "",
    p.backgrounds?.includes("transparent")
      ? locale === "ru"
        ? "Прозрачный фон"
        : translate(locale, "Transparency")
      : "",
    p.qualities?.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function ImageModelSettings({
  model,
  locale,
  value = {},
  onChange,
}: {
  model: CatalogModel;
  locale: Language;
  value?: ImageOverride;
  onChange: (v?: ImageOverride) => void;
}) {
  const s = (a: string, b: string) =>
    locale === "ru" ? a : translate(locale, b);
  const kind = model.kind ?? "compatible";
  const auto = imageProfile(kind, model.metadata.images);
  const p = imageProfile(kind, model.metadata.images, value);
  const options = s("Авто", "Auto");
  function update(k: keyof ImageOverride, v: string) {
    const next = { ...value };
    if (v === "auto") delete next[k];
    else if (k === "api") next.api = v as ImageOverride["api"];
    else if (k === "maxInputs") next.maxInputs = Number(v);
    else next[k] = v === "true";
    const effective = imageProfile(kind, model.metadata.images, next);
    if (!effective.edit || effective.api !== "openai") delete next.mask;
    if (!effective.edit) delete next.useMasks;
    if (effective.api === "chat") delete next.size;
    onChange(Object.keys(next).length ? next : undefined);
  }
  function choice(
    k: keyof ImageOverride,
    label: string,
    items: { value: string; content: string }[],
  ) {
    return (
      <Flex direction="column" gap="spacing-1">
        <FieldLabel label={label} help={modelHelp(k, locale)} />
        <Select
          width="max"
          aria-label={label}
          options={items}
          value={[String(value[k] ?? "auto")]}
          onUpdate={([v]) => update(k, v)}
        />
      </Flex>
    );
  }
  function flag(
    k: "generate" | "edit" | "mask" | "size" | "chat",
    label: string,
  ) {
    const yes = s("Да", "Yes"),
      no = s("Нет", "No");
    const known = model.metadata.images?.[k] !== undefined || k === "chat";
    return choice(k, label, [
      {
        value: "auto",
        content:
          options +
          " · " +
          (known
            ? imageProfile(kind, model.metadata.images, {
                ...value,
                [k]: undefined,
              })[k]
              ? yes
              : no
            : s("Нет данных", "Unknown")),
      },
      { value: "true", content: yes },
      { value: "false", content: no },
    ]);
  }
  const features = imageSummary(p, locale);
  return (
    <Disclosure summary={[s("Изображения", "Images"), ...features].join(" · ")}>
      <Flex direction="column" gap="spacing-3">
        <Text color="secondary">
          {s(
            "Авто использует данные каталога. Для своего API укажите поддерживаемые операции вручную. После включения модели выберите её в разделе «Поведение ассистента».",
            "Auto uses catalog data. Set capabilities manually for custom endpoints. Enable the model, then select it under Assistant behavior.",
          )}
        </Text>
        {choice("api", s("Протокол изображений", "Image protocol"), [
          { value: "auto", content: options + " · " + protocols[auto.api] },
          ...imageApis.map((api) => ({ value: api, content: protocols[api] })),
        ])}
        {flag("generate", s("Создание по описанию", "Text to image"))}
        {flag("edit", s("Редактирование по инструкции", "Instruction editing"))}
        {(p.edit || p.generate) && (
          <>
            {p.edit &&
              choice(
                "maxInputs",
                s("Максимум исходников", "Maximum input images"),
                [
                  { value: "auto", content: options + " · " + auto.maxInputs },
                  ...Array.from({ length: 16 }, (_, i) => ({
                    value: String(i + 1),
                    content: String(i + 1),
                  })).filter((item) => Number(item.value) >= p.minInputs),
                ],
              )}
            {p.edit &&
              p.api === "openai" &&
              flag(
                "mask",
                s("API принимает PNG-маску", "API accepts a PNG mask"),
              )}
            {p.edit && (
              <Flex direction="column" gap="spacing-1">
                <Flex alignItems="center" gap="spacing-2">
                  <Switch
                    checked={p.useMasks}
                    onUpdate={(checked) => update("useMasks", String(checked))}
                  >
                    {s("Использовать маски", "Use masks")}
                  </Switch>
                  <FieldHelp
                    label={s("Использовать маски", "Use masks")}
                    help={modelHelp("useMasks", locale)}
                  />
                </Flex>
                <Text color="secondary">
                  {s(
                    "Для моделей с нативным редактированием начните без масок. Включите их, если модель не умеет менять только нужную часть изображения по описанию или вы хотите точно ограничить область правки.",
                    "Start with masks off for models that edit by instruction. Turn them on if the model changes the background or you want to limit edits to a specific area.",
                  )}
                </Text>
                {p.useMasks && (
                  <Text color="secondary">
                    {p.mask
                      ? s(
                          "Редактор получит маску. Runóza дополнительно сохранит исходные пиксели вне выделения.",
                          "The editor receives the mask. Runóza also preserves the original pixels outside the selection.",
                        )
                      : s(
                          "Маска не отправляется редактору. Runóza наложит её локально после правки. Если объект сдвинется, он может обрезаться.",
                          "The editor will not receive the mask. Runóza applies it locally after editing. Objects that move outside the selection may be clipped.",
                        )}
                  </Text>
                )}
              </Flex>
            )}
            {p.api !== "chat" &&
              flag("size", s("Размер в пикселях", "Pixel dimensions"))}
            <Text color="secondary">{imageFacts(p, locale)}</Text>
          </>
        )}
        {flag("chat", s("Показывать как модель чата", "Show as a chat model"))}
        {!!Object.keys(value).length && (
          <Flex>
            <Button view="flat" onClick={() => onChange()}>
              {s("Сбросить параметры изображений", "Reset image settings")}
            </Button>
          </Flex>
        )}
      </Flex>
    </Disclosure>
  );
}
