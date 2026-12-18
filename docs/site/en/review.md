---
title: Automatic action approval
---

Suppose you ask an agent to investigate a failing test. It wants to read files, check the runtime and run the test. In **Approve for me** mode, a separate model reviews actions against your request. You still decide the tricky cases.

## Choose a reviewer

1. Enable a reviewer in the [model catalog](guide:models/). It receives task and action details. For private projects, check where that information will go.
2. Open **Agent permissions** and enable “Approve for me”. Select a primary reviewer and optionally a backup. Both must support native strict JSON Schema output.
3. Choose a reasoning level for each reviewer. With “Provider default”, Runóza omits reasoning parameters from the request.
4. Set a timeout of 5 to 120 seconds and an output limit per attempt. New settings default to 16,000 tokens including reasoning. You can raise or lower the limit. Both reviewers count toward the same review budget per run. Leave the call limit empty or set it to 0 for unlimited calls.
5. Test each model with the examples in the statistics section. Select the approval mode in the conversation.

The backup receives action details only if the primary check fails, times out or returns an incomplete or invalid response. A denial or a request for human input is final for automatic review.

## How decisions work

Saved rules apply first. A reviewer can assess file operations, browser navigation, supported MCP calls and entire shell commands, including pipelines and inline scripts.

High risk, unresolved uncertainty, a failed review or an exhausted review budget hands the decision back to you. Protected paths require manual review. In Full access mode Runóza skips confirmations and MCP forms. Saved blocks, project access and device permissions still apply. If the operation requires additional access, the agent receives an error and can continue.

A tool execution timeout returns `EXECUTION_TIMEOUT` to the agent. The effects of the operation may be unknown. Runóza evaluates subsequent calls independently under the selected mode.

For a first test, select a [test folder](guide:workspace/) and ask the agent to find the test command without editing files. Read the proposed action before confirming. Local commands run with your operating system permissions.
