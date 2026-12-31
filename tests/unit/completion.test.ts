import { completion as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { InspectionHistory } from "../../packages/agent/src/loop-guard.ts";
import { buildAgentPrompt } from "../../packages/agent/src/prompt.ts";
import { projectGuidance } from "../../packages/agent/src/project-instructions.ts";

test("the runtime uses the same workspace instructions across domains and languages", () => {
  const config = {
    code: true,
    target: "server" as const,
    structuredTools: true,
    instructions: "Local convention",
  };
  const base = buildAgentPrompt(config);
  for (const request of [
    "Implement a regression test for a repository bug",
    ruFixture.fixPunctuation,
    "Compare two CSV files",
    "Do not touch source files",
    "Fix the event in my calendar",
    "Check my notes without running commands",
  ]) {
    const built = buildAgentPrompt({ ...config, request });
    assert.equal(built.text, base.text);
    assert.match(built.text, /Local convention/);
    assert.doesNotMatch(
      buildAgentPrompt({ ...config, request, browserSkill: false }).text,
      /desktop app|for live interaction/i,
    );
    assert.doesNotMatch(
      built.text,
      /(?:ask|get|request)[^.]{0,40}\b(?:permission|approval)\b/i,
    );
    assert.doesNotMatch(
      built.text + projectGuidance,
      /\btests?\b|\btest suite\b|checkLabel|package check|regression|remove the .*filter/i,
    );
    assert.doesNotMatch(
      buildAgentPrompt({ ...config, request, structuredTools: false }).text,
      /edit_file/,
    );
  }
  assert.match(
    buildAgentPrompt({ ...config, browserSkill: true }).text,
    /browser_snapshot/,
  );
});
test("the user and project can specify their own checks without implicit additions", () => {
  const instructions = "Run only the tests specified by the user.";
  for (const planning of [true, false]) {
    const p = buildAgentPrompt({
      code: true,
      target: "desktop",
      planning,
      instructions,
    });
    assert.equal(p.text.split(instructions).length, 2);
    assert.doesNotMatch(
      p.text.replace(instructions, ""),
      /\btests?\b|regression|package check/i,
    );
  }
});
test("a dispatched shell operation may change files regardless of executable name", () => {
  const history = new InspectionHistory();
  history.observe("v1", "a");
  history.advance("execute", false);
  assert.equal(history.observe("v1", "a"), "refocus");
  history.advance("execute", true);
  assert.equal(history.observe("v1", "a"), undefined);
  history.advance("edit_file", true);
  assert.equal(history.observe("v1", "a"), undefined);
});
