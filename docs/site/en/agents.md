---
title: Plans, activity and recovery
---

To agree on changes in advance, select **Agent mode → Plan mode** beside the message. Use a [conversation](guide:chat/) for ordinary questions or create a [task](guide:schedules/) for scheduled work.

## Approve a plan

1. Select a [workspace](guide:workspace/) with code execution available. If plan mode is missing, check the **Code** feature, folder permission and environment connection.
2. Enable plan mode and state the goal, for example “Find why the test fails. Propose the smallest fix and how to verify it.” The agent can read files, search and inspect available tools. Commands, workspace writes, MCP tool calls and image creation are unavailable during planning.
3. Open the plan. Choose **Edit plan** to refine the goal and one to twenty steps. Only one step can be **In progress**. A **Blocked** step requires a reason. Save changes. If another editor updated the plan, load the saved version and review it again.
4. Check the [approval mode](guide:permissions/) and choose **Approve and start**. Saving changes alone does not start execution. Request a new plan if the branch or workspace changed. Expand the steps during the run to follow progress.

## Read the activity

Check the conversation status in the sidebar. Expand details below a message for tool calls, arguments, results and any reasoning the provider returned. Elapsed time can include waiting. If you scroll up, choose **Latest messages** to resume following the reply.

| Status | What to do |
| --- | --- |
| Queued | Check the [conversation queue](guide:chat/) for a pause and the concurrent run limit in [Assistant](guide:assistant/). |
| Awaiting approval | Check the proposed action and parameters. Allow or decline it. You can explain a refusal. |
| Needs your input | Respond in the tool form or decline. A regular message may be queued while the tool waits. |
| Waiting for device | Reconnect the same computer and check the folder grant. For local tasks check the offline policy too. |
| Action completed | Read the output. Check a command’s exit code or inspect [file changes](guide:workspace/). Ask the agent to verify the result if needed. |

## Delegate part of the work

Identify independent tasks and the result you need. Try “Ask one subagent to inspect error handling and another to check tests. Combine their findings into a list of gaps.” Expand a helper’s activity to see its assignment, model calls and answer. For a repeatable procedure specify a [skill](guide:skills/).

Delegation depends on [subagent count and depth](guide:assistant/). Additional calls may incur charges. If [read-only research](guide:server/) is enabled, open **Researchers** to see status, read reports or stop active research. Verify writes and test results separately.

## Revisit large results

When tool output is too large, the agent can save it in a conversation file and read it in parts. Try “Find all occurrences of timeout in the last saved tool result and show surrounding lines.” This avoids calling the service again.

Paths under `runoza-files/` refer to notes and results for this user in this conversation. These survive compaction, work without a terminal and are deleted with the chat. For scripts, ask to export a file into an existing workspace directory. Normal write permissions apply. If the quota is exhausted, ask the agent to read the result from action history.

## Recover interrupted work

Check the final activity entry first. Dismissing an error preserves the record. After losing connectivity, open the same conversation and let the status refresh. Use the stop button beside the composer to interrupt work intentionally. Completed actions remain in effect.

With the [model journal](guide:server/) enabled, open **Recovery boundary**. Runóza can resume with saved results without replaying actions. For incomplete or unknown results, check files, commands and external services before retrying. When offered, **Continue task** sends a fresh request to reuse existing results and complete remaining work. **Generate another answer** requests a new response and may trigger more tool calls.
