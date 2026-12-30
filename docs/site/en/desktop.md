---
title: Desktop app
---

First [start the server](guide:install/). Runóza Desktop connects to that installation and opens your conversations and models. The app supports local folders, the [embedded browser](guide:browser/) and, on Mac, native app windows.

## Choose a build

Choose the same tag as your server on [GitHub Releases](https://github.com/liderman/runoza/releases). Download the archive for your operating system and CPU. Choose **arm64** on Apple Silicon and **x64** on Intel Macs. Windows and Linux also offer x64 and arm64.

Before extracting, replace the example archive name in the command below and compare the result with that file’s entry in `SHA256SUMS.txt` from the same release.

| Platform | Check the archive | Start after extracting |
| --- | --- | --- |
| macOS | `shasum -a 256 archive.zip` | Move Runóza.app to Applications and open it |
| Windows | `Get-FileHash archive.zip` | Open `runoza.exe` |
| Linux | `sha256sum archive.tar.gz` | Run `./runoza` in a desktop environment with GTK and NSS |

If the checksums differ, do not launch the file. The bundles lack production signing, macOS notarization and automatic updates. Use the web version if your OS blocks the client. Close the app before replacing files during an [upgrade](guide:upgrades/).

**Why might macOS ask for a password?** Runóza encrypts the connection and folder permissions in a local profile. Electron uses the [macOS Keychain](https://www.electronjs.org/docs/latest/api/safe-storage) to open it. Current builds lack a persistent developer signature, so macOS may ask again after you replace the app. Check the source of the build and the app name in the system dialog. Never send your Mac password in a chat or enter it on a website.

## Pair the device

Select the current language to change it on the connection screen. This computer remembers the selection. **Switch theme** saves the theme for this screen on the computer. After sign-in the workspace has its own language and theme settings.

1. Enter your server’s exact `PUBLIC_ORIGIN` without a path. Standard local Compose uses `http://127.0.0.1:3000`. Check the port even if the address is prefilled. Remote servers require HTTPS.
2. Choose **Sign in through browser**. Sign in to the intended account in the browser and compare its code with the desktop window. Only approve a connection you initiated when both codes match. Select **Connect device** and return to the app. A code lasts five minutes. Start again if it expires.
3. Open **Settings → Account → Desktop devices**. Find your computer in the list. **Online** means the app contacted the server in the last 15 seconds. If it shows **Offline**, check connectivity, open the app on that computer and reopen the device list to refresh.

If the connection cannot be saved, check that the OS key store is available. To switch servers, finish local work and choose **Runóza → Change Server or Connect**. This stops local execution and clears the app’s current connection. Revoke the old device separately on the original server. A new pairing gets a new device ID, even on the same computer.

## Choose a workspace folder

Before the first request in a new conversation, open **Work in → Local · choose folder…**. Choose a test folder and confirm **Allow for this folder**. If the choice is missing, check that you are in the desktop app, can edit the project and have both **Chat** and **Code** enabled by the administrator. After the first run, start a new conversation to change folders or switch to the server.

Ask the agent to list the files without making changes. Check the folder name and any [approval request](guide:permissions/). Execution stays on that computer. For local [tasks](guide:schedules/), leave the app open and the computer online. Jobs do not move to the server automatically.

Commands run with your operating system privileges and can reach outside the selected folder. Files read and command results pass through the server and may go to the model. For shared folders, agree on what may be read or changed. See [files and terminal](guide:workspace/).

## Share windows on Mac

Computer use requires macOS 14 or newer. For a first check, open a blank document and ask the agent to read the window title.

1. Go to **Settings → Account → Computer use**. Next to **Accessibility**, choose **Open Settings**. Allow Runóza in macOS. If it is missing from the list, drag it from the floating panel. Return to the app and check for **Allowed**.
2. For screenshots and text recognition, also allow **Screen Recording**. Skip this if you only need window structure and control labels. Restart the app if prompted by macOS.
3. In a chat with Code enabled, select the monitor icon or wait for the agent to request access. Select 1–12 windows or apps. Check them for private information. Their content may be visible to the model and chat participants.
4. Leave **Control** off to view open windows. Enable it for clicks, typing, scrolling, dragging and app launches. A **Launch** entry allows opening the selected app and using its first window. **Visual access** allows images of shared windows and recognized text to be sent without prompts for individual frames. Saving a screenshot as a chat attachment requires separate confirmation. Choose **Share**.
5. Check the window name and mode on the monitor button. Routine actions follow the [conversation mode](guide:permissions/). If the agent requests another app, review its name, number of windows and reason in the local dialog. Accepting grants control of the listed windows for the rest of the session.

If a shared window opens an attached **Open** or **Save** panel, the agent can see file and folder names there. With Control enabled it can work inside that panel. To help it choose the right file, provide its absolute Mac path. The agent can use Go to Folder (⌘⇧G) and verify the selected file before opening it.

Sharing lasts up to 15 minutes. Click the monitor again or press **Command + Shift + period** to stop immediately. Leaving the conversation, locking the screen or putting the Mac to sleep also ends access.

If you had to enable Screen Recording during a run and restart the app, return to that chat within 30 minutes. Choose **Continue** if shown and grant window access again. Runóza does not repeat the previous click automatically after a restart.

## Revoke access

- **Runóza → Revoke Workspace Folder Access** removes all workspace folder grants in the app. Future access requires another approval. This leaves [saved permissions and workspace trust](guide:permissions/) on the server. Review them before allowing the folder again.
- In **Account → Desktop devices**, select **Revoke** next to the computer. Runóza ends device sessions and cancels queued and dispatched requests on the server. Check the computer for any commands that had already started. Revocation cannot undo their effects. Files stay on the computer. Revoking only an active session leaves the device paired. After pairing again with a new code, start a new conversation and choose the folder again. Earlier local chats stay tied to the old device.
- Change macOS permissions separately under **Privacy & Security**.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md)
