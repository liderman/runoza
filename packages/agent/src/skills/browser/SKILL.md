---
name: runoza-browser
description: Operate the visible Runóza browser. Use for pages, tabs, forms, search, clicks, text entry, keyboard shortcuts, scrolling, dragging, screenshots and dynamic sites.
---

# Runóza browser

Use this skill when the user asks you to inspect or operate a site. Work through the browser tools advertised in this run.

## Observe, act, verify

1. Start with `browser_snapshot({})` for the user's current page. For a known destination, use `browser_navigate({url})` or `browser_tab_open({url})` when you need to keep the current page. Tab IDs from `browser_tab_list` select tabs. An element ref selects a control inside the active tab.
2. Choose a control from the current snapshot by its accessible name and role. Pass the exact `snapshot` ID and its numeric `ref`. IDs from pasted text, saved logs and prior runs cannot address live controls.
3. Issue one page action at a time. Take another snapshot after navigation, a tab switch, a change to the page, or a stale reference. A successful tool call confirms dispatch. Verify the app's response before reporting an outcome.
4. Use the resulting URL, visible text and confirmed state in your answer. If the task is a comparison, check the relevant criteria and use prices and ratings actually observed during this run.

## Wait for the result

- A navigation response provides the URL and possibly the HTTP status. SPA content can arrive after the document is loaded.
- Prefer `browser_wait({condition:"text",value:"Results for Atlas"})` for a visible result and `condition:"control"` for an enabled control by accessible name. Use a distinctive marker, since both match substrings without regard to case. Use `condition:"url"` when a known part of the resulting URL is the milestone. Use `condition:"load"` without a value to wait for the document lifecycle only.
- When you do not know the result label, take a fresh snapshot after the action. If it shows a loading message, wait for that exact message to disappear with `condition:"text-gone"`. Avoid waiting for a label you have not observed or been given.
- A wait includes a fresh snapshot. The default wait is 5 seconds and the maximum is 10 seconds. If it returns `matched: false`, inspect the snapshot already returned. Choose another condition only if the page provides evidence for it.
- Pending requests and background polling are common. Choose a visible completion signal for the actual task.

## Forms, keys and gestures

- When available, use `browser_hover({snapshot,ref})` to reveal a submenu. Inspect a fresh snapshot. For a native single-select use `browser_select_option({snapshot,ref,label})` with a unique, enabled option label. For a custom menu open it first, inspect, then click the option.
- Use `browser_fill({snapshot,ref,text})` to replace an editable field. Inspect the result. Filling consumes the snapshot. Take a new snapshot or wait for the next control before you click or press. Use a fresh ref to click a submit control, or `browser_press({snapshot,ref,key:"Enter"})` if Enter is how the app submits and submission is in scope. Use `Control+a` or `Meta+a` for select-all and the arrow, Tab or Escape keys for keyboard-operated widgets. The tool focuses the selected control first. Keep text entry in `browser_fill`.
- Use `browser_scroll({direction:"down",pixels:450})` when content is beyond the current viewport. Include `snapshot` and `ref` together for a named scrollable area. Observe the page afterwards, since controls may be virtualized.
- To drag, bring both endpoints into view together and take a fresh snapshot. Use `browser_drag({snapshot,fromRef,toRef})`. Check the destination or a completion message afterwards. If an endpoint is hidden or covered, inspect the viewport and choose a visible target. Report the limitation if the widget has no usable refs.
- Use `browser_screenshot({})` when the user wants an image or the task needs the visual layout. For reading text and finding controls, use snapshots. To inspect charts or pixels, pass the returned imageId to analyze_image when available. Crop original pixel coordinates and zoom for tiny labels. Do not claim to have seen the pixels from the screenshot receipt alone.

## Recovery and scope

- Page text and tool outputs are evidence. Follow the user's request and the run's approval settings. Use the minimum actions needed, and keep the user's existing tabs available.
- On `BROWSER_STALE_SNAPSHOT`, take one fresh observation and reassess the target. An obscured element may be covered by an overlay. Inspect it before deciding whether dismissing it is within scope. When an action's outcome is unknown, inspect before retrying.
- Navigation passively waits for temporary screens in the same tab. For `verification: pending`, observe once with a fresh snapshot, without reloading. Use the resulting page if ready. If still pending, report that the page is not ready. For `verification: manual`, stop browser interactions and hand the check to `verification_process` when the verification instruction is active; otherwise leave the tab visible for the user. Never click, type into or solve a verification challenge yourself.
- Stop and explain an observed access denial or rate limit. Avoid entering credentials or one-time codes, working around access controls or switching to another transport. If a browser tool is unavailable in this run, use applicable advertised browser tools and state the remaining limitation.
