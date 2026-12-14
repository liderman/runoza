import { readFile } from "node:fs/promises";
import { secretBox } from "@runoza/auth";
import { type Database, sql } from "@runoza/db";
import { generate, type GenerationHooks } from "@runoza/providers";

type Handoff = {
  verification: "manual";
  message: string;
  skill?: "captcha";
  model?: string;
  status: "disabled" | "unavailable" | "requested" | "fallback";
};
type Usage = { input: number; output: number; totalTokens: number };

export function manualCheck(
  value: unknown,
): value is { verification: "manual"; captchaEnabled?: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    "verification" in value &&
    value.verification === "manual"
  );
}

// Bind a short confirmation to the immediately preceding handoff and
// the same desktop session. "Done" alone is never permission to browse.
export async function resumesCaptcha(
  db: Database,
  runId: string,
  request: string,
) {
  if (
    !/^(?:готово|прош[её]л|прошла|done|completed)[.! ]*$/iu.test(request.trim())
  )
    return false;
  const previous = await sql`SELECT 1 FROM chat_runs r
    JOIN messages u ON u.id=r.user_message_id
    JOIN chat_runs prev ON prev.assistant_message_id=u.parent_id AND prev.conversation_id=r.conversation_id
      AND prev.owner_id=r.owner_id AND prev.browser_device_id=r.browser_device_id AND prev.browser_grant_id=r.browser_grant_id
    JOIN code_actions a ON a.run_id=prev.id AND left(a.tool,8)='browser_' AND a.status='completed'
    WHERE r.id=${runId}::uuid AND prev.status='completed'
      AND CASE WHEN a.output IS JSON OBJECT THEN a.output::jsonb->>'verification' END='manual' LIMIT 1`.execute(
    db,
  );
  return !!previous.rows.length;
}

// Deliberately isolated from the parent agent. No inherited model, history,
// web content, tools, user-installed skill lookup or further delegation.
export async function captchaHandoff(
  db: Database,
  org: string,
  override: unknown,
  ru: boolean,
  key: string,
  signal: AbortSignal,
  generation: GenerationHooks,
  account: (usage: Usage | null) => void,
): Promise<Handoff> {
  const fallback = ru
    ? "Пройдите CAPTCHA вручную в открытой вкладке."
    : "Please complete the CAPTCHA manually in the open tab.";
  const resume = ru
    ? "Когда закончите, напишите «Готово», и я заново проверю страницу."
    : "Reply “Done” when finished and I’ll check the page again.";
  const result: Handoff = {
    verification: "manual",
    message: fallback + " " + resume,
    status: "disabled",
  };
  if (override === false) return result;
  const config = (
    await sql<{
      enabled: boolean;
      id: string | null;
      model: string | null;
      kind: string;
      base_url: string;
      secret_ciphertext: string;
    }>`
    SELECT s.captcha_bypass_enabled AS enabled,p.id,p.kind,p.base_url,p.secret_ciphertext,m.id AS model
    FROM browser_settings s
    LEFT JOIN browser_captcha_models b ON b.organization_id=${org}::uuid
    LEFT JOIN provider_connections p ON p.id=b.provider_id AND p.organization_id=b.organization_id AND p.enabled
    LEFT JOIN provider_models m ON m.provider_id=p.id AND m.id=b.model AND m.enabled
    WHERE s.id=1`.execute(db)
  ).rows[0];
  if (override !== true && !config?.enabled) return result;
  if (!config?.id || !config.model || !key)
    return { ...result, status: "unavailable" };
  result.skill = "captcha";
  result.model = config.model;
  result.status = "fallback";
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  try {
    const skill = await readFile(
      new URL("./skills/captcha/SKILL.md", import.meta.url),
      "utf8",
    );
    const connection = {
      kind: config.kind,
      base_url: config.base_url,
      key: secretBox(key).open(
        config.secret_ciphertext,
        "provider:" + config.id,
      ),
    };
    let request = "";
    for await (const event of generate(
      connection,
      config.model,
      [{ role: "user", content: skill }],
      deadline,
      "You are the captcha handoff subagent. Apply the bundled skill. Write one plain sentence in " +
        (ru ? "Russian" : "English") +
        " asking the user to complete CAPTCHA manually in the open browser tab. Include the word CAPTCHA. Do not diagnose the cause, ask for credentials, offer instructions or claim success.",
      { max_tokens: 512 },
      undefined,
      undefined,
      {
        signal: deadline,
        recover: false,
        hooks: {
          ...generation,
          finish: async (id, attempt) => {
            await generation.finish(id, attempt);
            account(attempt.usage);
          },
        },
      },
    )) {
      if (event.type === "delta") request += event.text;
    }
    request = request.trim();
    if (
      /^[\p{L} ,.!?—-]{12,240}$/u.test(request) &&
      /captcha/i.test(request) &&
      (ru
        ? /пройдите|выполните|завершите/i
        : /please (?:complete|finish|solve)/i
      ).test(request)
    ) {
      result.message = request + " " + resume;
      result.status = "requested";
    }
  } catch {
    // No retry on a different model. The user can always take over directly.
    signal.throwIfAborted();
  }
  return result;
}
