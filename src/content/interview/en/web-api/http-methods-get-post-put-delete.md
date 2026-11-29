---
title: "When do you use GET, POST, PUT, PATCH and DELETE?"
level: junior
access: free
order: 210
subtopic: rest-design
tags: [http, rest, methods]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, put-vs-patch-rest-api, http-status-codes-rest-api]
---

## Short answer

**GET** reads, **POST** creates or triggers processing, **PUT** replaces entirely, **PATCH** modifies partially, **DELETE** removes. Choose the method **by semantics**, because caches, proxies, retries and browsers all rely on it: search uses GET with query params so it can be cached and bookmarked; anything with side effects, like creating an export job, must be POST.

## 1. What properties does each method have?

| Method | Meaning | Safe | Idempotent | Body |
|---|---|---|---|---|
| GET | Read | Yes | Yes | Avoid |
| POST | Create / action | No | No | Yes |
| PUT | Replace entirely | No | Yes | Yes |
| PATCH | Partial update | No | Not required | Yes |
| DELETE | Remove | No | Yes | Rare |

**Safe** = doesn't change server state; **idempotent** = calling it many times has the same effect as once.

## 2. Search: GET or POST?

```http
GET /hotels?city=hanoi&checkIn=2026-12-01&page=0
```

GET can be cached by CDNs/browsers, shared as a link, retried safely and logged clearly. Only move to `POST /hotels/search` when filters are too complex or exceed URL length limits (often **~8 KB** at proxies), accepting the loss of caching.

## 3. Can GET have a body?

RFC 9110 says a GET body has **no defined semantics**; many proxies, CDNs and client libraries drop or reject it. Don't design APIs that depend on it.

## 4. Why not create jobs with GET?

GET is treated as safe: **crawlers, browser prefetch, link previews and proxy auto-retries** may all call it again. `GET /reports/export` would create a duplicate job every time someone opens the link. Use `POST /exports` returning `202 Accepted`.

## Summary

- GET reads, POST creates/acts, PUT replaces, PATCH partially updates, DELETE removes.
- GET, PUT, DELETE are idempotent; POST isn't.
- Search: GET + query params.
- Side effects: never GET.

## Follow-up questions

- **What are HEAD and OPTIONS for?** HEAD fetches headers (existence, size); OPTIONS is used for CORS preflight.
- **Sensitive data in GET query strings?** Avoid it: queries show up in access logs, history and the `Referer` header.
- **Is there a standard "GET with a body"?** Yes: the `QUERY` method (RFC 10008, June 2026), safe and idempotent but with a body. It's new, so check that your proxies, CDN and framework support it before relying on it.
- **Trap:** "POST is safer than GET because it hides parameters." Both need HTTPS; the difference is semantics, not security.
