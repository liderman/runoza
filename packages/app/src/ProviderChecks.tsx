import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Flex, Select, Text } from "@gravity-ui/uikit";
import { Field, FieldLabel } from "@runoza/ui";
import type { CatalogModel } from "@runoza/contracts";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import { modelHelp } from "./model-help.ts";
import { chatText } from "./chat-locales.ts";

export function ProviderChecks({
  api,
  id,
  locale,
  manual,
  busy,
  onModels,
  action,
}: {
  api: IdentityClient;
  id: string;
  locale: Language;
  manual: boolean;
  busy: boolean;
  onModels: () => void;
  action: (fn: () => Promise<void>) => Promise<void>;
}) {
  const ru = locale === "ru";
  const t = chatText(locale);
  const catalog = useQuery({
    queryKey: ["admin", "models"],
    queryFn: ({ signal }) =>
      api.request<{ models: CatalogModel[] }>(
        "/admin/models",
        "GET",
        undefined,
        { signal },
      ),
    retry: false,
  });
  const models = (catalog.data?.models ?? [])
    .filter((m) => m.providerId === id)
    .map((m) => m.id)
    .sort();
  const [running, setRunning] = useState<"reply" | "catalog">();
  const [typed, setTyped] = useState(false);
  const [value, setValue] = useState("");
  const [result, setResult] = useState<{
    theme: "danger" | "success";
    message: string;
  }>();
  const label = ru ? "ID модели" : translate(locale, "Model ID");
  const entry = typed || !models.length || (!!value && !models.includes(value));
  const update = (v: string) => {
    setResult(undefined);
    setValue(v);
  };
  function test(chat: boolean) {
    setResult(undefined);
    setRunning(chat ? "reply" : "catalog");
    void action(async () => {
      try {
        await api.request(
          "/admin/providers/" + id + (chat ? "/test-chat" : "/test"),
          "POST",
          chat ? { model: value.trim() } : undefined,
        );
        setResult({
          theme: "success",
          message: chat
            ? ru
              ? "Получен текстовый ответ. Для работы в чате включите модель в разделе «Модели»."
              : translate(
                  locale,
                  "Text reply received. Enable the model under Models to use it in chat.",
                )
            : modelHelp("catalogTest", locale),
        });
      } catch (e) {
        setResult({
          theme: "danger",
          message: t(e instanceof IdentityApiError ? e.code : "error"),
        });
      } finally {
        setRunning(undefined);
      }
    });
  }
  return (
    <Flex direction="column" gap="spacing-2" minWidth="0">
      <Flex
        alignItems="center"
        justifyContent="space-between"
        wrap="wrap"
        gap="spacing-2"
      >
        <Text variant="subheader-2">
          {ru ? "Проверка подключения" : translate(locale, "Connection checks")}
        </Text>
        <Button view="flat" disabled={busy} onClick={onModels}>
          {ru ? "Управлять моделями" : translate(locale, "Manage models")}
        </Button>
      </Flex>
      {entry ? (
        <Field
          label={label}
          help={modelHelp("modelId", locale)}
          value={value}
          onChange={update}
          required={false}
          disabled={busy}
          placeholder={
            ru
              ? "Введите точный ID из API"
              : translate(locale, "Enter the exact API ID")
          }
        />
      ) : (
        <>
          <FieldLabel label={label} help={modelHelp("modelId", locale)} />
          <Select
            aria-label={label}
            size="l"
            width="max"
            popupWidth="fit"
            filterable
            disabled={busy}
            placeholder={
              ru
                ? "Выберите модель чата"
                : translate(locale, "Choose a chat model")
            }
            value={value ? [value] : []}
            options={models.map((id) => ({ value: id, content: id }))}
            onUpdate={(v) => update(v[0] ?? "")}
          />
        </>
      )}
      {models.length > 0 && (
        <Flex>
          <Button
            view="flat"
            disabled={busy}
            onClick={() => {
              setTyped(!typed);
              update("");
            }}
          >
            {typed
              ? ru
                ? "Выбрать из каталога"
                : translate(locale, "Choose from catalog")
              : ru
                ? "Ввести ID вручную"
                : translate(locale, "Enter ID manually")}
          </Button>
        </Flex>
      )}
      <Text color="secondary">
        {ru
          ? "Проверка ответа отправит «Reply with OK.» без истории чата. Провайдер может списать плату."
          : translate(
              locale,
              "Testing a reply sends “Reply with OK.” without chat history. Your provider may charge for this request.",
            )}
      </Text>
      <Flex wrap="wrap" gap="spacing-2">
        <Button
          loading={running === "reply"}
          disabled={busy || !value.trim()}
          onClick={() => test(true)}
        >
          {ru ? "Проверить ответ" : translate(locale, "Test reply")}
        </Button>
        {!manual && (
          <Button
            loading={running === "catalog"}
            disabled={busy}
            onClick={() => test(false)}
          >
            {ru ? "Проверить каталог" : translate(locale, "Test catalog")}
          </Button>
        )}
      </Flex>
      {result && <Alert {...result} />}
    </Flex>
  );
}
