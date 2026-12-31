import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import type { IdentityClient } from "@runoza/api-client";
import { GenerationActivity } from "./GenerationActivity.tsx";
import {
  Flex,
  Text,
  Button,
  Icon,
  Divider,
  DefinitionList,
} from "@gravity-ui/uikit";
import { Xmark } from "@gravity-ui/icons";
import type { ChatSnapshot, ModelChoice } from "@runoza/contracts";
import { ModelFacts, ModelLogo } from "./ModelFacts.tsx";
import { ContextMeter } from "./ContextMeter.tsx";
export function ConversationInfo({
  api,
  snapshot,
  selectedModel,
  locale,
  onClose,
}: {
  api?: IdentityClient;
  snapshot: ChatSnapshot | null;
  selectedModel?: ModelChoice;
  locale: Language;
  onClose: () => void;
}) {
  const runs = snapshot?.runs ?? [],
    known = runs.filter((r) => r.usage && r.usage.reported !== false),
    last = runs.at(-1),
    format = (n: number) => n.toLocaleString(locale);
  const lastResponse = runs.filter((run) => run.status === "completed").at(-1);
  const historical = snapshot?.lastResponseModel;
  const model = lastResponse
    ? historical?.id === lastResponse.model &&
      historical.providerId === lastResponse.provider_id
      ? historical
      : selectedModel?.id === lastResponse.model &&
          selectedModel.providerId === lastResponse.provider_id
        ? selectedModel
        : undefined
    : selectedModel;
  const rows = [
    [translate(locale, "Messages"), format(snapshot?.messages.length ?? 0)],
    [translate(locale, "Runs"), format(runs.length)],
    [
      translate(locale, "Input tokens"),
      known.length
        ? format(known.reduce((n, r) => n + r.usage!.input, 0))
        : "—",
    ],
    [
      translate(locale, "Output tokens"),
      known.length
        ? format(known.reduce((n, r) => n + r.usage!.output, 0))
        : "—",
    ],
    [
      translate(locale, "Total reported tokens"),
      known.length
        ? format(known.reduce((n, r) => n + r.usage!.totalTokens, 0))
        : "—",
    ],
    [
      translate(locale, "Main agent steps in last run"),
      last?.main_steps === undefined
        ? "—"
        : format(last.main_steps) +
          (last.max_agent_steps ? " / " + format(last.max_agent_steps) : ""),
    ],
    [
      translate(locale, "Model calls in last run"),
      last?.usage?.modelCalls ? format(last.usage.modelCalls) : "—",
    ],
    [
      translate(locale, "Last request context"),
      last?.usage?.reported && last.usage.lastInputTokens
        ? format(last.usage.lastInputTokens) + " " + translate(locale, "tokens")
        : "—",
    ],
  ];
  return (
    <section
      className="workspace-panel workspace-panel--info"
      aria-label={translate(locale, "Conversation information")}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <Flex
        padding="spacing-4"
        alignItems="center"
        justifyContent="space-between"
      >
        <Text variant="subheader-2">{translate(locale, "Information")}</Text>
        <Button
          view="flat"
          autoFocus
          aria-label={translate(locale, "Close information")}
          onClick={onClose}
        >
          <Icon data={Xmark} />
        </Button>
      </Flex>
      <Flex className="workspace-panel-body" direction="column" gap="spacing-4">
        {(model || lastResponse) && (
          <Flex direction="column" gap="spacing-2">
            <Text variant="subheader-2">
              {lastResponse
                ? translate(locale, "Last response model")
                : translate(locale, "Selected model")}
            </Text>
            <Flex alignItems="center" gap="spacing-2" wrap="wrap">
              <ModelLogo
                brand={model?.reference?.modelBrand}
                fallback={model?.providerBrand}
              />
              <Text>{model?.name ?? model?.id ?? lastResponse?.model}</Text>
            </Flex>
            {model && (
              <>
                <Flex alignItems="center" gap="spacing-2" wrap="wrap">
                  <ModelLogo brand={model.providerBrand} />
                  <Text color="secondary">{model.providerName}</Text>
                </Flex>
                <ModelFacts {...model} locale={locale} />
              </>
            )}
          </Flex>
        )}
        <ContextMeter run={last} locale={locale} />
        <DefinitionList direction="horizontal" nameMaxWidth={180}>
          {rows.map(([label, value]) => (
            <DefinitionList.Item key={label} name={label}>
              {value}
            </DefinitionList.Item>
          ))}
        </DefinitionList>
        {last && api && (last.generation_calls ?? 0) > 0 && (
          <GenerationActivity api={api} run={last} locale={locale} />
        )}
        <Divider />
        <Text color="secondary">
          {translate(
            locale,
            "Tokens come from provider usage, including agent tool calls. Missing usage is shown as “—”. Totals include all conversation branches.",
          )}
        </Text>
      </Flex>
    </section>
  );
}
