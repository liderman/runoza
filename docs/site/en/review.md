---
title: Automatic action approval
---

Suppose you ask an agent to investigate a failing test. It wants to read files, check the runtime and run the test. In **Approve for me** mode, a separate model reviews actions against your request. You still decide the tricky cases.

## Choose a reviewer

1. Enable a reviewer in the [model catalog](guide:models/). It receives task and action details. For private projects, check where that information will go.
2. Open **Agent permissions** and enable “Approve for me”. Pick a primary reviewer and optionally a second one. If the first is unsure and risk is low enough, the second can evaluate the action with extra evidence.
3. Set the number of reviews per run, a timeout of 5 to 120 seconds and an output token limit. Both reviewers count toward the call limit. Leave the call limit empty or set it to 0 for unlimited calls.
4. Use the statistics and tests section to try the configuration. Each user opts into the mode per conversation.

![Two local reviewers and limits for action checks](/review-en.webp)

## How decisions work

Saved rules apply first. A reviewer can assess file operations, browser navigation, supported MCP calls and entire shell commands, including pipelines and inline scripts.

High risk, unresolved uncertainty, a timeout or an exhausted review budget hands the decision back to you. Protected paths require manual review. Full access is a separate mode that skips routine confirmations.

For a first test, select a [test folder](guide:workspace/) and ask the agent to find the test command without editing files. Read the proposed action before confirming. Local commands run with your operating system permissions.
