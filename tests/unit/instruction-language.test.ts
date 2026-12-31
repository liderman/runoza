import test from "node:test";
import assert from "node:assert/strict";
import { checkInstructionLanguage } from "../tool-contract.ts";
import { completion as ruFixture } from "./ru-locales.ts";
import { AGENT_SYSTEM_PROMPT } from "../../packages/agent/src/index.ts";
import { buildAgentPrompt } from "../../packages/agent/src/prompt.ts";
import { teamInstructions } from "../../packages/agent/src/delegation.ts";
import {
  deviceInstructions,
  deviceScope,
} from "../../packages/agent/src/device-scope.ts";
import {
  RESEARCH_PROMPT,
  RESEARCH_PARENT_PROMPT,
} from "../../packages/agent/src/research.ts";
import {
  readCaptchaSkill,
  VERIFICATION_PROMPT,
} from "../../packages/agent/src/captcha.ts";
import {
  arbiterPrompt,
  inspectionScopePrompt,
  computerReviewPrompt,
} from "../../packages/permissions/src/policy.ts";
import { reviewPrompt } from "../../packages/permissions/src/output.ts";
import { publicationProperties } from "@runoza/contracts";

test("first-party instructions stay in English regardless of the request language", async () => {
  const request = ruFixture.fixPunctuation;
  for (const target of ["desktop", "server"] as const) {
    for (const planning of [false, true]) {
      const config = {
        code: true,
        request,
        planning,
        target,
        instructions: "",
        browserSkill: true,
      };
      checkInstructionLanguage(buildAgentPrompt(config).text, target);
      // An instruction supplied by the user belongs to the user.
      assert.ok(
        buildAgentPrompt({ ...config, instructions: request }).text.includes(
          request,
        ),
      );
    }
  }
  const access = deviceScope("Inspect this Mac window", true, {
    grant: "fixture",
    control: true,
  });
  for (const [label, text] of Object.entries({
    legacy: AGENT_SYSTEM_PROMPT,
    parent: teamInstructions(true, true),
    child: teamInstructions(true, true, true),
    desktop: await deviceInstructions(access),
    verification: VERIFICATION_PROMPT,
    verificationSkill: await readCaptchaSkill(),
    research: RESEARCH_PROMPT,
    researchParent: RESEARCH_PARENT_PROMPT,
    publication: JSON.stringify(publicationProperties),
    review: reviewPrompt(arbiterPrompt, {}),
    inspection: reviewPrompt(arbiterPrompt + inspectionScopePrompt, {}, true),
    computer: reviewPrompt(computerReviewPrompt, {}),
  })) {
    assert.ok(text.length, label);
    checkInstructionLanguage(text, label);
  }
});
