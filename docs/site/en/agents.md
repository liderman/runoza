---
title: Plans, activity and recovery
sidebar:
  label: Planning and execution
---

To agree on changes in advance, select **Agent mode → Plan mode** beside the message. Use a [conversation](guide:chat/) for ordinary questions or create a [task](guide:schedules/) for scheduled work.

## Approve a plan

1. Select a [workspace](guide:workspace/) with code execution available. If plan mode is missing, check the **Code** feature, folder permission and environment connection.
2. Enable plan mode and state the goal, for example “Find why the test fails. Propose the smallest fix and how to verify it.” The agent can read files, search and inspect available tools. Commands, workspace writes, MCP tool calls and image creation are unavailable during planning.
3. Open the plan. If there is no plan and **Create plan** is available, you can write it yourself. In **Edit plan**, enter a goal up to 2,000 characters long and one to twenty steps of up to 500 characters each. Only one step can be **In progress**. A **Blocked** step requires a reason of up to 1,000 characters. Save changes. If another editor updated the plan, load the saved version and review it again.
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

Open **Last run requests** in conversation information to see which request failed. You can see its status, stop reason, output limit and any token counts reported by the provider. Retries and history compaction count as model calls. They do not consume agent steps, but providers may charge for them. For more than 100 entries, choose **More attempts** to load the next page.

## Check command results

Expand the command in the agent’s reply. Recognized checks use the exit code to report the outcome. Zero means that the command succeeded. Expand the output to check which tests ran, passed or were skipped. If you see **Check not run**, inspect the reason and ask for the check to run separately without filtering failures. For unknown results, inspect the environment first.

## Parallel reads

If an administrator enabled [`RUNOZA_READ_BATCH`](guide:server/), the agent can group up to eight independent reads. Try “Compare the saved results from two calls and look up skills for the report.” Up to three operations run concurrently. Supported reads include saved results, skill and MCP tool searches and MCP schemas. Open **Parallel reads** to check each operation’s timing and status. If one fails, you can ask for that item again.

## Delegate part of the work

Identify independent tasks and the result you need. Try “Ask one subagent to inspect error handling and another to check tests. Combine their findings into a list of gaps.” Expand a helper’s activity to see its assignment, model calls and answer. For a repeatable procedure specify a [skill](guide:skills/). With `run_skill`, the helper receives instructions and file paths from the selected version. It can read references and, in Code mode, copy a script into the workspace. Running it requires the usual permissions.

Delegation depends on [subagent count and depth](guide:assistant/). When the agent works exclusively in native windows or restricts a source review to `read_file`, delegation and parallel reads are unavailable. Additional calls may incur charges. If [read-only research](guide:server/) is enabled, ask a helper to investigate a specific question and cite file paths. The helper can only read and report back to the main agent. Stopping work cancels the entire run. Verify writes and test results separately.

## Revisit large results

When tool output is too large, the agent can save it in a conversation file and read it in parts. Try “Find all occurrences of timeout in the last saved tool result and show surrounding lines.” This avoids calling the service again.

Paths under `runoza-files/` refer to notes and results for this user in this conversation. Each file can be up to 10 MiB. [Assistant settings](guide:assistant/) limit the total size. These files survive compaction, work without a terminal and are deleted with the chat. For scripts, ask to export a file into an existing workspace directory. Normal write permissions apply. If the quota is exhausted, ask the agent to read the result from action history.

## Recover interrupted work

Check the final activity entry first. Dismissing an error preserves the record. After losing connectivity, open the same conversation and let the status refresh. Use the stop button beside the composer to interrupt work intentionally. Completed actions remain in effect.

With the [model journal](guide:server/) enabled, Runóza can resume some interrupted runs from saved results without replaying completed actions. Automatic recovery can be blocked if a partial reply was already shown or the tool schema changed. For incomplete or unknown results, check files, commands and external services before retrying. If the latest reply in this branch hit a time or step limit, **Continue task** sends a fresh request to reuse existing results and complete remaining work. **Generate another answer** requests a new response and may trigger more tool calls.
