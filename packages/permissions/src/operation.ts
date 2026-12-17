import type { TrustCapability } from "@runoza/contracts";
import { analyzeShell, reviewEffects } from "./command-effects.ts";
import {
  hardBoundary,
  outsideRequest,
  restrictedChange,
  excludesControl,
} from "./risk.ts";

type Operation = {
  tool: string;
  input: string;
  task: string;
  operations: TrustCapability[] | null;
  scratch?: { directory?: string };
  unresolvedControl?: boolean;
  control?: string;
};

// This plan can only narrow access. Grants and policy versions are read
// under the run lock and checked again immediately before dispatch.
export async function evaluateOperation(op: Operation) {
  const { tool, input, task, operations, scratch } = op;
  const effects = tool === "execute" ? await analyzeShell(input) : undefined;
  const shell = effects && reviewEffects(effects);
  let boundary: string | null = op.unresolvedControl
    ? "POLICY_REQUIRES_HUMAN"
    : hardBoundary(tool, input, effects);
  let requireReview = !!effects?.uncertain;
  if (!boundary) {
    if (outsideRequest(task, tool, input, operations, scratch))
      boundary = "OUTSIDE_REQUEST";
    else if (op.control && excludesControl(task, op.control))
      boundary = "READ_ONLY_REQUEST";
    else {
      const restriction = restrictedChange(task, tool, input, operations);
      if (restriction === "human") boundary = "READ_ONLY_REQUEST";
      requireReview ||= restriction === "review";
    }
  }
  // An inspection capability can be proposed only for a normal workspace
  // read. It must still be explicitly granted by the independent reviewer.
  const projectInspection =
    ["read_file", "workspace_list", "workspace_search"].includes(tool) &&
    operations?.length === 1 &&
    operations[0] === "read" &&
    /(?:\b(?:project|repository|repo|codebase|workspace)\b|проект|репозитор|рабоч(?:ей|ую) папк)/iu.test(
      task,
    ) &&
    !/(?:\b(?:except|exclude|forbidden|(?:do not|don.t|never|avoid|without) (?:open|read|view|inspect|touch|search|list|explore|use|look)\w*|only (?:read|inspect|search|open|list|these|this|files?|folders?)|limited to|restricted to)\b|кроме|исключи|не (?:читай|смотри|открывай|используй|трогай|проверяй)|только|огранич|запрещ)/iu.test(
      task,
    );

  return { boundary, requireReview, projectInspection, shell };
}
