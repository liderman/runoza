import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useRef, useState } from "react";
import { Button, Dialog, Flex, Progress, Text } from "@gravity-ui/uikit";
import type { ChatRun } from "@runoza/contracts";

const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0;

export function contextPresentation(run: ChatRun, sameModel = true) {
  const value = run.context_estimate;
  const estimate =
    sameModel &&
    value?.method === "estimated" &&
    finite(value.tokens) &&
    finite(value.inputBudget) &&
    value.inputBudget > 0 &&
    finite(value.contextTokens) &&
    value.contextTokens >= value.inputBudget
      ? value
      : null;
  // Aggregated input includes multiple model calls and is never window occupancy.
  const lastInput =
    run.usage?.reported !== false && finite(run.usage?.lastInputTokens)
      ? run.usage.lastInputTokens
      : null;
  return { estimate, lastInput };
}

export function ContextMeter({
  run,
  locale,
  sameModel = true,
  configuredWindow,
  onCompact,
  disabled = false,
}: {
  run?: ChatRun;
  locale: Language;
  sameModel?: boolean;
  configuredWindow?: number;
  onCompact?: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!run) return null;

  const { estimate, lastInput } = contextPresentation(run, sameModel);
  const rows = [
    ["system", translate(locale, "System prompt"), "info"],
    ["tools", translate(locale, "Tool definitions"), "misc"],
    ["user", translate(locale, "User input"), "success"],
    ["assistant", translate(locale, "Assistant and calls"), "danger"],
    ["results", translate(locale, "Tool results"), "warning"],
    ["dynamic", translate(locale, "Environment and status"), "default"],
  ] as const;
  const sectors = rows.map(([name, label, theme]) => ({
    label,
    theme,
    value: estimate?.parts?.[name] ?? 0,
  }));
  const usage = run.usage;
  const reported = finite(usage?.cacheRead) && !!usage?.reported;
  const reused = reported ? usage?.cacheRead : usage?.estimatedReuse;
  const fresh =
    reported && usage
      ? usage.input + (usage.cacheWrite ?? 0)
      : finite(usage?.estimatedInput) && finite(reused)
        ? Math.max(0, usage.estimatedInput - reused)
        : undefined;
  const f = (n: number) => n.toLocaleString(locale);
  const compacting = ["pending", "running"].includes(
    run.compaction_state ?? "",
  );
  const summary = estimate
    ? `${translate(locale, "Context ≈")} ${f(estimate.tokens)} / ${f(estimate.inputBudget)}`
    : translate(locale, "Context · estimate unavailable");
  const state = run.compaction_state;
  const compactionLabel =
    state === "pending"
      ? translate(locale, "Compaction after current step")
      : state === "running"
        ? translate(locale, "Compacting context")
        : state === "failed"
          ? translate(locale, "Context compaction failed")
          : state === "completed"
            ? translate(locale, "Context compacted")
            : null;
  return (
    <div className="run-context-meter">
      <Button
        view="flat"
        size="s"
        ref={trigger}
        onClick={() => setOpen(true)}
        aria-label={summary}
        title={summary}
      >
        {translate(locale, "Context")}
        {estimate
          ? ` ${Math.round((100 * estimate.tokens) / estimate.inputBudget)}%`
          : ""}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        returnFocus={trigger}
        hasCloseButton
        maxWidth="s"
        contentOverflow="auto"
        aria-label={translate(locale, "Context")}
      >
        <Dialog.Header caption={summary} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-2" paddingBlock="spacing-2">
            <Text variant="caption-2" color="secondary">
              {translate(
                locale,
                "Prepared request estimate. The current draft is not included; this does not predict the next message.",
              )}
            </Text>
            {!sameModel && (
              <Text color="secondary">
                {translate(
                  locale,
                  "Model changed. The estimate will update when a request is prepared.",
                )}
              </Text>
            )}
            {estimate ? (
              <>
                <div
                  role="meter"
                  aria-label={translate(
                    locale,
                    "Estimated input relative to budget",
                  )}
                  aria-valuemin={0}
                  aria-valuemax={estimate.inputBudget}
                  aria-valuenow={Math.min(
                    estimate.tokens,
                    estimate.inputBudget,
                  )}
                  aria-valuetext={`${f(estimate.tokens)} / ${f(estimate.inputBudget)}`}
                >
                  <div aria-hidden="true">
                    <Progress
                      value={Math.min(
                        100,
                        (100 * estimate.tokens) / estimate.inputBudget,
                      )}
                      size="s"
                      theme={
                        estimate.tokens > estimate.inputBudget
                          ? "danger"
                          : "info"
                      }
                    />
                  </div>
                </div>
                {estimate.parts &&
                  estimate.tokens > 0 &&
                  sectors.every((r) => finite(r.value)) && (
                    <>
                      <Text variant="subheader-1">
                        {translate(locale, "Request breakdown")}
                      </Text>
                      <Progress
                        size="m"
                        stack={sectors.map(({ theme, value }) => ({
                          theme,
                          value: (value / estimate.tokens) * 100,
                        }))}
                      />
                      {sectors.map(({ label, value, theme }) => (
                        <div key={label}>
                          <Flex justifyContent="space-between" gap="spacing-2">
                            <Text variant="caption-2">{label}</Text>
                            <Text variant="caption-2">
                              {f(value)} ·{" "}
                              {((value * 100) / estimate.tokens).toLocaleString(
                                locale,
                                { maximumFractionDigits: 1 },
                              )}
                              %
                            </Text>
                          </Flex>
                          <Progress
                            size="xs"
                            theme={theme}
                            value={Math.min(
                              100,
                              (value / estimate.tokens) * 100,
                            )}
                          />
                        </div>
                      ))}
                    </>
                  )}
                <Text variant="caption-2">
                  {translate(locale, "Local input estimate")}:{" "}
                  {f(estimate.tokens)} · {translate(locale, "input budget")}:{" "}
                  {f(estimate.inputBudget)}
                </Text>
                <Text variant="caption-2" color="secondary">
                  {translate(locale, "Window for this request")}:{" "}
                  {f(estimate.contextTokens)}
                </Text>
                <Text variant="caption-2" color="secondary">
                  {finite(estimate.outputTokens) &&
                  finite(estimate.safetyTokens)
                    ? translate(
                        locale,
                        "Response: {0} · estimation margin: {1}",
                        f(estimate.outputTokens),
                        f(estimate.safetyTokens),
                      )
                    : translate(
                        locale,
                        "Response and estimation reserve: {0}",
                        f(estimate.contextTokens - estimate.inputBudget),
                      )}
                </Text>
              </>
            ) : null}
            {sameModel &&
              configuredWindow &&
              estimate &&
              configuredWindow !== estimate.contextTokens && (
                <Text variant="caption-2" color="secondary">
                  {translate(
                    locale,
                    "Current configured window: {0} tokens. It applies to a new run.",
                    f(configuredWindow),
                  )}
                </Text>
              )}
            <Text variant="caption-2">
              {translate(locale, "Last request · provider reported")}:{" "}
              {lastInput === null
                ? translate(locale, "unavailable")
                : `${f(lastInput)} ${translate(locale, "tokens")}`}
            </Text>
            {finite(reused) && finite(fresh) && reused + fresh > 0 && (
              <>
                <Text variant="subheader-1">
                  {reported
                    ? translate(locale, "Run cache · provider data")
                    : translate(locale, "Run cache · shared prefix estimate")}
                </Text>
                <Progress
                  size="s"
                  theme="success"
                  value={(100 * reused) / (reused + fresh)}
                />
                <Text variant="caption-2">
                  {translate(locale, "Cached")} {f(reused)} (
                  {Math.round((100 * reused) / (reused + fresh))}%) ·{" "}
                  {translate(locale, "Uncached")} {f(fresh)}
                </Text>
              </>
            )}
            <Text variant="caption-2" color="secondary">
              {translate(locale, "Compactions")}: {run.compaction_count ?? 0} ·{" "}
              {translate(locale, "Saved results reduced")}:{" "}
              {run.microcompaction_count ?? 0}
            </Text>
            {compactionLabel && (
              <Text color={state === "failed" ? "warning" : "secondary"}>
                {compactionLabel}
              </Text>
            )}
            {onCompact && (
              <Button
                size="s"
                disabled={disabled || compacting}
                onClick={onCompact}
              >
                {translate(locale, "Compact context")}
              </Button>
            )}
            <Text variant="caption-2" color="secondary">
              {translate(
                locale,
                "Compaction changes the model's working context. History and complete tool results are preserved.",
              )}
            </Text>
          </Flex>
        </Dialog.Body>
      </Dialog>
    </div>
  );
}
