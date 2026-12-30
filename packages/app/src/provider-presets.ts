import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
export interface Preset {
  id: string;
  name: string;
  baseUrl: string;
  kind: "openrouter" | "compatible";
  docs?: string;
  manual?: boolean;
  parameter?: "account" | "project" | "region" | "resource";
}

export const addressFields = {
  account: {
    ru: "ID аккаунта Cloudflare",
    en: "Cloudflare account ID",
    placeholder: "0123456789abcdef0123456789abcdef",
    valid: /^[a-f0-9]{32}$/i,
  },
  project: {
    ru: "ID проекта Google Cloud",
    en: "Google Cloud project ID",
    placeholder: "my-project-123",
    valid: /^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[0-9]{6,20})$/,
  },
  region: {
    ru: "Регион AWS",
    en: "AWS region",
    placeholder: "us-east-1",
    valid: /^[a-z]{2}(?:-[a-z]+)+-\d+$/,
  },
  resource: {
    ru: "Имя ресурса Azure",
    en: "Azure resource name",
    placeholder: "my-resource",
    valid: /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/i,
  },
};
export function presetAddress(preset: Preset, value: string) {
  const key = preset.parameter;
  if (!key) return preset.baseUrl;
  const part = value.trim();
  return addressFields[key].valid.test(part)
    ? preset.baseUrl.replace("{" + key + "}", part)
    : "";
}
export function presetHint(id: string, locale: Language) {
  switch (id) {
    case "google-vertex":
      return locale === "ru"
        ? "Нужен токен доступа OAuth Google Cloud. После истечения срока замените его. Начните ID модели с «google/»."
        : translate(
            locale,
            "Use a Google Cloud OAuth access token. Replace it when it expires. Use the google/ prefix for your model ID.",
          );
    case "azure":
      return locale === "ru"
        ? "Укажите ключ ресурса Azure и используйте имя развёртывания как ID модели."
        : translate(
            locale,
            "Use the Azure resource key and the deployment name as the model ID.",
          );
    case "cloudflare-workers-ai":
      return locale === "ru"
        ? "Нужен API-токен с доступом к Workers AI этого аккаунта. Сохраните префикс @cf/ в ID модели, если он указан."
        : translate(
            locale,
            "Use an API token with Workers AI access for this account. Keep the @cf/ prefix when present.",
          );
    case "amazon-bedrock":
      return locale === "ru"
        ? "Используйте API-ключ Bedrock для этого региона и ID модели с поддержкой Chat Completions в Bedrock Runtime."
        : translate(
            locale,
            "Use a regional Bedrock API key and a model ID supporting Chat Completions on Bedrock Runtime.",
          );
    case "anthropic":
      return locale === "ru"
        ? "Для Claude используется режим совместимости OpenAI. Возможности нативного Messages API могут отличаться."
        : translate(
            locale,
            "Claude uses OpenAI compatibility mode. Native Messages API features may differ.",
          );
    case "wandb":
      return locale === "ru"
        ? "Нужен ключ W&B с доступом к Serverless Inference."
        : translate(locale, "Use a W&B key with Serverless Inference access.");
    case "google":
      return locale === "ru"
        ? "Используйте API-ключ Google AI Studio. Указывайте ID модели без префикса models/."
        : translate(
            locale,
            "Use a Google AI Studio API key. Omit the models/ prefix from model IDs.",
          );
    case "alibaba":
    case "tencent-intl":
      return locale === "ru"
        ? "Для этого адреса нужен ключ международного региона."
        : translate(locale, "Use a key for the international endpoint.");
    case "mistral":
      return locale === "ru"
        ? "Используется предварительная версия интерфейса совместимости OpenAI."
        : translate(locale, "Uses the preview OpenAI compatibility endpoint.");
    case "xai":
      return locale === "ru"
        ? "Выберите модель, которая ещё поддерживает устаревающий API Chat Completions."
        : translate(
            locale,
            "Select a model that still supports the legacy Chat Completions API.",
          );
  }
}
