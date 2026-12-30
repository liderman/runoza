import type { TrustCapability } from "@runoza/contracts";
import { analyzeShell, reviewEffects } from "./command-effects.ts";
import {
  hardBoundary,
  outsideRequest,
  restrictedChange,
  excludesControl,
} from "./risk.ts";

export type ShellScope = {
  editingPrivateArtifact?: boolean;
  directory?: string;
  // Supplied only in the conversation's private server workspace.
  reviewSource?: (
    operand: string,
  ) => Promise<{ path: string; sha256: string; content: string } | undefined>;
  // Only the execution host can resolve literals against the selected root.
  workspacePaths?: (paths: string[]) => Promise<readonly string[]>;
};

type Operation = {
  tool: string;
  input: string;
  task: string;
  operations: TrustCapability[] | null;
  scratch?: ShellScope;
  unresolvedControl?: boolean;
  control?: string;
  privateArtifact?: string;
};

// This plan can only narrow access. Grants and policy versions are read
// under the run lock and checked again immediately before dispatch.
export async function evaluateOperation(op: Operation) {
  const { tool, input, task, operations, scratch } = op;
  const effects = tool === "execute" ? await analyzeShell(input) : undefined;
  let local: readonly string[] = [];
  let boundary: string | null = op.unresolvedControl
    ? "POLICY_REQUIRES_HUMAN"
    : hardBoundary(tool, input, effects, op.privateArtifact);
  let requireReview = !!effects?.uncertain;
  let script: Awaited<ReturnType<NonNullable<ShellScope["reviewSource"]>>>;
  if (!boundary) {
    if (effects && scratch?.workspacePaths) {
      const paths = [
        ...new Set(
          [
            ...effects.commands.flatMap((c) => c.args),
            ...effects.redirects.map((r) => r.path),
          ].filter(
            (s) =>
              /^(?:[a-z]:)?\//i.test(s) &&
              s !== "/dev/null" &&
              /^[\p{L}\p{N}_. :@/+-]+$/u.test(s) &&
              !s.split("/").includes(".."),
          ),
        ),
      ];
      if (paths.length && paths.length <= 64) {
        const verified = await scratch
          .workspacePaths(paths)
          .catch((): string[] => []);
        local = paths.filter((path) => verified.includes(path));
        requireReview ||= local.length > 0;
      }
    }
    const invocation = effects?.commands[0];
    const operand = invocation?.args[0];
    if (invocation?.effect === "execute" && operand && scratch?.reviewSource) {
      script = await scratch.reviewSource(operand).catch(() => undefined);
      if (script) requireReview = true;
    }
    const scope = {
      ...scratch,
      reviewedSource: script?.path,
      effects,
      local: new Set(local),
    };
    if (outsideRequest(task, tool, input, operations, scope))
      boundary = "OUTSIDE_REQUEST";
    else if (op.control && excludesControl(task, op.control))
      boundary = "READ_ONLY_REQUEST";
    else {
      const restriction = restrictedChange(
        task,
        tool,
        input,
        operations,
        scope,
      );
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

  const shell = effects && {
    ...reviewEffects(effects),
    ...(script ? { untrustedScript: script } : {}),
    ...(local.length ? { verifiedWorkspaceOperands: local } : {}),
  };
  return { boundary, requireReview, projectInspection, shell };
}
