---
title: "Where should a SPA store tokens, and which flags should a session cookie have?"
level: mid
access: free
order: 70
tags: [cookie, spa, token-storage]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
---

## Short answer

The safest option is to keep tokens out of JavaScript entirely: use the BFF pattern, where the backend holds tokens and the browser only has an `HttpOnly; Secure; SameSite=Lax` session cookie. If the SPA must hold tokens, keep a short-lived access token in memory (a JS variable) and the refresh token in an `HttpOnly` cookie with a narrow `Path`. `localStorage` is convenient, but any XSS can read the token.

## Deep dive

### Cookie flags

| Flag | Effect |
|---|---|
| `HttpOnly` | JS can't read it → XSS can't steal the cookie |
| `Secure` | Sent over HTTPS only |
| `SameSite=Lax` | Not sent on cross-site POSTs → reduces CSRF; `Strict` is tighter but breaks arriving from external links |
| `Path=/auth/refresh` | The refresh token only goes to the right endpoint |
| No `Domain` | Host-only cookie, other subdomains don't receive it |
| `__Host-` prefix | Enforces `Secure`, `Path=/`, no `Domain` |
| `Max-Age` | Omitted → session cookie, gone when the browser closes |

```java
ResponseCookie c = ResponseCookie.from("__Host-SID", sessionId)
    .httpOnly(true).secure(true).sameSite("Lax").path("/")
    .maxAge(Duration.ofHours(8)).build();
response.addHeader(HttpHeaders.SET_COOKIE, c.toString());
```

### Comparing storage options

| Location | Readable by XSS? | CSRF? | Notes |
|---|---|---|---|
| `localStorage` | Yes | No | Long-lived; a leak lasts long |
| JS memory | Harder | No | Lost on reload → needs silent refresh |
| `HttpOnly` cookie | No | Yes → needs `SameSite`/CSRF token | Recommended |

Note: with XSS, the attacker can still call the API as the user even without the token — `HttpOnly` only limits the damage (the token can't be exfiltrated and reused elsewhere).

## Tips & follow-ups

- Follow-up: "Cookies need CSRF protection, so aren't they worse?" → CSRF can be blocked reliably (`SameSite` + token); XSS can't.
- Strong point: BFF is the current IETF recommendation for browser-based apps (OAuth 2.0 for Browser-Based Apps).
- Mention regenerating the session ID after login to prevent session fixation (Spring Security does it by default).
- **Common misconception:** "`SameSite` fully replaces CSRF tokens" — same-site subdomains can still send requests, and older browsers behave differently.
