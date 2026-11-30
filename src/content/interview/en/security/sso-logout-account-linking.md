---
title: "How do you design SSO properly: parent-domain cookies, logout, and linking accounts by email?"
level: senior
access: pro
order: 550
subtopic: spring-security-oauth
tags: [sso, oidc, logout, account-linking]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [oauth2-vs-oidc-authorization-code-pkce, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Short answer

**SSO** (single sign-on) means logging in once at an **Identity Provider** and using many applications. The right way: a **central IdP** (Keycloak, Entra ID, Okta) with **OIDC authorization code + PKCE**, each app keeping **its own host-only session**. **Logout** must handle the app session, the global IdP session and issued tokens. **Never auto-link accounts by email alone.**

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

## Summary

- Proper SSO: a central IdP + OIDC code + PKCE, host-only sessions per app.
- Parent-domain cookies: too wide a trust boundary.
- Logout: app session + IdP session + back-channel for other apps.
- Identity is `(iss, sub)`, not email.

## Follow-up questions

- **How does SSO differ from OAuth2?** SSO is the experience; OIDC/SAML are protocols that implement it.
- **Storing many identities per user?** A `user_identities(user_id, issuer, subject)` table separate from `users`.
- **Enterprise customers on SAML?** Still common; IdPs often bridge SAML ↔ OIDC.
- **Trap:** "Logging out of the app is enough." While the IdP session lives, the user gets back in without a password.
