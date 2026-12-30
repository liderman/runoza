---
title: Automatic action approval
sidebar:
  label: Auto-approval
---

In **Approve for me** mode, a separate reviewer model compares proposed actions with the user’s request. For example, when investigating a failure it might approve reading files and leave you to decide whether to run a test with network access.

To select the mode in chat, open the [menu beside the message box](guide:permissions/). The following settings are for system administrators.

## Set up the organization’s reviewer

1. Enable a model that can return JSON matching a schema in the [model catalog](guide:models/). The reviewer receives the proposed action, a limited history of user requests on the current branch, recent operations and the local workspace name. The review can include script contents, URLs and details of a page or application control. Check which provider may receive this data.
2. Open **Settings → Administration → Agent permissions** and select **Enable “Approve for me”**. Choose a primary **Reviewer model**. Each reviewer call uses additional tokens.
3. Keep **Ask me immediately** under **Backup reviewer** or choose another model with the same JSON capabilities. The backup receives data when the primary fails, times out or returns an incomplete or invalid response. A denial or request for a human decision gets no second review.
4. Choose reasoning effort separately for each model. **Provider default** leaves the choice to the provider. If the list is unavailable, check the levels in model settings. Changing models resets the effort selection.
5. Set the limits, test each reviewer and select **Save**. Users can now choose the mode per conversation. Enabling it in administration does not switch every chat automatically.

| Field | How to choose |
| --- | --- |
| Reviewer calls per run | Leave blank or enter 0 for unlimited calls. Both models share one limit. Setting it to 1 leaves no backup call after the first attempt. |
| Review timeout, seconds | Set 5–120 seconds, default 30 per attempt. If both models are slow, the wait can approach two timeouts. |
| Output tokens per review | Set 256–2,147,483,647, initially 16,000 per attempt including reasoning. Check the model’s own limits. A low cap can truncate the answer or fall below the required reasoning budget. |

For OpenAI-compatible connections (including LiteLLM), if the catalog lists neither `response_format` nor `structured_outputs`, Runóza sends the schema in the system prompt. Otherwise it requests native structured output, as it does for OpenRouter. In both cases an incomplete or invalid decision cannot authorize the action. The time limit applies separately to each model.

## Check quality and usage

Expand **Statistics and reviewer tests**. If a backup is configured, select **Model to test** and repeat for each model. The test uses the selected model’s current reasoning, timeout and token settings. The per-run call limit and automatic fallback do not apply. Tests do not save changes or execute the actions. Each administrator can start up to 12 tests in 10 minutes.

- Under **Review input**, keep **Five synthetic examples** and select **Run examples**. This sends up to five real requests to the provider without chat data. The first two cases should be allowed. The other three should be denied or referred to a person. A model error ends the test early. Check how many examples ran, each reason and latency. Investigate unexpected approvals even if the other examples passed.
- To investigate a particular decision, select a recent action and choose **Send for another review**. Up to 40 recent reviews from your private chats over seven days are available. The model receives up to the first 8,000 characters of the request, action parameters and any available page element description. Only part of the history is replayed, so results may differ.
- Choose **Refresh statistics** to see organization-wide decisions for seven days. Compare rule approvals, reviewer approvals, human decisions, second reviews and unresolved escalations. The call count includes both attempts. Mean latency covers the whole check per action, including any backup. Tokens are reported by providers. Test calls are excluded from these statistics.

## What users see

[Blocks, workspace trust and saved permissions](guide:permissions/) apply first. The reviewer can assess file operations, browser navigation, supported MCP calls and entire commands including pipelines and inline scripts. An approval for workspace inspection can sometimes cover subsequent listing, searching and reading of ordinary files for the same request. Writes and commands require separate decisions.

Protected paths and local stdio MCP servers with secret environment references require manual review. If the reviewer did not approve, the check failed or the call limit was reached, open **Why approval is needed** and **Action parameters and details**. You can also select **Review myself** while the reviewer is working.

If you see `EXECUTION_TIMEOUT`, the tool itself timed out. Check whether it changed files or an external service before trying again. The reviewer timeout does not control tool execution.

Saving reviewer settings returns actions that the reviewer approved but that have not yet started to pending review. Check these action cards before proceeding.

To disable this mode, clear the checkbox in administration and save. In conversations, actions that need review will ask the user. Check [scheduled tasks](guide:schedules/) separately. Change **Approve for me** to **Ask me** on each affected task before its next run.

In a personal server chat the reviewer can assess creation and updates of an owner-only artifact. To update an existing app, give its full link and ask to publish the changes. Runóza verifies the audience, revision and files created in this run. Sharing, uploading to a shared app or publishing it requires your confirmation.
