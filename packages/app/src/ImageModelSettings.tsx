import { Button, Disclosure, Flex, Select, Text } from "@gravity-ui/uikit";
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
export function imageSummary(profile: ImageProfile, ru: boolean) {
  return [
    profile.generate ? (ru ? "Создание изображений" : "Image generation") : "",
    profile.edit ? (ru ? "Редактирование" : "Image editing") : "",
    profile.mask ? (ru ? "Маска" : "Mask") : "",
  ].filter(Boolean);
}
export function imageFacts(p: ImageProfile, ru: boolean) {
  return [
    protocols[p.api],
    p.edit
      ? (ru ? "Исходников" : "Input images") +
        " " +
        (p.minInputs === p.maxInputs
          ? p.maxInputs
          : p.minInputs + "–" + p.maxInputs)
      : "",
    p.edit
      ? p.mask
        ? ru
          ? "С маской"
          : "Mask supported"
        : ru
          ? "Без маски"
          : "No mask"
      : "",
    p.size
      ? (p.sizes?.join(", ") ?? (ru ? "Размер в пикселях" : "Pixel size"))
      : "",
    p.resolutions?.join(", "),
    p.aspectRatios?.length
      ? (ru ? "Пропорции" : "Aspect ratios") + " " + p.aspectRatios.join(", ")
      : "",
    p.backgrounds?.includes("transparent")
      ? ru
        ? "Прозрачный фон"
        : "Transparency"
      : "",
    p.qualities?.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function ImageModelSettings({
  model,
  ru,
  value = {},
  onChange,
}: {
  model: CatalogModel;
  ru: boolean;
  value?: ImageOverride;
  onChange: (v?: ImageOverride) => void;
}) {
  const s = (a: string, b: string) => (ru ? a : b);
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
        <Text>{label}</Text>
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
  const features = imageSummary(p, ru);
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
              flag("mask", s("PNG-маска", "PNG mask"))}
            {p.api !== "chat" &&
              flag("size", s("Размер в пикселях", "Pixel dimensions"))}
            <Text color="secondary">{imageFacts(p, ru)}</Text>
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
