---
title: "How do you design SSO properly: parent-domain cookies, logout, and linking accounts by email?"
level: senior
access: pro
order: 190
tags: [sso, oidc, logout, account-linking]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [oauth2-vs-oidc-authorization-code-pkce, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Short answer

SSO means logging in once at an Identity Provider and then using many applications. The right design is a central IdP (Keycloak, Entra ID, Okta) with OIDC authorization code + PKCE, each app keeping its own host-only session. Logout has to handle the app session, the global IdP session and the issued tokens. Never auto-link accounts based on email alone.

## Deep dive

### SSO via a parent-domain cookie

`Domain=example.com` sends the cookie to every subdomain, so it "works", but:

- The trust boundary is far too wide: any subdomain (even a taken-over one, or a poorly secured marketing app) can read and overwrite the token (cookie tossing).
- It can't cross to other domains or support partners.
- Apps become coupled through a shared session DB; logout, MFA and account lockout are all hand-rolled.

### Logout in SSO

Three layers of state:

1. **App session**: invalidate the session, clear the cookie.
2. **IdP session**: if left alive, the user is silently logged back in on the next redirect. Use RP-initiated logout (`end_session_endpoint` + `id_token_hint`).
3. **Other apps and tokens**: OIDC Back-Channel Logout — the IdP sends a `logout_token` to each app; short-lived access tokens, revoked refresh tokens. Front-channel (iframes) breaks easily as browsers block third-party cookies.

Spring Security supports `OidcClientInitiatedLogoutSuccessHandler` and `oidcLogout().backChannel()`.

### Google, then GitHub with the same email: link them?

Not automatically. Identity is the `(iss, sub)` pair; email is just a mutable attribute that may be unverified. Blind linking → an attacker creates an account at a lax provider with the victim's email and takes over the account. Only consider it when `email_verified = true` and the provider is authoritative for that domain (GitHub doesn't return `email_verified` in userinfo; you must call its email API). Safest: explicit linking while the user is logged in, or confirmation via the existing method; audit it and allow unlinking.

## Tips & follow-ups

- Follow-up: "How is SSO different from OAuth2?" → SSO is the experience; OIDC/SAML are the protocols implementing it.
- Strong point: propose a `user_identities(user_id, issuer, subject)` table separate from `users`, so one user can have many identities.
- Mention SAML is still common with enterprise customers; IdPs often bridge SAML ↔ OIDC.
- **Common misconception:** "Logging out of the app is enough" — with the IdP session alive, the user gets back in without a password.
