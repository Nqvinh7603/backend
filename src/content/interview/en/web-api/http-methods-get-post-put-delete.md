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

**GET** reads, **POST** creates or runs an action, **PUT** replaces everything, **PATCH** changes part, **DELETE** removes. Choose **by meaning**, because caches and retries rely on it.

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

## 1. What are the properties of each method?

Like verbs in a sentence: "look", "add", "replace", "edit", "remove"; use the wrong verb and you're misunderstood.

| Method | Meaning | Safe | Idempotent |
|---|---|---|---|
| GET | Read | Yes | Yes |
| POST | Create / action | No | No |
| PUT | Replace all | No | Yes |
| PATCH | Partial change | No | Not necessarily |
| DELETE | Remove | No | Yes |

**Safe**: changes no data. **Idempotent**: calling many times ends like calling once.

## 2. GET or POST for search?

```http
GET /hotels?city=hanoi&checkIn=2026-12-01&page=0
```

GET can be cached, shared as a link and retried safely. Use `POST /hotels/search` only when the filter is too complex or the URL too long.

## 3. Why not use GET to create a job?

Infrastructure treats GET as safe, so **crawlers, browser prefetch and proxy retries** may call it again anytime. `GET /reports/export` would create extra jobs. Use `POST /exports`.

## Follow-up questions

- **Can GET have a body?** Avoid it; many proxies drop or reject a GET body.
- **What are HEAD and OPTIONS for?** HEAD fetches headers; OPTIONS is used for CORS preflight.
- **Trap:** "POST is safer than GET because it hides parameters." Both need HTTPS; they differ in meaning.
