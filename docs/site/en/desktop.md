---
title: Desktop app
---

First [start the server](guide:). The desktop client connects to that installation and uses its conversations and models.

## Install the matching release

Choose the same tag on [GitHub Releases](https://github.com/liderman/runoza/releases) and download the archive for your CPU. Use **arm64** on Apple Silicon and **x64** on Intel Macs. Compare the archive’s SHA-256 with `SHA256SUMS.txt` before extracting.

| Platform | Check the archive | Start |
| --- | --- | --- |
| macOS | `shasum -a 256 archive.zip` | Move Runóza.app to Applications |
| Windows | `Get-FileHash archive.zip` | Open runoza.exe |
| Linux | `sha256sum archive.tar.gz` | Run ./runoza |

Substitute your file name. Preview builds lack production signing, macOS notarization and automatic updates. Use the web version if your OS blocks the client.

## Pair the device

Enter the exact server address. Remote servers require HTTPS. Sign in through the browser, compare the code in both windows and approve the device. Select a folder under **Work in** before the first local request. Start a new conversation to change locations.

Revoke folder access in the application menu or unlink the device in account settings. Close the app before replacing it during an upgrade.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md)
