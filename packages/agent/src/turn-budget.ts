import { addMessageTimes } from "@runoza/providers";
import type { AgentLimits } from "@runoza/contracts";

export function toolTimeOver(
  remaining: number | null,
  limits: AgentLimits,
  child: boolean,
) {
  return (
    remaining !== null && remaining <= (child ? limits.codeMinutes * 6000 : 0)
  );
}

export function turnPolicy(
  step: number,
  max: number,
  remaining: number | null,
  limits: AgentLimits,
  child = false,
) {
  const endSteps = max > 0 && step >= max;
  const endTime = toolTimeOver(remaining, limits, child);
  const final = endSteps || endTime;
  const timeWarning =
    remaining !== null &&
    remaining <= limits.codeMinutes * 60000 * (child ? 0.2 : 0.1);
  const stepsWarning = max > 0 && step >= Math.ceil(max * 0.8);
  const text =
    final || timeWarning || stepsWarning
      ? [
          "Step " + step + (max > 0 ? " of " + max : "") + ".",
          endSteps
            ? "Step limit reached."
            : stepsWarning
              ? "Few steps remain."
              : "",
          endTime
            ? child
              ? "Your time for tools is over."
              : "Active time limit reached."
            : timeWarning
              ? "Active time is nearly exhausted."
              : "",
          final
            ? "Answer immediately using available evidence. Tool calls are forbidden. State any unfinished work honestly."
            : "Wrap up. Collect only essential missing evidence and prepare your answer.",
        ]
          .filter(Boolean)
          .join(" ")
      : "";
  return {
    final,
    text,
    failure: endTime ? "AGENT_TIMEOUT" : "AGENT_STEP_LIMIT",
  };
}

export function finishPayload(
  body: Record<string, unknown>,
  history: readonly { role: string; timestamp?: number }[],
  policy: ReturnType<typeof turnPolicy>,
) {
  addMessageTimes(body, history);
  if (policy.final) body.tool_choice = "none";
  if (policy.text && Array.isArray(body.messages))
    body.messages.push({ role: "system", content: policy.text });
}

export function blockFinalTool(policy: ReturnType<typeof turnPolicy>) {
  return policy.final
    ? {
        block: true,
        terminate: true,
        reason: "Budget exhausted. No tools allowed.",
      }
    : undefined;
}
