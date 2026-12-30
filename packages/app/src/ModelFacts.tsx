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
    text: ["текст", "text"],
    image: ["изображения", "images"],
    audio: ["аудио", "audio"],
    video: ["видео", "video"],
    pdf: ["PDF", "PDF"],
  };
  return values
    .map((value) => localizedPair(locale, names[value]) ?? value)
    .join(", ");
}

export function modelSummary(reference: Reference, locale: Locale) {
  const tags = [];
  if (reference?.modalities?.input?.includes("image"))
    tags.push(
      locale === "ru" ? "Анализ изображений" : translate(locale, "Image input"),
    );
  if (reference?.modalities?.output?.includes("image"))
    tags.push(
      locale === "ru"
        ? "Генерация изображений"
        : translate(locale, "Image output"),
    );
  if (reference?.tools)
    tags.push(locale === "ru" ? "Инструменты" : translate(locale, "Tools"));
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
  const ru = locale === "ru";
  const number = (value: number) => value.toLocaleString(locale);
  const pricing = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 8,
  });
  const rates = [
    [ru ? "Вход" : translate(locale, "Input"), reference?.cost?.input],
    [ru ? "Выход" : translate(locale, "Output"), reference?.cost?.output],
    [
      ru ? "Чтение кеша" : translate(locale, "Cache read"),
      reference?.cost?.cache_read,
    ],
    [
      ru ? "Запись кеша" : translate(locale, "Cache write"),
      reference?.cost?.cache_write,
    ],
  ] as const;
  const hasPrices = rates.some(([, value]) => value !== undefined);
  return (
    <Flex direction="column" gap="spacing-2">
      <Flex wrap="wrap" gap="spacing-2">
        {contextLength ? (
          <Label>
            {ru ? "Контекст" : translate(locale, "Context")}:{" "}
            {number(contextLength)}
          </Label>
        ) : reference?.contextLength ? (
          <Label>
            {ru
              ? "Справочный контекст"
              : translate(locale, "Reference context")}
            : {number(reference.contextLength)}
          </Label>
        ) : null}
        {maxOutputTokens ? (
          <Label>
            {ru ? "Лимит ответа" : translate(locale, "Output limit")}:{" "}
            {number(maxOutputTokens)}
          </Label>
        ) : reference?.maxOutputTokens ? (
          <Label>
            {ru
              ? "Справочный лимит ответа"
              : translate(locale, "Reference output limit")}
            : {number(reference.maxOutputTokens)}
          </Label>
        ) : null}
        {typeof reference?.tools === "boolean" && (
          <Label>
            {reference.tools
              ? ru
                ? "Инструменты"
                : translate(locale, "Tools")
              : ru
                ? "Без инструментов"
                : translate(locale, "No tools")}
          </Label>
        )}
      </Flex>
      {description && <Text wordBreak="break-word">{description}</Text>}
      {reference?.modalities?.input?.length ? (
        <Text>
          {ru ? "Принимает" : translate(locale, "Input types")}:{" "}
          {modalityNames(reference.modalities.input, locale)}
        </Text>
      ) : null}
      {reference?.modalities?.output?.length ? (
        <Text>
          {ru ? "Возвращает" : translate(locale, "Output types")}:{" "}
          {modalityNames(reference.modalities.output, locale)}
        </Text>
      ) : null}
      {hasPrices ? (
        <>
          <Text variant="body-2">
            {ru
              ? "Справочные цены за 1 млн токенов"
              : translate(locale, "Reference rates per 1M tokens")}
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
          {ru
            ? "Справочные цены не найдены"
            : translate(locale, "No reference pricing found")}
        </Text>
      ) : null}
      {reference && (
        <Text variant="caption-2" color="secondary">
          models.dev ·{" "}
          {new Date(reference.capturedAt).toLocaleDateString(locale)}
          {reference.match === "model"
            ? ru
              ? " · Характеристики модели по справочнику"
              : translate(locale, " · Model specifications from the catalog")
            : hasPrices
              ? ru
                ? " · Базовые ставки, не фактические списания"
                : translate(locale, " · Base rates, not actual charges")
              : ""}
        </Text>
      )}
    </Flex>
  );
}
