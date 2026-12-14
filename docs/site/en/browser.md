---
title: Web and desktop tools
---

For web search, the administrator configures and enables a search provider. Ask for sources in a new chat. Queries and selected URLs go to that provider.

## Browse together

Open the browser panel in the desktop conversation header. Ask the agent to read the current page or follow a link. Closing the panel or changing conversations clears the tabs. For visual analysis the administrator must configure an image-capable model. Screenshot data can reach that provider.

## CAPTCHA

In browser settings, choose a dedicated CAPTCHA model from the [enabled models](guide:models/). It handles the check while your main model stays in charge of the conversation. If a site requires a person, complete the check in the embedded tab and tell the agent to continue.

![Browser settings showing a dedicated CAPTCHA model](/browser-en.webp)

## Computer Use

On macOS 14 or newer, use the monitor icon to select windows. Start with read-only access. Enable control for clicks and typing, or visual access for window images. The local permission dialog identifies the app. Use **Command + Shift + Period** to revoke access. Switching conversations, locking the screen or reaching the inactivity timeout ends sharing.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md#embedded-browser)
