---
title: Scheduled tasks
---

A task runs a saved prompt in the background. For example, summarize the week’s decisions in a project chat every Friday at 17:00. Start with a manual run to verify sources, access and the result destination.

An administrator enables **Scheduled tasks** and **Chat** under **Administration → Available features**. Commands also require **Code**. If **Create task** is unavailable, check that at least one [model](guide:models/) is enabled. Both the server and the background worker must be running.

## Create a task

Open **Tasks → Create task**. The editor has four steps. Select a step’s title or number to revisit it.

### 1. Task

- **Name** accepts up to 100 characters. You can search by this name, which also becomes the title of new result conversations.
- **What to do** accepts a prompt of up to 32,000 characters. Specify the source, period and output. For example, “From messages in this chat over the last seven days, list decisions, owners and open questions. Flag missing information. Leave external systems unchanged.”
- The **Model** and provider are saved with the task. If the model becomes unavailable, choose another one.
- The default **Tools** setting is **No workspace commands**. Enabled HTTP MCP connections remain available. For commands, choose **Commands on the Runóza server** or select a chat with a local folder in the next step.
- **Extensions** shows available [skills](guide:skills/) and [MCP connections](guide:extensions/). Choose the destination in step 2 before reviewing this list. Pinning takes effect immediately for your account in an existing chat or in your personal preferences for a new chat. Discarding task edits keeps the pins. Manual-only skills and interactive MCP forms are unavailable in tasks.

### 2. Place

For a summary of chat messages, choose an **existing conversation**. Each run continues its history in the same workspace. For independent reports, select a **new chat** inside or outside a project. Each run creates a separate chat. Project destinations require write access. Check who can see the result in the [project](guide:projects/).

For a local folder, first select it under **Work in** in a [desktop app](guide:desktop/) conversation. Choose that conversation in the task. This automatically enables commands on the selected device. If you then choose a conversation without a local folder, commands stay enabled and run on the server. Return to step 1 to turn them off. Turning commands off resets approval to **Ask me**. The device must be online with the same folder available. A server task can run while the browser is closed.

For commands, choose the [action approval mode](guide:permissions/). Changing the chat mode has no effect on the saved task mode.

| Mode | Behavior |
| --- | --- |
| Ask me | The task waits for you in the chat when a decision is needed. Saved rules apply. |
| Approve for me | Available with a configured [reviewer](guide:review/). If the reviewer asks for a decision, you respond in the chat. If an administrator disables the reviewer, switch the task to **Ask me** before its next run. Otherwise the task fails validation. |
| Full access | Once explicitly selected, eligible actions can run automatically on every task run. Project, tool and device restrictions still apply. |

**Mark new results in Runóza** is on by default. Only you see the count of new successes and failures. Opening the history clears it. Turning it off keeps the results in history.

### 3. Timing

Leave **Manual only** selected for the trial. When ready, choose **Edit** and set a frequency.

| Frequency | What to set |
| --- | --- |
| Hourly | Minute from 00 to 59. A value of 15 means 09:15, 10:15 and so on. |
| Daily | Hour from 00 to 23 and minute. |
| Weekly | Weekday, hour and minute. For the example, select Friday, 17 and 00. |

Check **Timezone** and **Next run**. The initial setting comes from your device. It stays the same when you travel or change language. When clocks change, nonexistent local times are skipped and repeated times run once.

### 4. Rules

Leave **Maximum runs** empty for no limit or enter 1–10,000. The lifetime total includes running, completed, failed and cancelled runs, including manual starts and retries. Pending and skipped runs do not count. Editing keeps the total. If the limit is reached, raise or remove it and resume the schedule.

**Stop the schedule after a failure** is off by default. Turning it on pauses the schedule and cancels pending runs after an error. Skipped runs do not count as failures.

Under **If a run is delayed**, choose a policy for each situation.

| Situation | Default | Alternative |
| --- | --- | --- |
| A run is over two minutes late, for example after server downtime | Run once on recovery | Skip until the next occurrence |
| A previous run of this task or a run in the target chat is active | Keep one pending run and skip further overlaps | Skip the new run |
| Device offline | Wait for reconnection | Skip this run. Commands never switch to the server |

**Maximum wait** accepts 1–1,440 minutes and defaults to 60. This limits the wait before work begins when a chat is busy, request capacity is exhausted or a device is offline. The run fails when the wait expires. [Assistant limits](guide:assistant/) govern execution time.

The [message queue](guide:chat/) is separate. If the chat has no active run but still has messages waiting in an unpaused queue, the task can fail with `QUEUE_PENDING`. Resolve any messages that need attention and let the queue finish before retrying.

Review the **Work plan** and select **Save**.

## Verify the result and manage runs

1. Find the task by name and select **Run**. Another manual run is unavailable while one is pending or active.
2. Open **History → Open conversation**. Review the answer and sources. If the run is waiting for approval, respond in the chat.
3. For automatic execution, select **Edit**, choose a frequency, save and verify the next date. If the schedule is paused, also select **Resume**.

Only your own tasks appear, up to 100 per user. History shows the last 100 runs of each task. **Pause** prevents future scheduled starts and still allows manual runs. Pausing or saving edits cancels pending runs. A run already in progress keeps its previous settings. Use **History → Stop** to stop active work or cancel a pending run. Cancelled runs count toward the limit even if work had not started.

Choose **Retry** for failed, cancelled or skipped runs. Retries use current settings. Check for changes in external systems before repeating actions. If the conversation workspace changed, check the folder in the chat. In the task editor, temporarily select a new chat, then reselect your conversation. Check the execution location and save.
