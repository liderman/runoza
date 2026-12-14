---
title: Team access and SSO
---

Create the first administrator with the bootstrap token. System administrators manage accounts and identity providers. Organization administrators manage members, feature switches and the audit log. Add people to individual projects to share conversations and files.

## Configure OIDC

1. Set the exact HTTPS `PUBLIC_ORIGIN`. Register the callback `https://your-host.example/api/v1/auth/oidc/callback` with your own host.
2. In administration, enter the issuer, client ID and secret, enable the provider and check discovery.
3. For an existing account, sign in locally and explicitly link SSO from a recent session. Matching email addresses alone do not merge accounts.

New identities receive member access when registration is enabled. Review project memberships separately. Back up `SECRETS_KEY` with the database to recover the encrypted provider configuration.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/identity.md)
