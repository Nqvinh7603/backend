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
  wrong:
    - "GET carries parameters in the query string, e.g. `?from=...&status=...`, so filters are not the issue."
    - "They differ in meaning too: GET is treated as safe, so browsers, proxies and crawlers cache, prefetch and retry it."
    - "CORS does not block GET: same-origin calls are exempt, and a simple cross-origin GET is still sent."
---

## Short answer

GET reads, POST creates or runs an action, PUT replaces everything, PATCH changes part, DELETE removes. Pick by meaning, because caches and retry logic act on the method.

```mermaid
flowchart TD
  Q{"what does it do?"} -->|"read, search"| G["GET + query params"]
  Q -->|"create, start job"| P["POST"]
  Q -->|"replace everything"| U["PUT"]
  Q -->|"change some fields"| PA["PATCH"]
  Q -->|"remove"| D["DELETE"]
```

**3 points to say:**

1. GET, PUT, DELETE are idempotent.
2. Searches use GET.
3. Anything with side effects never uses GET.

## 1. `GET /reports/export` creates extra jobs

A user clicks Export once and the job table shows two rows. The button calls `GET /reports/export`, and browsers, proxies and crawlers all assume a GET only reads. They may prefetch the link or resend it after a network error, and each time the server creates another job. Change it to `POST /exports` and these tools stop calling it on their own.

## 2. Which methods are safe and idempotent

Safe means the call changes no data. Idempotent means that many calls leave the server's data the same as one call, so you can resend after a timeout.

| Method | Meaning | Safe | Idempotent |
|---|---|---|---|
| GET | Read | Yes | Yes |
| POST | Create / action | No | No |
| PUT | Replace all | No | Yes |
| PATCH | Partial change | No | Not necessarily |
| DELETE | Remove | No | Yes |

## 3. Searching with GET and query params

```http
GET /hotels?city=hanoi&checkIn=2026-12-01&page=0
```

The filter lives in the URL, so users can share the link and the response can be cached. When filters are deeply nested or the URL gets too long, move to `POST /hotels/search` and accept losing both.

## Follow-up questions

- **Can GET have a body?** Avoid it; many proxies drop or reject a GET body.
- **What are HEAD and OPTIONS for?** HEAD fetches only the headers. Browsers use OPTIONS for the CORS preflight.
- **Trap:** Picking POST because it seems to hide the parameters. Without HTTPS, an eavesdropper reads a POST body as easily as a GET URL.
