---
title: "How do you design SSO properly: parent-domain cookies, logout, and linking accounts by email?"
level: senior
access: pro_only
order: 450
subtopic: spring-security-oauth
tier: extended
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
  wrong:
    - "Same email does not prove same person: the email on either side may be unverified, so merging opens account takeover."
    - "Anyone can share the part before the @: `an@gmail.com` and `an@yahoo.com` are different people."
    - "Deleting wipes the user's data and history, while nobody has proved the two accounts belong to the same person."
---

## Short answer

Proper SSO is **a central IdP** (Keycloak, Okta) with **OIDC + PKCE**, each app keeping **its own session**. **Logout** must clear both the app session and the IdP session; **never merge accounts by email alone**.

```mermaid
flowchart TD
  U["User clicks Log out"] --> A["End app session<br/>clear cookie"]
  A --> I["RP-initiated logout<br/>end_session_endpoint"]
  I --> B["Back-Channel Logout<br/>logout_token to other apps"]
  B --> T["Revoke refresh tokens"]
```

**3 points to say:**

1. Don't use a parent-domain cookie.
2. Identity is `(iss, sub)`, not email.
3. Users link accounts themselves.

## 1. What's wrong with SSO via a parent-domain cookie?

Like one key opening every room in the building: once one room is taken over (a subdomain takeover), the attacker reads and overwrites every app's cookie.

## 2. How many layers does logout have?

| Layer | What to do |
|---|---|
| App session | delete the app's session |
| IdP session | call the IdP's logout endpoint, or the user is logged straight back in |
| Tokens | revoke the refresh token |

Back-channel logout (the IdP calls servers directly) is more reliable than front-channel iframes, since browsers often block third-party cookies.

## 3. Google and GitHub with the same email: merge?

Not automatically. Merging by email opens account takeover through a less trustworthy IdP. The user must log into the old account first, then choose to link.

## Follow-up questions

- **One cookie per app?** A host-only cookie per app; logging in again through the IdP is quick thanks to the IdP session.
- **Is `email_verified` enough to merge?** No; each IdP verifies email differently.
- **Trap:** "The same email means the same person." The real identity is each IdP's `(iss, sub)`.
