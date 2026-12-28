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

XSS is foreign script running inside your page. CSRF is another site making the browser send a request with your cookies. Stop XSS by escaping output, with CSP as backup.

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

## 1. XSS runs script in your page, CSRF can only send requests

A comment contains a `<script>` tag. If the page prints it as is, everyone who opens the page runs the script inside. It has your origin, so it can read the DOM, read API responses and send requests as whoever is viewing.

CSRF stays outside. The victim opens `evil.com`, which submits a form to your site, and the browser attaches the cookie. The request goes through but `evil.com` can't read anything, so a CSRF token or `SameSite` stops it. An XSS script just picks the token out of the page and sends it along.

## 2. Escape with `th:text` to stop XSS

`th:text` turns `<` into `&lt;`, so the browser shows the text `<script>` and runs nothing. `th:utext` and `innerHTML` skip that step; keep user data away from them. If users must be able to enter HTML, filter it by an allowed-tags list.

## 3. CSP blocks scripts without a nonce

```http
Content-Security-Policy: script-src 'self' 'nonce-r4nd0m'; object-src 'none'
```

The browser only runs scripts from your site or tags carrying the right nonce, and the nonce is new for every response. The `<script>` in the comment has none, so it doesn't run. Turn on `Content-Security-Policy-Report-Only` first to see which of your own scripts would be blocked, fix them, then enforce it.

## Follow-up questions

- **Can XSS get a CSRF token kept in a cookie?** Yes. The page's JavaScript has to read that token, so an injected script can read it too.
- **Does an `HttpOnly` cookie stop XSS?** It only stops reading the cookie; script still sends requests as the user.
- **Trap:** Add `'unsafe-inline'` and drop the nonce to quiet the CSP errors, and the script in the comment runs again.
