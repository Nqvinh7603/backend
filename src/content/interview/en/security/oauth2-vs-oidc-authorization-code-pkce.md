---
title: "How does OAuth 2.0 differ from OpenID Connect, and why does the authorization code flow need PKCE?"
level: mid
access: pro
order: 130
tags: [oauth2, oidc, pkce]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [sso-logout-account-linking, resource-server-jwt-validation-checklist, spa-token-storage-cookie-flags]
---

## Short answer

OAuth 2.0 is a delegated authorization protocol: it issues an access token so a client can call an API on the user's behalf; it doesn't say who the user is. OpenID Connect is an authentication layer on top: it adds the `openid` scope, an ID token (a JWT with `sub`, `iss`, `aud`, `nonce`) and a `userinfo` endpoint. PKCE stops an attacker who intercepts the authorization code from exchanging it for tokens, by forcing the client to prove it started the flow.

## Deep dive

### Authorization code + PKCE

1. The client generates a random `code_verifier` and sends `code_challenge = BASE64URL(SHA256(verifier))` plus `state` (and `nonce` for OIDC) to `/authorize`.
2. The user logs in at the IdP, which redirects to `redirect_uri?code=...&state=...`.
3. The client sends `code` + `code_verifier` to `/token`. The IdP hashes the verifier and only issues tokens if it matches the challenge.

Codes can leak via custom URL schemes on mobile, logs or the Referer header. Without the verifier the code is useless. OAuth 2.1 (still an IETF draft) mandates PKCE for all clients, including confidential ones, and removes the implicit and password grants. RFC 9700 (January 2025) already forbids the password grant, and Spring Security 7 removed it.

### `state` and `nonce`

- `state`: CSRF protection on the callback — an attacker can't make the victim complete the flow with the attacker's code.
- `nonce`: embedded in the ID token, prevents ID token replay.

### In Spring Security `oauth2Login()`

- `OAuth2UserService` (`DefaultOAuth2UserService`) is for plain OAuth2 providers like GitHub: it calls the user-info endpoint for attributes.
- `OidcUserService` is used with the `openid` scope: it verifies the ID token (signature, `iss`, `aud`, `exp`, `nonce`), then optionally calls userinfo.
- The provider's access token lives in `OAuth2AuthorizedClientService`, **in-memory** by default. With 3 instances, a request landing on another instance won't find the token — same for the session → use Spring Session (Redis) and `JdbcOAuth2AuthorizedClientService`.

## Tips & follow-ups

- Follow-up: "Can you use the access token to identify the user?" → no; it's meant for the resource server and its `aud` may not be your client — use the ID token.
- Strong point: name the grants still in use: authorization code + PKCE (users), client credentials (service-to-service), device code (TV/CLI).
- Mention exact `redirect_uri` matching, no wildcards — open redirects are a common source of leaked codes.
- **Common misconception:** "Logging in with OAuth2" — login is OIDC's job; plain OAuth2 for authentication is prone to token substitution.
