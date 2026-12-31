import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { modelHelp } from "./model-help-locales.ts";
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
    profile.generate ? translate(locale, "Image generation") : "",
    profile.edit ? translate(locale, "Image editing") : "",
    profile.useMasks ? translate(locale, "Masks") : "",
  ].filter(Boolean);
}
export function imageFacts(p: ImageProfile, locale: Language) {
  return [
    protocols[p.api],
    p.edit
      ? translate(locale, "Input images") +
        " " +
        (p.minInputs === p.maxInputs
          ? p.maxInputs
          : p.minInputs + "–" + p.maxInputs)
      : "",
    p.edit
      ? p.useMasks
        ? p.mask
          ? translate(locale, "Mask sent to editor")
          : translate(locale, "Local mask")
        : translate(locale, "Masks off")
      : "",
    p.size ? (p.sizes?.join(", ") ?? translate(locale, "Pixel size")) : "",
    p.resolutions?.join(", "),
    p.aspectRatios?.length
      ? translate(locale, "Aspect ratios") + " " + p.aspectRatios.join(", ")
      : "",
    p.backgrounds?.includes("transparent")
      ? translate(locale, "Transparency")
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
  const kind = model.kind ?? "compatible";
  const auto = imageProfile(kind, model.metadata.images);
  const p = imageProfile(kind, model.metadata.images, value);
  const options = translate(locale, "Auto");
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
    const yes = translate(locale, "Yes"),
      no = translate(locale, "No");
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
            : translate(locale, "Unknown")),
      },
      { value: "true", content: yes },
      { value: "false", content: no },
    ]);
  }
  const features = imageSummary(p, locale);
  return (
    <Disclosure
      summary={[translate(locale, "Images"), ...features].join(" · ")}
    >
      <Flex direction="column" gap="spacing-3">
        <Text color="secondary">
          {translate(
            locale,
            "Auto uses catalog data. Set capabilities manually for custom endpoints. Enable the model, then select it under Assistant behavior.",
          )}
        </Text>
        {choice("api", translate(locale, "Image protocol"), [
          { value: "auto", content: options + " · " + protocols[auto.api] },
          ...imageApis.map((api) => ({ value: api, content: protocols[api] })),
        ])}
        {flag("generate", translate(locale, "Text to image"))}
        {flag("edit", translate(locale, "Instruction editing"))}
        {(p.edit || p.generate) && (
          <>
            {p.edit &&
              choice("maxInputs", translate(locale, "Maximum input images"), [
                { value: "auto", content: options + " · " + auto.maxInputs },
                ...Array.from({ length: 16 }, (_, i) => ({
                  value: String(i + 1),
                  content: String(i + 1),
                })).filter((item) => Number(item.value) >= p.minInputs),
              ])}
            {p.edit &&
              p.api === "openai" &&
              flag("mask", translate(locale, "API accepts a PNG mask"))}
            {p.edit && (
              <Flex direction="column" gap="spacing-1">
                <Flex alignItems="center" gap="spacing-2">
                  <Switch
                    checked={p.useMasks}
                    onUpdate={(checked) => update("useMasks", String(checked))}
                  >
                    {translate(locale, "Use masks")}
                  </Switch>
                  <FieldHelp
                    label={translate(locale, "Use masks")}
                    help={modelHelp("useMasks", locale)}
                  />
                </Flex>
                <Text color="secondary">
                  {translate(
                    locale,
                    "Start with masks off for models that edit by instruction. Turn them on if the model changes the background or you want to limit edits to a specific area.",
                  )}
                </Text>
                {p.useMasks && (
                  <Text color="secondary">
                    {p.mask
                      ? translate(
                          locale,
                          "The editor receives the mask. Runóza also preserves the original pixels outside the selection.",
                        )
                      : translate(
                          locale,
                          "The editor will not receive the mask. Runóza applies it locally after editing. Objects that move outside the selection may be clipped.",
                        )}
                  </Text>
                )}
              </Flex>
            )}
            {p.api !== "chat" &&
              flag("size", translate(locale, "Pixel dimensions"))}
            <Text color="secondary">{imageFacts(p, locale)}</Text>
          </>
        )}
        {flag("chat", translate(locale, "Show as a chat model"))}
        {!!Object.keys(value).length && (
          <Flex>
            <Button view="flat" onClick={() => onChange()}>
              {translate(locale, "Reset image settings")}
            </Button>
          </Flex>
        )}
      </Flex>
    </Disclosure>
  );
}
