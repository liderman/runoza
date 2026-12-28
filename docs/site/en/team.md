---
title: Account, team access and SSO
---

Open **Settings** using the gear in the sidebar. **Account** controls your data and sign-in. **Administration** changes settings for the organization. If the latter is missing, contact an administrator.

## First sign-in and roles

After [installation](guide:), open the address in `PUBLIC_ORIGIN`. Enter your name, organization name, the value of `BOOTSTRAP_TOKEN` from `.env`, your email and a new 12–128 character password. Select **Create workspace**. The first user becomes both system and organization administrator. Use your email and password for subsequent sign-ins.

| Access needed | What to select |
| --- | --- |
| Use chat and work in accessible projects | **Member** |
| Manage users and feature availability and view activity | **Organization administrator** |
| Configure providers, models, SSO, the assistant, reviewer, browser, web search, MCP networking and shared skills, and appoint other system administrators | Also enable **System administrator** |

Administrator privileges alone do not open other people’s private chats or restricted projects. The [project](guide:projects/) owner grants access separately. System privileges apply independently of the organization role.

## Add a colleague

1. Open **Administration → Users → Add user**. Enter the person’s name, an unused email address and an initial password of 12–128 characters.
2. Choose a role. Keep **Member** unless they need administrative access. Select **Add user**.
3. Share the server address and credentials privately. Runóza does not send invitations or force a password change on first sign-in. Ask them to change their password under **Account → Security**.
4. Check sign-in in a separate browser profile. Add the user to the relevant projects. If no models appear, [check model availability](guide:models/).

### Change or revoke access

Select **Manage access** next to the user. You cannot edit your own access. Only a system administrator can manage another system administrator. Keep at least one active system administrator.

- **Role** and **System administrator** take effect when saved. Saving ends the user’s active sessions.
- **Disabled** blocks sign-in while retaining data. Clear the switch and save to restore access.
- **Reset password** replaces a local password. Enter it twice. Confirming ends sessions and revokes devices. For SSO-only users, manage passwords with the identity provider.
- **Delete user** requires the exact email shown. This permanently removes sign-in methods and memberships, revokes devices and disables schedules. Shared data and audit history keep an anonymous author. Check who will need access to the user’s projects beforehand.

If reset or deletion is unavailable, save or discard any role or status changes first. **Activity log** shows event type and time for the last 100 organization events. The user list shows up to 500 records.

## Choose available features

Open **Administration → Available features**, select the features you need and choose **Save changes**. The selection applies to the whole organization. Fresh installations enable all seven. Check saved values after an upgrade.

| Feature | Effect |
| --- | --- |
| Chat | Allows requests to models. Disabling it also prevents tasks from starting chats. History is retained. |
| Code | Enables files and commands in a [workspace](guide:workspace/). Also required for local stdio MCP servers. |
| Skills | Enables the skill library and skill instructions. Disabling keeps stored versions. |
| MCP connections | Allows [external tools](guide:extensions/). Configure and enable connections separately. |
| Questions from MCP tools | With MCP enabled, allows tools to ask questions through chat forms. Full access and [task runs](guide:schedules/) have no interactive forms. |
| Project document search | Allows document indexing and passage retrieval. Turning search off keeps the files. |
| Scheduled tasks | Enables tasks and scheduled runs. To stop just one schedule, pause it individually. |

If a feature is on but unavailable, check project rights, model selection, workspace readiness and device connection. A switch enables the feature across the organization. Services and access still require setup.

## Other system administrator settings

Open [model providers and models](guide:models/) from **Settings** to configure API access and enable models. The other sections are under **Administration**.

- Use [Assistant](guide:assistant/) for task-specific models, limits and agent capabilities. To create and edit [images](guide:images/), also check the model card.
- Use [Agent permissions](guide:review/) to configure automatic action review.
- Use [Browser and Web search](guide:browser/) to configure browsing and sources.
- [MCP](guide:extensions/) controls allowed connection addresses. [Skills and sets](guide:skills/) controls shared instructions and defaults for users.

## Configure OpenID Connect

Keep a local administrator session open while testing. SSO-only users cannot sign in while the provider is off.

1. Set `PUBLIC_ORIGIN` to the external HTTPS server address without a path or trailing slash. Register a confidential client for Authorization Code, S256 PKCE and the `openid`, `email`, `profile` scopes. For `https://chat.example.org`, the exact callback is `https://chat.example.org/api/v1/auth/oidc/callback`.
2. In **Administration → Single sign-on**, copy the **Issuer URL** from the provider’s OpenID configuration. Include the tenant path if present. Enter **Client ID** and **Client secret**. Provide the secret on first setup and when changing either issuer or Client ID. For an unchanged client, leave it empty to retain the stored secret or enter a new one to replace it.
3. Turn on **Enabled**. Leave **Allow new accounts through SSO** off to provision users in advance and restrict SSO sign-in to linked accounts. With signup enabled, a new verified email gets the Member role. Provider groups do not grant administrative access.
4. Save changes. Restart any SSO sign-ins that were in progress. Back up `SECRETS_KEY` separately from the database to recover encrypted settings.
5. Test in another window. Sign in locally and select **Account → Profile and data → Link SSO identity** within 10 minutes. Confirm your organization account. Sign out and choose **Continue with SSO**. Check that you see the same conversations.

Matching email addresses do not automatically merge accounts. If prompted to link SSO, repeat step 5. If sign-in fails, compare the callback, issuer and secret with the provider’s settings and check that the provider supplies a verified email.

## Manage your account

- **Profile and data** offers a download of `runoza-export.ndjson` with your profile, accessible chats and messages, projects and file metadata. Download file contents separately. Exports can contain shared project data.
- **Security** asks for the current local password and a new one. Sign in again after changing it.
- In **Active sessions**, choose **Revoke** next to any sign-in you no longer need. To disconnect a computer entirely, revoke access under [Desktop devices](guide:desktop/).
- Under **Agent permissions**, review [trusted workspaces and saved rules](guide:permissions/) for your own runs.
- Switch between English and Russian and light and dark themes at the bottom of the sidebar. After sign-in your profile stores the language and your device stores the theme.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/identity.md)
