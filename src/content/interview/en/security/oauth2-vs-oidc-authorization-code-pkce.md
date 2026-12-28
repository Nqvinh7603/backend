---
title: "How does OAuth 2.0 differ from OpenID Connect, and why does the authorization code flow need PKCE?"
level: mid
access: pro
order: 460
subtopic: spring-security-oauth
tags: [oauth2, oidc, pkce]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [sso-logout-account-linking, resource-server-jwt-validation-checklist, spa-token-storage-cookie-flags]
quiz:
  question: "An authorization code leaks through a log on the redirect. With PKCE, can whoever got the code exchange it for a token?"
  options:
    - "Yes, since the code is enough to call `/token`"
    - "Yes, if they know the `code_challenge` sent at `/authorize`"
    - "No, since they lack the original `code_verifier` matching the challenge"
    - "No, since `state` binds the code to the session"
  answer: 2
  why: "The IdP only exchanges the code when `SHA256(code_verifier)` matches the `code_challenge`; the verifier stays on the client and never goes through the redirect. Knowing the challenge does not reveal the verifier, and `state` is for CSRF on the callback."
  wrong:
    - "With PKCE, `/token` also requires the `code_verifier`. A code alone is rejected."
    - "The challenge is a SHA-256 hash of the verifier and cannot be reversed, and `/token` asks for the verifier itself."
    - "Right conclusion, wrong reason: `state` only lets the client stop CSRF on the callback; the IdP does not check it at the code exchange."
---

## Short answer

OAuth 2.0 issues an access token so an app can call APIs on a user's behalf. OpenID Connect adds an ID token that says who just logged in. With PKCE, a leaked code can't be exchanged for a token.

```mermaid
sequenceDiagram
  participant C as Client
  participant I as IdP
  C->>I: /authorize + code_challenge, state
  I-->>C: redirect with code, state
  C->>I: /token + code + code_verifier
  I->>I: SHA256 verifier matches challenge?
  I-->>C: access token, ID token
```

**3 points to say:**

1. Access token to call APIs, ID token to know the user.
2. `state` stops CSRF, `nonce` stops replays.
3. Implicit and password grants are gone.

## 1. PKCE stops a leaked code from being exchanged

After login the IdP returns the code in a redirect URL such as `/callback?code=abc&state=xyz`. That URL can end up in a proxy log. If the client has no secret, whoever finds an unused code can exchange it for a token. PKCE stops that:

1. The app creates a random `code_verifier` and sends its SHA-256 hash as `code_challenge` to `/authorize`.
2. The app receives the `code` through the redirect.
3. The app sends the `code` and `code_verifier` to `/token`; the IdP hashes the verifier and compares it with the challenge.

The verifier never appears in the redirect URL.

## 2. `state` protects the callback, `nonce` protects the ID token

An attacker can trick your browser into opening a callback with their code in it. The app stops this by comparing `state` on the callback with the value it saved in the session.

`nonce` is sent to `/authorize` and comes back inside the ID token. The app rejects a token whose `nonce` doesn't match, so an old ID token can't be replayed.

## 3. Choose the grant by whether there is a user

Web, mobile and SPA logins use authorization code with PKCE. Service-to-service calls have no user and use client credentials. OAuth 2.1 drops the implicit and password grants: implicit puts tokens in the URL, and the password grant makes the app handle the user's password.

## Follow-up questions

- **How does Spring Security use it?** `oauth2Login(...)` for login, `oauth2ResourceServer(...)` for APIs accepting tokens.
- **Can an access token identify the user?** Better not, since it is meant for the API. Use the ID token or the userinfo endpoint.
- **Trap:** Worrying that a leaked `code_challenge` breaks PKCE. It is a SHA-256 hash, and the verifier can't be computed back from it.
