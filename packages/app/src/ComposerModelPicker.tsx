import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { FieldHelp } from "@runoza/ui";
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Magnifier } from "@gravity-ui/icons";
import {
  Button,
  Flex,
  Icon,
  List,
  Popup,
  Text,
  TextInput,
  useListFocusOwner,
} from "@gravity-ui/uikit";
import type { ModelChoice } from "@runoza/contracts";
import { ModelLogo, modelSummary } from "./ModelFacts.tsx";
import { ReasoningControl, effortLabel } from "./ReasoningControl.tsx";

type ModelRow = {
  id: string;
  label: string;
  model?: ModelChoice;
  children?: ModelRow[];
};

export function ComposerModelPicker({
  models,
  selectedModel,
  reasoning,
  locale,
  disabled,
  onModel,
  onReasoning,
}: {
  models: ModelChoice[];
  selectedModel?: ModelChoice;
  reasoning: string;
  locale: Language;
  disabled: boolean;
  onModel: (model: ModelChoice) => void;
  onReasoning: (value: string) => void;
}) {
  const ru = locale === "ru";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const popupId = useId();
  useEffect(() => {
    if (disabled) {
      setOpen(false);
      setQuery("");
    }
  }, [disabled]);
  const focusOwner = useListFocusOwner();
  const title = ru ? "Модель" : translate(locale, "Model");
  const filterLabel = ru ? "Найти модель…" : translate(locale, "Find a model…");
  const { onKeyDown, ...filterProps } = focusOwner.getInputProps({
    "aria-label": filterLabel,
  });
  const selected = selectedModel
    ? JSON.stringify([selectedModel.providerId, selectedModel.id])
    : undefined;
  const name = selectedModel?.name || selectedModel?.id || title;
  const effort = effortLabel(
    selectedModel?.reasoning,
    reasoning,
    locale,
  )?.toLocaleLowerCase(locale);
  const details = effort ? ", " + effort : "";

  const providers = new Map<string, string>();
  const groups = new Map<string, ModelRow[]>();
  const filter = query.trim().toLocaleLowerCase(locale);
  for (const model of models) {
    providers.set(model.providerId, model.providerName);
    const label = model.name || model.id;
    if (provider && provider !== model.providerId) continue;
    if (
      filter &&
      ![
        label,
        model.id,
        model.providerName,
        ...modelSummary(model.reference, locale),
      ]
        .join(" ")
        .toLocaleLowerCase(locale)
        .includes(filter)
    )
      continue;
    const group = model.group || "Other";
    const row = {
      id: JSON.stringify([model.providerId, model.id]),
      label,
      model,
    };
    const children = groups.get(group);
    if (children) children.push(row);
    else groups.set(group, [row]);
  }
  const rows = [...groups.keys()].sort().map((group) => ({
    id: "group:" + group,
    label:
      group === "Other" ? (ru ? "Другие" : translate(locale, "Other")) : group,
    children: groups.get(group),
  }));
  const visible = open && !disabled;
  function show(next: boolean) {
    if (next) setActive(selected ?? null);
    else {
      setQuery("");
      setActive(null);
    }
    setOpen(next);
  }
  return (
    <>
      <Button
        className="composer-model-trigger"
        ref={setAnchor}
        view="flat"
        size="m"
        width="auto"
        disabled={disabled}
        aria-label={`${title}: ${name}${details}`}
        aria-haspopup="dialog"
        aria-controls={visible ? popupId : undefined}
        aria-expanded={visible}
        title={name + details}
        onClick={() => show(!open)}
      >
        <span className="composer-model-label">
          <span className="composer-model-name">{name}</span>
          {details && <span className="composer-model-effort">{details}</span>}
        </span>
        <Icon data={ChevronDown} size={12} />
      </Button>
      <Popup
        id={popupId}
        anchorElement={anchor}
        open={visible}
        onOpenChange={show}
        initialFocus={search}
        role="dialog"
        aria-label={title}
        placement="top-end"
      >
        <Flex direction="column" className="model-picker-content">
          {providers.size > 1 && (
            <Flex
              className="model-provider-filters"
              padding="spacing-2"
              gap="spacing-1"
            >
              <Button
                view={provider ? "flat" : "normal"}
                size="s"
                aria-pressed={!provider}
                onClick={() => {
                  setProvider("");
                  setActive(null);
                }}
              >
                {ru ? "Все" : translate(locale, "All")}
              </Button>
              {[...providers].map(([id, label]) => (
                <Button
                  key={id}
                  view={provider === id ? "normal" : "flat"}
                  size="s"
                  aria-pressed={provider === id}
                  onClick={() => {
                    setProvider(id);
                    setActive(null);
                  }}
                >
                  {label}
                </Button>
              ))}
            </Flex>
          )}
          <Flex
            className="model-picker-search"
            alignItems="center"
            gap="spacing-2"
          >
            <TextInput
              controlRef={search}
              controlProps={filterProps}
              startContent={<Icon data={Magnifier} size={16} />}
              placeholder={filterLabel}
              value={query}
              onUpdate={(next) => {
                setQuery(next);
                setActive(null);
              }}
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing) onKeyDown?.(event);
              }}
              hasClear
            />
            <FieldHelp
              label={title}
              help={
                ru
                  ? "Ищите по названию, ID или провайдеру. Выбранная модель получит контекст ветки при следующем запросе. Смена модели сбрасывает усилие рассуждений."
                  : translate(
                      locale,
                      "Search by name, ID or provider. The selected model receives this branch’s context on the next request. Switching models resets reasoning effort.",
                    )
              }
            />
          </Flex>
          {rows.length ? (
            <List<ModelRow>
              className="model-picker-list"
              aria-label={
                ru ? "Доступные модели" : translate(locale, "Available models")
              }
              items={rows}
              focusOwner={focusOwner}
              activeItemId={active}
              onActiveItemUpdate={setActive}
              getItemTextValue={(row) => row.label}
              selectionMode="single"
              selectedIds={selected ? [selected] : []}
              onItemAction={(id, item) => {
                if (item.model && id !== selected) onModel(item.model);
              }}
              renderItem={({ item }, { getItemProps, getItemViewProps }) =>
                item.model ? (
                  <List.ItemView
                    {...getItemProps()}
                    {...getItemViewProps()}
                    startContent={
                      <ModelLogo
                        brand={item.model.reference?.modelBrand}
                        fallback={item.model.providerBrand}
                      />
                    }
                    endContent={
                      item.id === selected ? (
                        <Icon data={Check} size={16} />
                      ) : undefined
                    }
                    description={[
                      item.model.providerName,
                      ...modelSummary(item.model.reference, locale),
                    ].join(" · ")}
                  >
                    {item.label}
                  </List.ItemView>
                ) : (
                  <List.SectionHeader
                    {...getItemProps()}
                    {...getItemViewProps()}
                  >
                    {item.label}
                  </List.SectionHeader>
                )
              }
            />
          ) : (
            <Text className="model-picker-empty" color="secondary">
              {models.length
                ? ru
                  ? "Модели не найдены"
                  : translate(locale, "No matching models")
                : ru
                  ? "Нет доступных моделей"
                  : translate(locale, "No available models")}
            </Text>
          )}
          <ReasoningControl
            key={selected}
            profile={selectedModel?.reasoning}
            value={reasoning}
            onChange={onReasoning}
            locale={locale}
            disabled={disabled}
          />
        </Flex>
      </Popup>
    </>
  );
}
