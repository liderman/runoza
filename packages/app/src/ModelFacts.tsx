import { messagePair } from "@runoza/ui/language";
import type { Language } from "@runoza/ui/language";
import { translate, localizedPair } from "@runoza/ui/language";
import { Flex, Label, Text } from "@gravity-ui/uikit";
import type { ModelMetadata } from "@runoza/contracts";

type Locale = Language;
type Reference = ModelMetadata["reference"];
const bundledLogos = new Set([
  "alibaba",
  "amazon-bedrock",
  "anthropic",
  "azure-openai",
  "azure",
  "cerebras",
  "cohere",
  "deepseek",
  "fireworks-ai",
  "google-vertex",
  "google",
  "groq",
  "huggingface",
  "meta-llama",
  "meta",
  "microsoft",
  "minimax",
  "mistral",
  "moonshotai",
  "nvidia",
  "openai-compatible",
  "openai",
  "openrouter",
  "perplexity",
  "qwen",
  "together",
  "xai",
  "zai",
  "zhipuai",
]);

export function ModelLogo({
  brand,
  fallback,
}: {
  brand?: string;
  fallback?: string;
}) {
  const logo = brand && bundledLogos.has(brand) ? brand : fallback;
  if (!logo || !bundledLogos.has(logo)) return null;
  return (
    <img
      key={logo}
      className="model-brand-logo"
      src={`/model-logos/${logo}.svg`}
      alt=""
      width={20}
      height={20}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

function modalityNames(values: string[], locale: Locale) {
  const names: Record<string, [string, string]> = {
    text: messagePair("text"),
    image: messagePair("images"),
    audio: messagePair("audio"),
    video: messagePair("video"),
    pdf: ["PDF", "PDF"],
  };
  return values
    .map((value) => localizedPair(locale, names[value]) ?? value)
    .join(", ");
}

export function modelSummary(reference: Reference, locale: Locale) {
  const tags = [];
  if (reference?.modalities?.input?.includes("image"))
    tags.push(translate(locale, "Image input"));
  if (reference?.modalities?.output?.includes("image"))
    tags.push(translate(locale, "Image output"));
  if (reference?.tools) tags.push(translate(locale, "Tools"));
  return tags;
}

export function ModelFacts({
  reference,
  description = reference?.description,
  contextLength,
  maxOutputTokens,
  locale,
}: {
  reference?: Reference;
  description?: string;
  contextLength?: number;
  maxOutputTokens?: number;
  locale: Locale;
}) {
  const number = (value: number) => value.toLocaleString(locale);
  const pricing = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 8,
  });
  const rates = [
    [translate(locale, "Input"), reference?.cost?.input],
    [translate(locale, "Output"), reference?.cost?.output],
    [translate(locale, "Cache read"), reference?.cost?.cache_read],
    [translate(locale, "Cache write"), reference?.cost?.cache_write],
  ] as const;
  const hasPrices = rates.some(([, value]) => value !== undefined);
  return (
    <Flex direction="column" gap="spacing-2">
      <Flex wrap="wrap" gap="spacing-2">
        {contextLength ? (
          <Label>
            {translate(locale, "Context")}: {number(contextLength)}
          </Label>
        ) : reference?.contextLength ? (
          <Label>
            {translate(locale, "Reference context")}:{" "}
            {number(reference.contextLength)}
          </Label>
        ) : null}
        {maxOutputTokens ? (
          <Label>
            {translate(locale, "Output limit")}: {number(maxOutputTokens)}
          </Label>
        ) : reference?.maxOutputTokens ? (
          <Label>
            {translate(locale, "Reference output limit")}:{" "}
            {number(reference.maxOutputTokens)}
          </Label>
        ) : null}
        {typeof reference?.tools === "boolean" && (
          <Label>
            {reference.tools
              ? translate(locale, "Tools")
              : translate(locale, "No tools")}
          </Label>
        )}
      </Flex>
      {description && <Text wordBreak="break-word">{description}</Text>}
      {reference?.modalities?.input?.length ? (
        <Text>
          {translate(locale, "Input types")}:{" "}
          {modalityNames(reference.modalities.input, locale)}
        </Text>
      ) : null}
      {reference?.modalities?.output?.length ? (
        <Text>
          {translate(locale, "Output types")}:{" "}
          {modalityNames(reference.modalities.output, locale)}
        </Text>
      ) : null}
      {hasPrices ? (
        <>
          <Text variant="body-2">
            {translate(locale, "Reference rates per 1M tokens")}
          </Text>
          {rates.map(([label, value]) =>
            value === undefined ? null : (
              <Text key={label}>
                {label}: {pricing.format(value)}
              </Text>
            ),
          )}
        </>
      ) : reference?.match !== "model" ? (
        <Text color="secondary">
          {translate(locale, "No reference pricing found")}
        </Text>
      ) : null}
      {reference && (
        <Text variant="caption-2" color="secondary">
          models.dev ·{" "}
          {new Date(reference.capturedAt).toLocaleDateString(locale)}
          {reference.match === "model"
            ? translate(locale, " · Model specifications from the catalog")
            : hasPrices
              ? translate(locale, " · Base rates, not actual charges")
              : ""}
        </Text>
      )}
    </Flex>
  );
}
