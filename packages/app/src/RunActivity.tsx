import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { RunPlanPanel } from "./RunPlan.tsx";
import { useEffect, useState } from "react";
import { Alert, Button, Disclosure, Flex, Text } from "@gravity-ui/uikit";
import type { ChatRun, RunPlan } from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";
import { CodeActivity } from "./CodeActivity.tsx";
import { chatText } from "./chat-locales.ts";
import {
  revealRunEvent,
  runAnchor,
  runDuration,
  runPresentation,
} from "./run-presentation.ts";
import { useRunActivity } from "./useRunActivity.ts";
export function RunActivity({
  run,
  reasoning,
  api,
  locale,
  ordered = false,
  targetLabel,
  showPlan = false,
  editablePlan = false,
  onExecutePlan,
  planDisabled = false,
  onContinue,
  onDismissError,
}: {
  run: ChatRun;
  reasoning?: string;
  api: IdentityClient;
  locale: Language;
  ordered?: boolean;
  targetLabel?: string;
  showPlan?: boolean;
  editablePlan?: boolean;
  onExecutePlan?: (plan: RunPlan) => Promise<unknown>;
  planDisabled?: boolean;
  onContinue?: () => void;
  onDismissError?: (runId: string) => void;
}) {
  const activity = useRunActivity(api, run, !ordered && run.mode === "code");
  const model = runPresentation(run, locale, activity.data);
  const active = model.active;
  const [expanded, setExpanded] = useState(active && !ordered);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const anchor = document.getElementById(runAnchor(run.id));
    const reveal = () => setExpanded(true);
    anchor?.addEventListener(revealRunEvent, reveal);
    return () => anchor?.removeEventListener(revealRunEvent, reveal);
  }, [run.id]);
  useEffect(() => {
    if (!active || ordered) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, ordered]);
  const ru = locale === "ru";
  const summary = [model.label, runDuration(run, locale, now)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      id={ordered ? undefined : runAnchor(run.id)}
      tabIndex={-1}
      className="run-history-anchor"
    >
      {!ordered && (
        <RunErrorNotice run={run} locale={locale} onDismiss={onDismissError} />
      )}
      {onContinue && (
        <Button size="s" disabled={planDisabled} onClick={onContinue}>
          {ru ? "Продолжить задачу" : translate(locale, "Continue task")}
        </Button>
      )}
      {showPlan &&
        run.mode === "code" &&
        run.intent === "plan" &&
        run.status === "completed" && (
          <RunPlanPanel
            api={api}
            run={run}
            locale={locale}
            editable={editablePlan}
            onExecute={onExecutePlan}
            disabled={planDisabled}
          />
        )}
      {!ordered && (reasoning?.trim() || run.mode === "code") && (
        <Disclosure
          keepMounted
          summary={<Text color={model.tone}>{summary}</Text>}
          expanded={expanded}
          onUpdate={setExpanded}
        >
          <Flex direction="column" gap="spacing-3" paddingBlock="spacing-3">
            {reasoning?.trim() && (
              <pre className="reasoning-text">{reasoning}</pre>
            )}
            {run.mode === "code" && (
              <CodeActivity
                api={api}
                run={run}
                locale={locale}
                targetLabel={targetLabel}
              />
            )}
          </Flex>
        </Disclosure>
      )}
    </div>
  );
}

export function RunErrorNotice({
  run,
  locale,
  onDismiss,
}: {
  run: ChatRun;
  locale: Language;
  onDismiss?: (runId: string) => void;
}) {
  if (!run.error_code || run.dismissed) return null;
  return (
    <Alert
      theme={run.status === "completed" ? "warning" : "danger"}
      title={chatText(locale)(run.error_code)}
      actions={
        onDismiss && (
          <Button size="s" view="flat" onClick={() => onDismiss(run.id)}>
            {locale === "ru"
              ? "Скрыть ошибку"
              : translate(locale, "Dismiss error")}
          </Button>
        )
      }
    />
  );
}
