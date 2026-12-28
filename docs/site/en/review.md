---
title: Automatic action approval
---

In **Approve for me** mode, a separate reviewer model compares proposed actions with the user’s request. For example, when investigating a failure it might approve reading files and leave you to decide whether to run a test with network access.

To select the mode in chat, open the [menu beside the message box](guide:permissions/). The following settings are for system administrators.

## Set up the organization’s reviewer

1. Enable a model that supports strict JSON Schema output in the [model catalog](guide:models/). The reviewer receives the proposed action, a limited history of user requests on the current branch, recent operations and the local workspace name. Browser actions can include details about a page element. Check which provider may receive this data.
2. Open **Settings → Administration → Agent permissions** and select **Enable “Approve for me”**. Choose a primary **Reviewer model**. Each reviewer call uses additional tokens.
3. Keep **Ask me immediately** under **Backup reviewer** or choose another model that supports strict JSON Schema. The backup receives data when the primary fails, times out or returns an incomplete or invalid response. A denial or request for a human decision gets no second review.
4. Choose reasoning effort separately for each model. **Provider default** leaves the choice to the provider. If the list is unavailable, check the levels in model settings. Changing models resets the effort selection.
5. Set the limits, test each reviewer and select **Save**. Users can now choose the mode per conversation. Enabling it in administration does not switch every chat automatically.

| Field | How to choose |
| --- | --- |
| Reviewer calls per run | Leave blank or enter 0 for unlimited calls. Both models share one limit. Setting it to 1 leaves no backup call after the first attempt. |
| Review timeout, seconds | Set 5–120 seconds, default 30 per attempt. If both models are slow, the wait can approach two timeouts. |
| Output tokens per review | Minimum 256, initially 16,000 per attempt including reasoning. Check the model’s own limits. A low cap can truncate the answer or fall below the required reasoning budget. |

## Check quality and usage

Expand **Statistics and reviewer tests**. If a backup is configured, select **Model to test** and repeat for each model. Tests use current form values without saving edits or executing the proposed action.

- Under **Review input**, keep **Five synthetic examples** and select **Run examples**. This sends up to five real requests to the provider without chat data. Inspect the score, reasons and latency. Investigate unexpected approvals even if the other examples passed.
- To investigate a particular decision, select a recent action and choose **Send for another review**. Up to 40 recent reviews from your private chats over seven days are available. The model receives a bounded original request, action parameters and any available element description. Only part of the history is replayed, so results may differ.
- Choose **Refresh statistics** to see organization-wide decisions for seven days. Compare rule approvals, reviewer approvals, human decisions, second reviews and unresolved escalations. Mean latency and provider-reported tokens help estimate wait time and usage.

## What users see

[Blocks, workspace trust and saved permissions](guide:permissions/) apply first. The reviewer can assess file operations, browser navigation, supported MCP calls and entire commands including pipelines and inline scripts. An approval for workspace inspection can sometimes cover subsequent listing, searching and reading of ordinary files for the same request. Writes and commands require separate decisions.

Protected paths and local stdio MCP servers with secret environment references require manual review. If the reviewer did not approve, the check failed or the call limit was reached, open **Why approval is needed** and **Action parameters and details**. You can also select **Review myself** while the reviewer is working.

If you see `EXECUTION_TIMEOUT`, the tool itself timed out. Check whether it changed files or an external service before trying again. The reviewer timeout does not control tool execution.

To disable this mode, clear the checkbox in administration and save. Conversations that used the reviewer revert to asking the user for actions that require review.
