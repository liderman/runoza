# Runóza Desktop

The Electron client loads the web interface from your Runóza server. Choose a local folder through **Work in** before the first run. Start a new conversation to change the execution location. Local jobs stay on the selected device even when it goes offline.

## Install a published build

Select the same tag as your server. Each [GitHub release](https://github.com/liderman/runoza/releases) includes portable bundles:

| OS            | Architectures                  | Format | Launch after extracting                                                     |
| ------------- | ------------------------------ | ------ | --------------------------------------------------------------------------- |
| Windows 10/11 | x64, ARM64                     | ZIP    | Open `runoza.exe`                                                           |
| macOS         | Intel x64, Apple Silicon ARM64 | ZIP    | Move `Runóza.app` to Applications and open it                               |
| Linux         | x64, ARM64                     | tar.gz | Run `./runoza` on a desktop system with Electron's GTK and NSS dependencies |

Verify your download against `SHA256SUMS.txt`. Use `Get-FileHash <archive>` on Windows,
`shasum -a 256 <archive>` on macOS, or `sha256sum <archive>` on Linux. Start the server
before signing in from the client. For a server on another host, use the server's HTTPS URL.

Desktop bundles have no production certificate signature,
macOS notarization, or auto-update feed. Your operating system may block them. Use the web
client if your security policy requires signed software. To update, close the current
client before replacing the application files.

## Connect a device

Enter the server's exact `PUBLIC_ORIGIN`. The standard local Compose address is
`http://127.0.0.1:3000`. Replace any different prefilled address. Remote servers require HTTPS.
Sign in through the browser, compare the code with the desktop window, and approve that device.
Closing the browser does not complete pairing. Change servers from the application menu or
revoke a device in account settings.

## Launch and assembly

See [Run the desktop client](../CONTRIBUTING.md#run-the-desktop-client) for native prerequisites,
an isolated profile, and packaging with the Electron version installed from the lockfile.

### macOS Keychain prompts on upgrades

Current release bundles lack a stable signing identity. Electron stores the key for
`safeStorage` in the [macOS Keychain](https://www.electronjs.org/docs/latest/api/safe-storage).
[Apple's Keychain access controls](https://developer.apple.com/library/archive/technotes/tn2206/_index.html)
track the code's designated requirement. Preserving the profile alone cannot guarantee
that the replacement application has access to the same key.

For signed distribution, configure [Electron Packager signing and notarization](https://www.electronjs.org/docs/latest/tutorial/code-signing)
for both Mac architectures. Use a Developer ID Application identity from the same
team across releases, keep `app.runoza.desktop` and the existing profile path, and
verify the final bundle after extracting the archive. A first transition from an
unsigned build can still require approval. To check continuity, pair a disposable
account on one signed build, replace it with a second signed version, and verify
that the device goes online without another Keychain prompt. Never remove the
Keychain item or relax access for other apps to avoid a prompt.

## The Boundary of Trust

- The app renderer uses sandboxing, context isolation and web security. The typed preload methods verify the sender, main frame and configured server origin. The embedded page runs in a separate sandboxed Chromium view with its own in-memory site data.
- Main reads the local `device.enc` file before consulting Electron `safeStorage`. Missing or empty profiles skip the startup decryption check. Saving the device token and folder mappings requires system encryption. The server receives the UUID and the folder name, not its absolute path. The content of the files read and the results of the commands naturally pass through the server and, if necessary, to the selected LLM provider.
- The server verifies the user, membership, feature flags and device owner, commands are delivered only by outgoing client requests. The local listener does not open.
- Shell tools are confirmed in the conversation. The desktop once requests the trust of the selected work folder and saves it with the connection through safeStorage; there is no repeated native dialogue for each command / PTY. In the Runoza menu, you can revoke all folder permissions: active processes stop, waiting for confirmation are disabled. Manual input to the open PTY is performed immediately. MacOS's own permissions for protected folders are managed separately; unsigned new builds can cause a repeated request of the OS.
- **Selected folder is a working directory, not OS isolation.** The confirmed shell command has user rights and can go beyond the folder. Use server environment for untrusted code. Browser file operations limit relative paths and refuse to work with simlinks; it is not a replacement for VM/OS sandbox against hostile processes on the host.
- The server outputs each task once. The tasks issued after the cliff are not replayed. The uncertain outcome requires a new explicit action. The cancellation/revocation stops the current command on the next exchange; the separate watchdog completes the group of processes at the loss of a parent or when the command times out. The default is 60 seconds. The optional execute.timeout field accepts 1–600000 milliseconds. The server allows at least 70 seconds for delivery and completion, extending this to the requested timeout plus 10 seconds for longer commands. Earlier desktop versions retain their 60-second watchdog. Desktop is considered offline after 15 seconds without heartbeat.
- The recall deletes the device's sessions, blocks new tasks, and cancels the queue. Files on the computer are not deleted. Completed queue records are deleted after the storage period; the history of the conversation and approved actions is stored separately.

## Embedded browser

Open the browser from the conversation header, or ask the agent to open it in a
desktop execution request. Use the tab strip to open, switch and close tabs.
The agent works with the same tabs and follows the conversation's approval mode.
Closing the browser panel or leaving the conversation clears the tabs and revokes
access. The browser stays on the linked desktop when the code workspace runs on
the server.

The agent can navigate to HTTP or HTTPS pages, read rendered text and controls,
click and fill fields, press supported shortcuts, scroll, drag between visible
elements and capture the viewport. Screenshots appear as chat attachments.
For visual inspection, the agent can pass a screenshot ID to `analyze_image`.
The original is retained up to the 1 MiB desktop transfer limit. Larger captures
are resized before delivery. See [image analysis](chat.md#image-analysis).

The worker ships [Runóza Browser](../packages/agent/src/skills/browser/SKILL.md).
When delegation is available, the agent can assign a browser task to
`run_skill({name: "runoza-browser", input})`. The agent can also inspect the page
directly with `browser_snapshot`. Access to imported skills
and browser action approvals follows the existing settings. For dynamic pages,
`browser_wait` matches a condition in the active tab and returns a fresh snapshot.

### CAPTCHA handoff

Under **Browser settings**, administrators can set the initial switch for all users
and select an enabled model from their organization. Each tab can override the
switch for its lifetime.

With the switch enabled, the agent calls `verification_process` when it detects
a page that requires human verification and stops browsing until it returns.
Each call supplies a `context` describing the goal and where the check appeared.
The tool runs the bundled `captcha` skill in a fresh subagent using the model
selected in **Browser settings** and returns the subagent's response to the main
agent. The skill scopes the subagent to the check itself: it must not perform the
user's task even when the `context` describes it, and it finishes with either
_Verification cleared - you can continue._ or a description of what still blocks
the tab. The subagent can read the active tab's metadata and the list of already
shared windows when those tools are available. It can use `analyze_image` on
images attached to the current user message when an image analysis model is
configured.

After a successful handoff the main agent keeps browsing and continues the
original task with its own model; browser tools stay blocked only while a check
is present or the helper failed. A tab that keeps challenging is handed over
again, and at most three successful handoffs are spent in one run. With the
switch disabled, unconfigured or unavailable, the agent stops and asks the user
to complete the check in the visible tab. Migration `054_captcha_model` stores
the model selection.

Run `node_modules/.bin/electron tests/electron/browser.cjs` for real Chromium
checks on local pages. The desktop integration test verifies skill discovery,
tool availability and browser jobs through the server and worker. To run the
same browser operations with a real model, use `npm run eval:browser` with
`TEST_DATABASE_URL` for a disposable database and
`RUNOZA_BROWSER_EVAL_BASE_URL` and `RUNOZA_BROWSER_EVAL_MODEL` for an
OpenAI-compatible provider. Set `RUNOZA_BROWSER_EVAL_API_KEY` if the provider
requires authentication. The evaluation uses synthetic pages on localhost and
verifies the resulting state and answer. Set `RUNOZA_BROWSER_EVAL_CASE` to one of
`search`, `keyboard`, `scroll`, `drag`, `pointer` or `loading` to run a single case.

## Files, terminal and statistics

One panel for server and local files/terminal. The panel icon is in the header of the conversation. The other icon opens information: messages, launches, model, known input/output tokens, number of agent visits and tokens of the last context. There is no fictitious percentage of context or cost: if there is no data, "-" is displayed.

The agent reads workspace text in pages with `read_file`. Use the next UTF-16
offset, or request a line range and use `continueAt` with the returned cursor.
The SHA-256 covers the entire file. Oversized files are scanned incrementally.
The server passes each `write_file` chunk through a size-limited command argument.
Both hosts accept 60,000 UTF-8 bytes per chunk. Create with `expectedHash=null`,
then use the returned hash with `append=true`. To insert or change a range
provide the latest hash, `offset` and `deleteCount` together in UTF-16 units.
Use `deleteCount=0` for insertion. Omitting both fields and `append` replaces the file.
Writes stage an atomic replacement and reject stale revisions. Available disk,
transport timeouts and the model context still apply. Large revisions can be
recorded with hashes only. Private deliverables link to the original workspace file. Downloads use 1 MiB pages. Keep the device online and the workspace connected.

Desktop clients advertising browser controls support `browser_hover` for menus
and `browser_select_option` for native single-select elements. Use an exact
enabled option label and a fresh snapshot after each action. Custom menus still
use clicks and fresh observations.

Two PTY sessions per folder; input up to 4096 bytes, annular output 131072 characters. Delivery through outbound polling has a delay; this is the first implementation, not SSH transport. SSH and offline inference are not implemented.

See [pre-release checks](release-checklist.md), [server execution](server-code.md).

## Clarifications after phase 6

macOS uses `hiddenInset` with native window buttons and a shared top panel of Gravity Navigation (`topAlert.render`); the header area is drag-and-drop. Renderer still doesn't get shell control via IPC.

The standard Homebrew directories are added to PATH to run from Finder. The user's Global Environment, Xcode, and Python packets are unchanged. For the missing Python dependencies, the agent is recommended a working `.venv`; the creation of the temporal environment and running its pip are verified. The command result includes the OS/architecture/shell. The command errors are visible in the log separately from the model's network errors.

Catalog of models and reasoning: [guide](models.md), [pre-release checks](release-checklist.md).

### The Conversation Cap (2026-11-12)

In macOS, the conversation header, workspace, information and action menu are all in the same window header. The buttons are not in the drag and drop area. While popup is open, the header is temporarily disabled to save the processing of clicks on the menu. Implementation is shared with the web via Portal; in the browser, actions remain in the conversation header.

### Local Extensions (29–36)

Extensions → Manage → Local sources show `<configDir>/skills`, `.agents/skills` of selected
folders, and config.toml’s own. Reading and preview do not run the code. Import publishes
packet/metadata to your server; scopes and inclusion are checked there. Stdio MCP runs a
permanent SDK broker only in a selected folder, with env refs from a trusted config. Config
change/off is checked before each call; an unknown mutating result is not automatically
repeated. Skills are called through `/`, and anchoring controls early loading, not rights.

CLI comes separately: `npm run package:cli` → `work/cli/runoza.mjs`. Desktop bundle does not
require checkout/node_modules, LICENSE/NOTICE is saved. Details: [extensions](extensions-guide.md) and [pre-release checks](release-checklist.md).

## Computer use on macOS 14 or newer

Ask the agent to work in a named Mac app in execution mode. It can ask for access during the task. The local dialog shows the app, bundle ID, number of windows and reason. Allowing shares the listed number of current eligible windows with control for the remaining session. Starting a closed app also needs local consent. Further apps require separate consent. The agent cannot browse a list of unshared windows.

For view-only access, visual access, or a specific window, select the monitor icon in the desktop chat header. Choose up to twelve visible windows or apps to launch. Reading through Accessibility is the default. Enable control for clicks, typing, shortcuts, scrolling, dragging and app launches. Only selected apps can be launched, without arguments. Send a new execution request.

When a macOS Open or Save sheet is attached to the shared window, the agent works inside that panel. The model may see file and folder names. For an absolute Mac path the agent can open Go to Folder, fill its path field and verify the selection before opening. The shortcut and confirmation keys target the AppKit panel service only when its focused element matches the one in the shared sheet. Controls behind the panel are unavailable until it closes. An unrelated window or a system permission prompt requires human intervention. To run the local AppKit regression on an idle Mac, use `node scripts/build-computer.mjs --panel`. It opens temporary panels in its own process and needs no access to other applications. For a cross-process test with Accessibility on an idle Mac, run `node scripts/build-computer.mjs --panel-live` in icon view. It creates a separate test window, changes the selection during confirmation, checks rejection of stale input, then navigates to another folder with a same-named file using a Unicode path and verifies the exact URL returned by the real picker.

Optional visual access lets the agent inspect window images and local OCR results without a separate prompt for each frame. Saving a screenshot as a chat attachment always requires confirmation. Window data can reach the server, chat participants and the model. Choose windows without sensitive content. See the [desktop guide](site/en/desktop.md).

If the controls are insufficient, the agent can ask for visual access during a control session. Screen Recording in macOS and consent to share window images are separate. If the system permission is missing, choose **Open Settings**. Runóza ends the current attempt before opening Settings and remembers the chat for 30 minutes. After a restart, select **Continue** in that chat. The agent needs fresh window access and must inspect the current state before acting. A restart never repeats a click or restores a previous grant.

With control, routine navigation such as focusing a window, scrolling and opening settings can proceed without another prompt. In reviewer mode the reviewer can approve additional low-risk actions on identified controls. Unresolved actions, potentially destructive changes and coordinate clicks require confirmation unless full access is enabled. No click approval is remembered across snapshots.

The indicator identifies the selected app. Click it or press **Command + Shift + Period** to revoke access. Switching conversations, locking the screen, sleep or a 15-minute timeout also ends sharing.

The desktop build uses the macOS Swift compiler and SDK. The packaged app includes the helper. No Swift development tools are required on the end user's machine.
