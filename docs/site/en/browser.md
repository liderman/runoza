---
title: Web and desktop tools
sidebar:
  label: Search, browser and windows
---

The chat’s web search and page reader require a search provider. You can use them in the web and desktop apps. To share a page with the agent and work in the same tab, open the embedded browser in the [desktop app](guide:desktop/). On Mac, you can also share individual app windows.

## Web search

As a system administrator, open **Settings → Administration → Web search**. New runs use the updated list of connections for the organization. Each call checks that the connection is still enabled and uses the current key.

1. Choose **Add provider**. Select the available service, Exa, and enter a unique name up to 60 characters. Names are case-insensitive. The agent distinguishes connections by name. Switching services requires a separate connection.
2. Paste the search service API key. Select **Test connection**. This searches for “Open source software” and may consume credits. Testing leaves changes unsaved.
3. Keep **Available to agent** checked. Select **Use by default** to route queries here when no provider is specified. Choose **Save**.
4. In a new chat, ask “Find the official PostgreSQL documentation on backups, read the page and link to it.” Check the source and open the link. Search queries are limited to 400 characters. The reader can open only results found during the current run, through the connection that found them. To open another URL, use the embedded browser. The provider receives search terms and page URLs. Keep private details out of both.

**To change a connection**, choose **Edit**. Leave the key blank to test or save with the previous key. A new key replaces it after saving. If the provider rejects queries, check the key, remaining credits and [search and read limits](guide:assistant/).

**To change the default**, select **Use by default** on another enabled connection and save it. If you disable or remove the current default, Runóza picks the oldest remaining enabled connection. Disabling all connections turns off search. Disabling preserves the key. Confirming **Delete** removes the connection and its key.

## Browse together

For the agent to use the browser, enable **Code** for the organization and send a new request outside **Plan mode**. The agent can open a page itself. To choose the starting page yourself, follow these steps.

1. In a desktop chat you can edit, select the globe icon **Embedded browser** in the header. Enter an HTTP or HTTPS address without embedded credentials. Runóza adds `https://` when you omit the scheme. Choose **Go** or press Enter.
2. Ask the agent to find a section on the page, compare two tabs or fill in a sample form. It shares the same tabs and follows the [approval mode](guide:permissions/). Page text and controls may reach the model. For screenshot analysis, configure [image analysis](guide:images/).
3. Use Back, Forward, Reload and the tab strip. You can have up to 12 tabs. Downloads, pop-ups and site permission requests are blocked. To use the system browser instead, check the address field and choose **Open in system browser**. You may need to sign in separately.
4. **Close active tab** closes one page. Choose **Close browser** or change conversations to end the session. This clears the tabs and temporary site data. Save any addresses you need first.

HTTP 403 means the site denied access. Check whether you have access to the material. HTTP 429 means the site is rate limiting requests. Try again later.

## CAPTCHA

Under **Settings → Administration → Browser**, the system administrator sets the initial **CAPTCHA bypass** switch position for all users on the server. It starts off on a new installation. For **CAPTCHA model**, choose an enabled organization [chat model](guide:models/) or **No model · ask the user directly**. Select **Save**. If the previous model is unavailable, replace it or choose the no-model option.

In the embedded browser, users can override the switch for an individual tab. Turning off the default still allows users to turn it on. To always ask for human assistance in your organization, select the no-model option. When the switch is on and a model is configured, the main agent pauses during the check. A separate helper receives a description of the task and check. It may also access tab details and image analysis results. The main agent continues the task after the check.

If the switch is off, no model is configured or a site requires a person, complete the check in the tab yourself and reply “Done” in the same conversation.

![Browser settings showing a dedicated CAPTCHA model](/browser-en.webp)

## Computer Use

To share an app window, enable **Code** and send a new request outside **Plan mode**. On macOS 14 or later, select the monitor icon **Computer use** in the chat or wait for an access request. For detailed instructions, follow [Share windows on Mac](guide:desktop/#share-windows-on-mac). It covers system permissions, app selection, visual access and resuming after restart. To stop sharing immediately, press **Command + Shift + period**.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md#embedded-browser)
