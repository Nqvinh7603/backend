---
title: "When do you use GET, POST, PUT, PATCH and DELETE?"
level: junior
access: free
order: 210
subtopic: rest-design
tags: [http, rest, methods]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, put-vs-patch-rest-api, http-status-codes-rest-api]
quiz:
  question: "An Export button calls `GET /reports/export` to create a new export job. What is wrong?"
  options:
    - "GET cannot carry parameters, so filters cannot be passed"
    - "Nothing; GET and POST differ only in syntax"
    - "GET is always blocked by CORS, so the browser cannot call it"
    - "GET must have no side effects: prefetch, crawlers or retries can create extra jobs"
  answer: 3
  why: "Infrastructure treats GET as safe and prefetches, caches and retries it, and each time a job is created. Parameters still fit in the query string; work with side effects belongs in POST."
---

## Short answer

**GET** reads, **POST** creates or triggers processing, **PUT** replaces the whole resource, **PATCH** changes part of it, **DELETE** removes it. Pick the method **by its semantics**, because caches, proxies, retries and browsers all rely on it.

```mermaid
flowchart TD
  Q{"what does it do?"} -->|"read, search"| G["GET + query params"]
  Q -->|"create, start job"| P["POST"]
  Q -->|"replace everything"| U["PUT"]
  Q -->|"change some fields"| PA["PATCH"]
  Q -->|"remove"| D["DELETE"]
```

**3 points to say:**

1. **GET, PUT, DELETE are idempotent**; POST is not.
2. Search uses **GET + query params** so it can be cached and bookmarked; switch to POST only when filters are too complex or the URL too long.
3. Anything with a **side effect** (like starting an export job) is **never a GET**.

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

## Follow-up questions

- **What are HEAD and OPTIONS for?** HEAD fetches headers (existence, size); OPTIONS is used for CORS preflight.
- **Sensitive data in GET query strings?** Avoid it: queries show up in access logs, history and the `Referer` header.
- **Is there a standard "GET with a body"?** Yes: the `QUERY` method (RFC 10008, June 2026), safe and idempotent but with a body. It's new, so check that your proxies, CDN and framework support it before relying on it.
- **Trap:** "POST is safer than GET because it hides parameters." Both need HTTPS; the difference is semantics, not security.
