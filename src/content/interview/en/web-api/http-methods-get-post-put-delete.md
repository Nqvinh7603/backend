---
title: "When do you use GET, POST, PUT, PATCH and DELETE?"
level: junior
access: free
order: 30
tags: [http, rest, methods]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, put-vs-patch-rest-api, http-status-codes-rest-api]
---

## Short answer

GET reads, POST creates or triggers processing, PUT replaces a whole resource, PATCH changes part of it, DELETE removes it. Pick the method by semantics because caches, proxies, retries and browsers all rely on it: search uses GET with query params so it can be cached and bookmarked; anything with side effects, like creating an export job, must be POST.

## Deep dive

| Method | Meaning | Safe | Idempotent | Body |
|---|---|---|---|---|
| GET | Read | Yes | Yes | Avoid |
| POST | Create / action | No | No | Yes |
| PUT | Full replace | No | Yes | Yes |
| PATCH | Partial update | No | Not required | Yes |
| DELETE | Remove | No | Yes | Rare |

### Search: GET or POST?
`GET /hotels?city=hanoi&checkIn=2026-12-01&page=0` is cacheable at the CDN/browser, shareable as a link, safe to retry, and readable in logs. Switch to `POST /hotels/search` only when filters are very complex or exceed URL length limits (often ~8 KB at proxies) — and accept losing caching.

### Can GET have a body?
RFC 9110 says a GET body has no defined semantics; many proxies, CDNs and client libraries drop or reject it. Never design an API that depends on a GET body.

### Why not GET to create a job?
GET is assumed safe: crawlers, browser prefetch, link previews and proxy auto-retries may call it again. `GET /reports/export` would create a duplicate job every time someone opens the link. Use `POST /exports` returning `202 Accepted`.

## Tips & follow-ups

- Mention HEAD and OPTIONS: HEAD fetches headers only (existence, size), OPTIONS is used for CORS preflight.
- Follow-up: sensitive data in a GET query? Avoid it — queries end up in access logs, browser history and the `Referer` header.
- Senior point: the IETF `QUERY` method is being standardised as "GET with a body", but support is still limited.
- **Common misconception:** POST is more secure than GET because it "hides" parameters. Both need HTTPS; the difference is semantics, not security.
