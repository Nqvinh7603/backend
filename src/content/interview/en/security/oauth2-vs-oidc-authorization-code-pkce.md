---
title: "How does OAuth 2.0 differ from OpenID Connect, and why does the authorization code flow need PKCE?"
level: mid
access: pro
order: 430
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

**OAuth 2.0** is **delegation**: it issues an **access token** for calling APIs. **OpenID Connect** adds **authentication**: an **ID token** says who logged in. **PKCE** makes a **leaked authorization code useless**.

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

## 1. How does authorization code + PKCE work?

Like a coat check: you keep half the ticket (verifier), the counter keeps its imprint (challenge). Someone who picks up the claim slip (code) without your half can't collect the coat.

- The app makes a random `code_verifier` and sends `code_challenge = SHA256(verifier)`.
- The user logs in at the IdP; the app gets a `code` via redirect.
- The app exchanges `code` + `code_verifier` for tokens; the IdP checks the hash matches.

## 2. What are `state` and `nonce` for?

| Parameter | Stops |
|---|---|
| `state` | CSRF on the callback: an attacker planting their code in your session |
| `nonce` | replaying an old ID token |

## 3. Which grants are still used?

- **Authorization code + PKCE**: every app with users.
- **Client credentials**: service to service.
- Implicit and password grants: dropped in OAuth 2.1.

## Follow-up questions

- **How does Spring Security use it?** `oauth2Login(...)` for login, `oauth2ResourceServer(...)` for APIs accepting tokens.
- **Can an access token identify the user?** It shouldn't; use the ID token or the userinfo endpoint.
- **Trap:** "Knowing the `code_challenge` lets you redeem the code." The verifier can't be derived back from the hash.
