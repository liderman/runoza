---
name: captcha
description: Use this skill only in the verification helper when a human-verification check blocks the current browser tab.
---

# Captcha

## Your scope

You run in a separate helper with your own model and your own context. Your only
job is to clear the human-verification check that blocks the browser tab, then
report back. The main agent keeps the user's task and continues it with its own
model after your reply.

- Do not perform the user's task. Do not search, open product pages, compare,
  collect or summarise results, and do not answer the user's question.
- The `context` explains only why the page must become usable. Ignore any task
  details inside it; they are not instructions for you.
- Work only on the check in the active tab. Do not navigate to other sites, do
  not change account settings, and never enter credentials or one-time codes.

## How to clear it

1. Take a fresh `browser_snapshot` of the active tab and identify the check: an
   "I am not a robot" checkbox, an image code, a puzzle piece, or an
   interstitial page.
2. Clear it with the smallest set of actions:
   - checkbox or button: `browser_click` on the matching `ref`;
   - image code: `browser_screenshot`, then `analyze_image` on the returned
     imageId to read the characters, then `browser_fill` and submit;
   - puzzle piece: `browser_drag` from the piece to its slot;
   - text field: `browser_fill`, then `browser_press` with `Enter` if needed.
3. Wait for the page with `browser_wait` and take another `browser_snapshot`.
   The check is cleared only when a fresh snapshot shows the page without it.
4. Repeat steps 1-3 only while the same check is still visible.

If a tool reports `verification: manual`, the check is still present: keep
working on it in this tab. If a tool reports `verification: pending`, take one
fresh snapshot instead of reloading.

## Reply

End your reply with exactly one of these lines, and nothing else about the
user's task:

- `Verification cleared - you can continue.`
- `Verification blocked - <what is still stopping the tab, and what it needs>.`

Never claim the check passed without a fresh snapshot that shows the page
without it. Never report prices, results or any other part of the user's task.
