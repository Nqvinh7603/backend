---
title: "How do XSS and CSRF differ, and how does CSP help against XSS?"
level: junior
access: pro
order: 220
subtopic: web-attacks
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
quiz:
  question: "A page has an XSS hole, but every form has a proper CSRF token. Can the attacker send a change-email request as the user?"
  options:
    - "No, since the CSRF token blocks all forged requests"
    - "No, since `SameSite=Lax` blocks requests from scripts"
    - "Only if the victim clicks a malicious link on another site"
    - "Yes, since a same-origin script can read the CSRF token and send it"
  answer: 3
  why: "XSS runs inside your own origin, so it can read the token, and the browser sends cookies as for a real request. CSRF defenses only work against other origins; XSS must be stopped with output encoding and CSP."
  wrong:
    - "The token only stops other sites, which cannot read it. An XSS script runs in the same origin and takes it from the DOM."
    - "`SameSite` only limits requests from other sites. An XSS script runs on your own site, so the cookie is still sent."
    - "That is the CSRF scenario. With stored XSS the script runs as soon as the victim opens the page, with no link from elsewhere."
---

## Short answer

**XSS** is **foreign script running in your page**, able to do anything the user can. **CSRF** is **another site tricking the browser into sending a request with cookies**. Stop XSS with **output escaping** and **CSP**.

```mermaid
flowchart TD
  X["XSS: injected script"] --> XO["Runs in your origin"]
  XO --> XR["Reads DOM, tokens,<br/>acts as the user"]
  C["CSRF: evil.com page"] --> CB["Browser auto-sends cookie"]
  CB --> CR["Request goes through,<br/>response unreadable"]
```

**3 points to say:**

1. Templates escape by default; avoid `th:utext`.
2. A CSP with `unsafe-inline` is nearly useless.
3. XSS defeats every CSRF defense.

## 1. How do the two differ?

Like burglary: XSS is the intruder already inside your house (can do anything); CSRF is someone outside tricking you into signing a paper, unable to see what you sign.

| | XSS | CSRF |
|---|---|---|
| Runs where | in your origin | another site |
| Reads responses | yes | no |
| Defense | escaping, CSP | CSRF token, `SameSite` |

## 2. How do you prevent XSS?

- Auto-escaping templates: `th:text`, never `th:utext` with user data.
- User-supplied HTML: filter by an allowed-tags list.
- Never assign user strings to `innerHTML`.

## 3. What does an effective CSP look like?

```http
Content-Security-Policy: script-src 'self' 'nonce-r4nd0m'; object-src 'none'
```

Run `Content-Security-Policy-Report-Only` first to see what gets blocked, then enforce it.

## Follow-up questions

- **Why does XSS beat CSRF tokens?** Same-origin script reads the token and sends a valid request.
- **Does an `HttpOnly` cookie stop XSS?** It only stops reading the cookie; script still sends requests as the user.
- **Trap:** "With a CSRF token, XSS can't send a change-email request." XSS reads the token and sends it like a real request.
