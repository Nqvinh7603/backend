---
title: "How do you design SSO properly: parent-domain cookies, logout, and linking accounts by email?"
level: senior
access: pro_only
order: 490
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

SSO should go through a central IdP (Keycloak, Okta) using OIDC + PKCE, with each app keeping its own session. Logout has to end both the app session and the IdP session. Never merge accounts automatically by email.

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

## 1. A `Domain=example.com` cookie leaks through one subdomain

The DNS record of `promo.example.com` still points at a cancelled service. Someone else registers that service and now controls the subdomain. If SSO relies on a shared cookie with `Domain=example.com`, browsers send the login cookie there too, even with `HttpOnly`.

With an IdP, each app has its own host-only cookie. If one app is taken over, it doesn't receive the others' cookies.

## 2. Logout must clear the app session, the IdP session and the tokens

1. End the app's session and clear its cookie.
2. Send the user to the IdP's `end_session_endpoint`. Skip this and the next click on "Log in" goes straight through without a password.
3. The IdP tells the other apps to end their sessions, and the refresh tokens are revoked.

For step 3 choose back-channel logout, where the IdP calls each app's server directly. Front-channel logout uses iframes and easily fails when third-party cookies are blocked.

## 3. Don't merge Google and GitHub accounts just because the email matches

A matching email doesn't prove it is the same person. If one IdP lets people register an email without verifying it, an attacker only has to enter the victim's address there to get into the merged account.

Store each identity by its `(iss, sub)` pair. When the email matches an existing account, have the user log into that account first and then choose to link.

## Follow-up questions

- **Does one cookie per app mean typing the password many times?** No; the app redirects to the IdP, whose session is still alive, and the user comes straight back.
- **Is `email_verified` enough to merge?** No; each IdP verifies email in its own way.
- **Trap:** If email is the identity key, a user who changes their Google email loses the account, and whoever gets the old address can get in.
