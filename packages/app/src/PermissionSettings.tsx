import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { effortLabel } from "./ReasoningControl.tsx";
import { ReviewerDiagnostics } from "./ReviewerDiagnostics.tsx";
import { TrustSettings } from "./TrustSettings.tsx";
import { groupLabel } from "./permission-groups.ts";
import type { PermissionPattern } from "@runoza/contracts";
import { LoadingPanel } from "@runoza/ui";
import { useEffect, useState } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Flex,
  Select,
  Checkbox,
  Text,
  Loader,
  Disclosure,
  Card,
  Box,
} from "@gravity-ui/uikit";
import { NumericField, FieldLabel, FieldHelp } from "@runoza/ui";
import { accessHelp } from "./access-help.ts";
import {
  permissionSettingsSchema,
  defaultReviewTokens,
  reasoningLevels,
  type ReasoningProfile,
  type PermissionSettingsInput,
} from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";
import { useDirtyGuard } from "./NavigationGuard.tsx";
type Config = {
  settings: {
    enabled: boolean;
    provider_id: string | null;
    model: string | null;
    reasoning?: PermissionSettingsInput["reasoning"];
    secondary_reasoning?: PermissionSettingsInput["secondaryReasoning"];
    secondary_provider_id?: string | null;
    secondary_model?: string | null;
    max_calls: number;
    timeout_seconds?: number;
    output_tokens?: number;
  };
  models: {
    id: string;
    providerId: string;
    name: string;
    providerName: string;
    reasoning?: ReasoningProfile | null;
  }[];
};
export function PermissionSettings({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : translate(locale, b));
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["admin", "permission-settings"],
    queryFn: ({ signal }) =>
      api.request<Config>("/admin/permission-settings", "GET", undefined, {
        signal,
      }),
  });
  const [previewBackup, setPreviewBackup] = useState(false);
  const [defaults, setDefaults] = useState<
    Omit<
      PermissionSettingsInput,
      "maxCalls" | "timeoutSeconds" | "outputTokens"
    > & { maxCalls: string; timeoutSeconds: string; outputTokens: string }
  >({
    enabled: false,
    providerId: null,
    model: null,
    reasoning: null,
    secondaryReasoning: null,
    secondaryProviderId: null,
    secondaryModel: null,
    maxCalls: "",
    timeoutSeconds: "30",
    outputTokens: String(defaultReviewTokens),
  });
  const form = useForm({ defaultValues: defaults });
  const values = useStore(form.store, (s) => s.values),
    clean = useStore(form.store, (s) => s.isDefaultValue);
  const [error, setError] = useState("");
  useEffect(() => {
    if (query.data) {
      const cfg = query.data.settings;
      const v = {
        enabled: cfg.enabled,
        providerId: cfg.provider_id,
        model: cfg.model,
        reasoning: cfg.reasoning ?? null,
        secondaryReasoning: cfg.secondary_reasoning ?? null,
        secondaryProviderId: cfg.secondary_provider_id ?? null,
        secondaryModel: cfg.secondary_model ?? null,
        maxCalls: cfg.max_calls ? String(cfg.max_calls) : "",
        timeoutSeconds: String(cfg.timeout_seconds ?? 30),
        outputTokens: String(cfg.output_tokens ?? defaultReviewTokens),
      };
      setDefaults(v);
      form.reset(v);
    }
  }, [query.data]);
  useDirtyGuard(!clean, () => form.reset(defaults));
  const save = useMutation({
    mutationFn: async () => {
      await api.request("/admin/permission-settings", "PUT", {
        ...values,
        maxCalls: Number(values.maxCalls),
        timeoutSeconds: Number(values.timeoutSeconds),
        outputTokens: Number(values.outputTokens),
      });
      await cache.invalidateQueries({
        queryKey: ["admin", "permission-settings"],
      });
      await cache.invalidateQueries({ queryKey: ["permissions", "options"] });
    },
  });
  const backup = !!values.secondaryModel && previewBackup;
  function effortSelect(secondary: boolean) {
    const field = secondary ? "secondaryReasoning" : "reasoning";
    const selected = query.data?.models.find(
      (m) =>
        m.id === (secondary ? values.secondaryModel : values.model) &&
        m.providerId ===
          (secondary ? values.secondaryProviderId : values.providerId),
    );
    if (!selected) return null;
    const levels = reasoningLevels.filter((x) =>
      selected.reasoning?.levels.includes(x),
    );
    const label = secondary
      ? s("Рассуждения резервной модели", "Backup reasoning effort")
      : s("Рассуждения основной модели", "Primary reasoning effort");
    return (
      <>
        <FieldLabel
          label={label}
          help={s(
            "По умолчанию параметр рассуждений не передаётся. Уровни задаются в настройках модели.",
            "Provider default omits reasoning parameters. Configure available levels in model settings.",
          )}
        />
        <Select
          width="max"
          aria-label={label}
          disabled={save.isPending || (!levels.length && !values[field])}
          value={[values[field] ?? "default"]}
          options={[
            {
              value: "default",
              content: s("По умолчанию у провайдера", "Provider default"),
            },
            ...levels.map((level) => ({
              value: level,
              content: effortLabel(selected.reasoning, level, locale),
            })),
          ]}
          onUpdate={([v]) =>
            form.setFieldValue(field, levels.find((x) => x === v) ?? null)
          }
        />
      </>
    );
  }
  const parsed = permissionSettingsSchema.safeParse({
    ...values,
    maxCalls: /^\d*$/.test(values.maxCalls) ? Number(values.maxCalls) : NaN,
    timeoutSeconds: /^\d+$/.test(values.timeoutSeconds)
      ? Number(values.timeoutSeconds)
      : NaN,
    outputTokens: /^\d+$/.test(values.outputTokens)
      ? Number(values.outputTokens)
      : NaN,
  });
  const invalid =
    !parsed.success ||
    (values.enabled &&
      !(query.data?.models ?? []).some(
        (m) => m.providerId === values.providerId && m.id === values.model,
      ));
  if (query.isPending)
    return (
      <LoadingPanel
        label={locale === "ru" ? "Загрузка" : translate(locale, "Loading")}
      />
    );
  if (query.isError)
    return (
      <Alert
        theme="danger"
        message={s(
          "Не удалось загрузить настройки разрешений.",
          "Could not load permission settings.",
        )}
        actions={
          <Button onClick={() => void query.refetch()}>
            {s("Повторить", "Retry")}
          </Button>
        }
      />
    );
  const toggleLabel = s(
    "Разрешить режим «Подтверждать за меня»",
    "Enable “Approve for me”",
  );
  const testLabel = s("Модель для проверки", "Model to test");
  return (
    <Flex direction="column" gap="spacing-5">
      <Text variant="header-1">
        {s("Разрешения агента", "Agent permissions")}
      </Text>
      <Flex alignItems="center" gap="spacing-2">
        <Checkbox
          checked={values.enabled}
          disabled={save.isPending}
          onUpdate={(enabled) => form.setFieldValue("enabled", enabled)}
          content={toggleLabel}
        />
        <FieldHelp label={toggleLabel} help={accessHelp[locale].reviewer} />
      </Flex>
      <Text color="secondary">
        {s(
          "Пользователь сам выбирает этот режим в беседе. Сначала применяются ваши правила. Арбитр оценивает остальные допустимые действия. При сомнениях или сбое решение остаётся за вами.",
          "Users opt in for each conversation. Saved rules apply first. The reviewer assesses remaining eligible actions. Uncertainty or failure leaves the decision to you.",
        )}
      </Text>
      <Card view="outlined">
        <Box padding="spacing-4">
          <Flex direction="column" gap="spacing-2">
            <Text variant="subheader-2">
              {s(
                "Область автоматического разрешения",
                "Automatic approval scope",
              )}
            </Text>
            <Text>
              {s(
                "Арбитр сопоставляет с задачей переходы и поиск в браузере, операции с файлами, команды целиком (включая конвейеры и встроенные скрипты) и поддерживаемые вызовы MCP. Защищённые пути и подключения MCP через stdio со ссылками на секреты в переменных окружения требуют ручного решения. Локальные команды могут выйти за пределы выбранной папки.",
                "The reviewer checks navigation, browser searches, file operations, entire commands (including pipelines and inline scripts) and supported MCP calls against your task. Protected paths and stdio MCP with secret environment references require manual review. Local commands can reach outside the selected folder.",
              )}
            </Text>
            <Text color="secondary">
              {s(
                "Модель получает параметры действия, часть запросов пользователя в текущей ветке, недавние операции и имя локальной папки. В проверку могут войти текст скрипта и сведения об элементе страницы или окна. Runóza проверяет решения обеих моделей по строгой схеме JSON. Журнал и трассировки не содержат тексты ответов и ошибок арбитра.",
                "The model receives action parameters, recent user requests on this branch, recent operations and the local folder name. The review may include script contents and details of a page or window control. Runóza checks both models’ decisions against a strict JSON schema. Response and exception text are excluded from audit and traces.",
              )}
            </Text>
          </Flex>
        </Box>
      </Card>
      <Flex direction="column" gap="spacing-2">
        <FieldLabel
          label={s("Модель-арбитр", "Reviewer model")}
          help={s(
            "Для включения режима выберите активную модель с выдачей JSON по заданной схеме. На проверку уходит отдельный запрос. Сначала протестируйте модель на примерах.",
            "To enable this mode, choose an active model that can return JSON matching the requested schema. Each review uses a separate request. Test the model with the examples first.",
          )}
        />
        <Select
          aria-label={s("Модель-арбитр", "Reviewer model")}
          filterable
          width="max"
          disabled={save.isPending}
          value={
            values.providerId && values.model
              ? [JSON.stringify([values.providerId, values.model])]
              : []
          }
          placeholder={s("Выберите модель", "Choose a model")}
          options={(query.data?.models ?? []).map((m) => ({
            value: JSON.stringify([m.providerId, m.id]),
            content: m.name + " · " + m.providerName,
          }))}
          onUpdate={(v) => {
            if (v[0]) {
              const [providerId, model] = JSON.parse(v[0]);
              form.setFieldValue("providerId", providerId);
              form.setFieldValue("model", model);
              form.setFieldValue("reasoning", null);
            }
          }}
        />
        {effortSelect(false)}
      </Flex>
      <Flex direction="column" gap="spacing-2">
        <FieldLabel
          label={s("Резервный арбитр", "Backup reviewer")}
          help={s(
            "При сбое, таймауте или неверном формате ответа проверка перейдёт к резервной модели, если остались вызовы. Если основной арбитр отклонил действие или попросил уточнение, решает пользователь.",
            "If a call remains, the backup can retry a failed, timed-out or malformed response. A denial or a request for human review goes directly to the user.",
          )}
        />
        <Select
          filterable
          width="max"
          aria-label={s("Резервный арбитр", "Backup reviewer")}
          disabled={save.isPending}
          value={[
            values.secondaryProviderId && values.secondaryModel
              ? JSON.stringify([
                  values.secondaryProviderId,
                  values.secondaryModel,
                ])
              : "off",
          ]}
          options={[
            {
              value: "off",
              content: s("Спросить меня сразу", "Ask me immediately"),
            },
            ...(query.data?.models ?? []).map((m) => ({
              value: JSON.stringify([m.providerId, m.id]),
              content: m.name + " · " + m.providerName,
            })),
          ]}
          onUpdate={(v) => {
            const [id, model] =
              v[0] && v[0] !== "off" ? JSON.parse(v[0]) : [null, null];
            form.setFieldValue("secondaryProviderId", id);
            form.setFieldValue("secondaryModel", model);
            form.setFieldValue("secondaryReasoning", null);
            setPreviewBackup(false);
          }}
        />
        {effortSelect(true)}
      </Flex>
      <NumericField
        label={s("Проверок арбитра на запуск", "Reviewer calls per run")}
        required={false}
        placeholder={s("Без ограничения", "Unlimited")}
        value={values.maxCalls}
        onChange={(v) => form.setFieldValue("maxCalls", v)}
        disabled={save.isPending}
        help={s(
          "Оставьте поле пустым или укажите 0, чтобы не ограничивать вызовы. У обеих моделей общий лимит на запуск. При лимите 1 резервная проверка не запустится. После исчерпания лимита спорные действия решает пользователь.",
          "Leave blank or enter 0 for unlimited calls. Both models share one limit per run. A limit of 1 leaves no call for the backup. Once exhausted, actions needing review go to the user.",
        )}
        error={
          !/^\d*$/.test(values.maxCalls) ||
          !Number.isSafeInteger(Number(values.maxCalls))
            ? s(
                "Введите целое число от 0 или оставьте поле пустым.",
                "Enter a whole number of 0 or more, or leave the field blank.",
              )
            : undefined
        }
      />
      <NumericField
        label={s("Таймаут проверки, секунд", "Review timeout, seconds")}
        value={values.timeoutSeconds}
        onChange={(v) => form.setFieldValue("timeoutSeconds", v)}
        disabled={save.isPending}
        error={
          !parsed.success &&
          parsed.error.issues.some(
            (issue) => issue.path[0] === "timeoutSeconds",
          )
            ? s(
                "Введите целое число от 5 до 120.",
                "Enter a whole number from 5 to 120.",
              )
            : undefined
        }
        help={s(
          "От 5 до 120 секунд на каждую модель, по умолчанию 30. Если ответ задержится, проверка перейдёт к резервной модели или к вам.",
          "Allow 5–120 seconds per model, 30 by default. A timeout hands the decision to the backup reviewer or to you.",
        )}
      />
      <NumericField
        label={s("Выходных токенов на проверку", "Output tokens per review")}
        value={values.outputTokens}
        onChange={(v) => form.setFieldValue("outputTokens", v)}
        disabled={save.isPending}
        error={
          !parsed.success &&
          parsed.error.issues.some((issue) => issue.path[0] === "outputTokens")
            ? s(
                "Введите целое число от 256 до 2 147 483 647.",
                "Enter a whole number from 256 to 2,147,483,647.",
              )
            : undefined
        }
        help={s(
          "Не меньше 256 токенов. По умолчанию 16 000 на попытку вместе с рассуждениями. Слишком низкий лимит может оборвать ответ арбитра.",
          "At least 256 tokens. The default is 16,000 per attempt including reasoning. A low limit may cut the review short.",
        )}
      />
      {error && (
        <Alert theme="danger" message={error} onClose={() => setError("")} />
      )}
      <Flex>
        <Button
          view="action"
          disabled={invalid || clean}
          loading={save.isPending}
          onClick={() => {
            setError("");
            void save
              .mutateAsync()
              .catch(() =>
                setError(
                  s(
                    "Не удалось сохранить. Проверьте доступность модели.",
                    "Could not save. Check model availability.",
                  ),
                ),
              );
          }}
        >
          {s("Сохранить", "Save")}
        </Button>
      </Flex>
      <Disclosure
        keepMounted={false}
        summary={s(
          "Статистика и проверка арбитра",
          "Statistics and reviewer tests",
        )}
      >
        {values.secondaryModel && (
          <Flex
            direction="column"
            gap="spacing-2"
            paddingBlockStart="spacing-2"
          >
            <FieldLabel label={testLabel} help={accessHelp[locale].testModel} />
            <Select
              width="max"
              aria-label={testLabel}
              value={[backup ? "backup" : "primary"]}
              options={[
                {
                  value: "primary",
                  content: s("Основной арбитр", "Primary reviewer"),
                },
                {
                  value: "backup",
                  content: s("Резервный арбитр", "Backup reviewer"),
                },
              ]}
              onUpdate={([v]) => setPreviewBackup(v === "backup")}
            />
          </Flex>
        )}
        <ReviewerDiagnostics
          key={JSON.stringify([values, backup])}
          api={api}
          locale={locale}
          model={backup ? (values.secondaryModel ?? null) : values.model}
          providerId={
            backup ? (values.secondaryProviderId ?? null) : values.providerId
          }
          reasoning={
            (backup ? values.secondaryReasoning : values.reasoning) ?? undefined
          }
          timeoutSeconds={Number(values.timeoutSeconds)}
          maxTokens={Number(values.outputTokens)}
        />
      </Disclosure>
    </Flex>
  );
}
export function PermissionGrants({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : translate(locale, b)),
    cache = useQueryClient();
  const query = useQuery({
    queryKey: ["permissions", "grants"],
    queryFn: ({ signal }) =>
      api.request<{
        grants: {
          id: string;
          tool: string;
          scope: string;
          expires_at: string | null;
          lifetime?: string;
          blocked?: boolean;
          conversation_title: string | null;
          workspace_name: string | null;
          preview: string | null;
          matcher: PermissionPattern | null;
        }[];
      }>("/permissions/grants", "GET", undefined, { signal }),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      await api.request("/permissions/grants/" + id, "DELETE");
      await cache.invalidateQueries({ queryKey: ["permissions", "grants"] });
    },
  });
  return (
    <Flex direction="column" gap="spacing-4">
      <Text variant="header-1">
        {s("Сохранённые разрешения", "Saved permissions")}
      </Text>
      <TrustSettings api={api} locale={locale} />
      <Text color="secondary">
        {s(
          "Здесь можно отозвать разрешение или снять запрет для будущих действий.",
          "Revoke permissions or lift blocks for future actions.",
        )}
      </Text>
      {query.isPending ? (
        <LoadingPanel
          label={locale === "ru" ? "Загрузка" : translate(locale, "Loading")}
        />
      ) : query.isError ? (
        <Alert
          theme="danger"
          message={s(
            "Не удалось загрузить разрешения.",
            "Could not load permissions.",
          )}
          actions={
            <Button onClick={() => void query.refetch()}>
              {s("Повторить", "Retry")}
            </Button>
          }
        />
      ) : !query.data?.grants.length ? (
        <Text color="secondary">
          {s("Сохранённых разрешений нет.", "No saved permissions.")}
        </Text>
      ) : (
        query.data.grants.map((g) => (
          <Card key={g.id} view="outlined">
            <Box padding="spacing-4">
              <Flex direction="column" gap="spacing-2">
                <Text variant="subheader-2">
                  {g.blocked ? s("Запрет · ", "Blocked · ") : ""}
                  {g.tool} ·{" "}
                  {g.scope === "workspace"
                    ? g.workspace_name
                    : g.conversation_title}
                </Text>
                <pre className="code-output">
                  {(g.matcher?.kind === "command"
                    ? g.matcher.prefix.join(" ") + " …"
                    : g.matcher?.kind === "file"
                      ? g.matcher.tool + " · " + g.matcher.path
                      : g.matcher
                        ? groupLabel(g.matcher, locale)
                        : g.preview) ??
                    s(
                      "Исходное действие удалено.",
                      "The original action was deleted.",
                    )}
                </pre>
                <Flex
                  alignItems="center"
                  justifyContent="space-between"
                  wrap="wrap"
                  gap="spacing-2"
                >
                  <Text color="secondary">
                    {g.lifetime === "run"
                      ? s("До конца запуска", "This run")
                      : g.lifetime === "session"
                        ? s("До закрытия окна", "Until window closes")
                        : g.expires_at
                          ? s("До ", "Until ") +
                            new Date(g.expires_at).toLocaleString(locale)
                          : s("До отзыва", "Until revoked")}
                  </Text>
                  <Flex alignItems="center" gap="spacing-2">
                    <Button
                      disabled={revoke.isPending}
                      onClick={() => revoke.mutate(g.id)}
                    >
                      {s("Отозвать", "Revoke")}
                    </Button>
                    <FieldHelp
                      label={s("Отозвать", "Revoke")}
                      help={accessHelp[locale].revoke}
                    />
                  </Flex>
                </Flex>
              </Flex>
            </Box>
          </Card>
        ))
      )}
      {revoke.isError && (
        <Alert
          theme="danger"
          message={s(
            "Не удалось отозвать разрешение. Повторите попытку.",
            "Could not revoke permission. Try again.",
          )}
        />
      )}
    </Flex>
  );
}
