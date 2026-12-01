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
---

## Short answer

**OAuth 2.0** is **delegation**: it issues an **access token** to call APIs and says nothing about who the user is. **OpenID Connect** adds an **authentication** layer: the `openid` scope and an **ID token**. **PKCE** makes an **intercepted authorization code useless**.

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

1. **OAuth 2.0 → access token** (which APIs the app may call); **OIDC → ID token** (who is logged in, with `sub`, `iss`, `aud`, `nonce`).
2. **PKCE**: `code_challenge = BASE64URL(SHA256(code_verifier))`; a code leaked via a custom scheme, logs or Referer is **useless without the verifier**.
3. **`state` stops CSRF** on the callback, **`nonce` stops ID token replay**; the implicit and password grants **are gone**.

## 1. How does authorization code + PKCE work?

1. The client generates a random `code_verifier` and sends `code_challenge = BASE64URL(SHA256(verifier))` with `state` (and `nonce` for OIDC) to `/authorize`.
2. The user logs in at the IdP; the IdP redirects to `redirect_uri?code=...&state=...`.
3. The client sends `code` + `code_verifier` to `/token`; the IdP hashes the verifier and issues tokens only if it matches the challenge.

Codes can leak through custom URL schemes on mobile, logs, or the Referer. **Without the verifier, a code is useless.**

## 2. What are `state` and `nonce` for?

- **`state`**: CSRF protection on the callback; an attacker can't make the victim complete the flow with the attacker's code.
- **`nonce`**: inside the ID token, preventing ID token replay.

## 3. Which grants are still in use?

| Grant | Used for |
|---|---|
| Authorization code + PKCE | User login (web, mobile, SPA) |
| Client credentials | Service-to-service |
| Device code | TVs, CLIs |
| ~~Implicit, password~~ | Removed |

OAuth 2.1 (still an IETF draft) requires PKCE for every client. **RFC 9700** (January 2025) forbids the password grant, and **Spring Security 7** removed it entirely.

## 4. What should you know about Spring Security `oauth2Login()`?

- **`DefaultOAuth2UserService`**: for plain OAuth2 providers like GitHub; calls the user-info endpoint for attributes.
- **`OidcUserService`**: with the `openid` scope; verifies the ID token (signature, `iss`, `aud`, `exp`, `nonce`), then optionally calls userinfo.
- **`OAuth2AuthorizedClientService`** is **in-memory** by default: with 3 instances, a request landing elsewhere can't see the token, nor the session. Use Spring Session (Redis) and `JdbcOAuth2AuthorizedClientService`.

## 5. What roles does OAuth 2.0 define?

| Role | Who | Example |
|---|---|---|
| Resource owner | The person who owns the data | The user |
| Client | The app that wants access on the user's behalf | Your web app |
| Authorization server | Authenticates the user, issues tokens | Google, Keycloak |
| Resource server | The API holding the data, checks access tokens | Backend API |

The `client_secret` lives only on a backend (confidential client); SPAs and mobile apps can't keep a secret, so they rely on PKCE.

## Follow-up questions

- **Can an access token tell you who the user is?** No; it's meant for the resource server, and its `aud` may not be your client. Use the ID token.
- **How should `redirect_uri` be checked?** Exact match, no wildcards; open redirects are a common source of leaked codes.
- **Do confidential clients need PKCE?** Yes, per current guidance (RFC 9700, OAuth 2.1).
- **Trap:** "Logging in with OAuth2." Login is OIDC's job; plain OAuth2 used for authentication is open to token substitution.

::::deep[JWT, OAuth2, OIDC: three layers, not alternatives]
| | JWT | OAuth 2.0 | OpenID Connect |
|---|---|---|---|
| What it is | A signed token format | An authorisation framework | An authentication layer on OAuth 2.0 |
| Question it answers | "How is the token packaged?" | "Which APIs may the app call?" | "Who is logged in?" |
| Main token | (just a format) | Access token | ID token (+ access token) |
| Spec | RFC 7519 | RFC 6749 | OIDC Core 1.0 |

OAuth2 doesn't require access tokens to be JWTs (they can be opaque strings); OIDC ID tokens are always JWTs. Easy to remember: the access token is the **admission ticket** to an API, the ID token is the **identity card** the client reads. "Sign in with Google" is OIDC with authorization code + PKCE; if the app also needs to call Google APIs, it uses the access token as well. Don't write your own authorisation server: use Keycloak, Auth0, Cognito, Spring Authorization Server.
::::
