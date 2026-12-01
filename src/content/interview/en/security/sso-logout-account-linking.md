---
title: "How do you design SSO properly: parent-domain cookies, logout, and linking accounts by email?"
level: senior
access: pro
order: 450
subtopic: spring-security-oauth
tags: [sso, oidc, logout, account-linking]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [oauth2-vs-oidc-authorization-code-pkce, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
quiz:
  question: "A user signs in with Google for the first time, and the email matches an existing local account. How should the system handle it?"
  options:
    - "Merge into the local account automatically since the email matches"
    - "Do not auto-merge; link only once the user has logged into the old account"
    - "Merge if the local username matches the part before the @"
    - "Delete the old local account and create a new one from Google"
  answer: 1
  why: "Identity is `(iss, sub)`, not email; merging by email opens account takeover through a weak IdP or email. Linking must be initiated by the user after proving they own the old account."
---

## Short answer

Proper SSO is a **central IdP** (Keycloak, Entra ID, Okta) with **OIDC authorization code + PKCE**, and each app keeps **its own host-only session**, not a parent-domain cookie. **Logout** must reach the app session, the IdP session and the tokens; **never merge accounts on email alone**.

```mermaid
flowchart TD
  U["User clicks Log out"] --> A["End app session<br/>clear cookie"]
  A --> I["RP-initiated logout<br/>end_session_endpoint"]
  I --> B["Back-Channel Logout<br/>logout_token to other apps"]
  B --> T["Revoke refresh tokens"]
```

**3 points to say:**

1. A **parent `Domain` cookie** makes the trust boundary too wide: a taken-over subdomain can read and overwrite the token (cookie tossing).
2. Without ending the **IdP session** the user is logged straight back in; front-channel (iframe) breaks easily because browsers block third-party cookies.
3. Identity is **`(iss, sub)`**, not email; merging on email is an **account takeover** path, so only link explicitly while the user is logged in.

## 1. What's wrong with SSO via a parent-domain cookie?

`Domain=example.com` sends the cookie to every subdomain, so it "works", but:

- **The trust boundary is too wide**: any subdomain (even a taken-over one, or a poorly secured marketing app) can read and overwrite the token (cookie tossing).
- **It can't cross domains** or support partners.
- **Apps get coupled** through a shared session DB; logout, MFA and account locking are all DIY.

## 2. How many layers does SSO logout have?

1. **The app session**: destroy the session, clear the cookie.
2. **The IdP session**: if it survives, the user is logged straight back in on the next redirect. Use **RP-initiated logout** (`end_session_endpoint` + `id_token_hint`).
3. **Other apps and tokens**: **OIDC Back-Channel Logout**, where the IdP sends a `logout_token` to each app; short-lived access tokens, revoked refresh tokens. Front-channel (iframes) breaks easily as browsers block third-party cookies.

Spring Security supports `OidcClientInitiatedLogoutSuccessHandler` and `oidcLogout().backChannel()`.

## 3. Google, then GitHub, same email: link them?

**Not automatically.** Identity is the **`(iss, sub)`** pair; email is just an attribute that can change and may be unverified. Linking by email → an attacker creates an account at a lax provider with the victim's email and **takes over the account**.

- Consider it only when `email_verified = true` and the provider is authoritative for that domain (GitHub doesn't return `email_verified` in userinfo; you must call its email API).
- **Safest**: explicit linking while the user is already logged in, or confirmation via the existing method; audit it and allow unlinking.

## Follow-up questions

- **How does SSO differ from OAuth2?** SSO is the experience; OIDC/SAML are protocols that implement it.
- **Storing many identities per user?** A `user_identities(user_id, issuer, subject)` table separate from `users`.
- **Enterprise customers on SAML?** Still common; IdPs often bridge SAML ↔ OIDC.
- **Trap:** "Logging out of the app is enough." While the IdP session lives, the user gets back in without a password.
