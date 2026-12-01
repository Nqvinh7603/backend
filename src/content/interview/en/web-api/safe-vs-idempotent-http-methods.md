---
title: "What is the difference between safe and idempotent? Name a method that is idempotent but not safe?"
level: junior
access: free
order: 230
subtopic: rest-design
tags: [http, idempotency, rest]
posts: [web-va-rest-api, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, put-vs-patch-rest-api, idempotency-key-rest-api]
quiz:
  question: "`DELETE /orders/42` returns `204` the first time and `404` on a second send. Is DELETE still idempotent?"
  options:
    - "No: the two responses differ, so it is not idempotent"
    - "Yes: idempotency is about the server's final state, not the response"
    - "Only if the second call also returns `204`"
    - "No, because DELETE is a safe method rather than an idempotent one"
  answer: 1
  why: "After one or N calls, order 42 is deleted: the final state is the same, so it is idempotent. Responses may differ; and DELETE changes state, so it is not safe."
---

## Short answer

**Safe**: the request **does not change server state** on the client's behalf. **Idempotent**: sending it once or N times leaves **the same final state**; PUT and DELETE are idempotent but not safe, POST is neither.

| Method | Safe | Idempotent |
|---|---|---|
| GET, HEAD, OPTIONS | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST | No | No |
| PATCH | No | Depends on design |

**3 points to say:**

1. After a timeout the client **doesn't know whether the server processed it**; idempotent methods let clients and proxies **retry automatically**, POST needs an **idempotency key**.
2. Idempotency is about **state**, not the response: a second DELETE may return `404`.
3. Safe requests still get logged and counted; and **code can break idempotency** (a PUT that creates a new id or sends an email each time).

## 1. Why do these properties matter?

Networks are unreliable: a client that times out **doesn't know whether the server processed the request**. With idempotent methods, clients, proxies and service meshes can **retry automatically** without harm. Retrying a POST can create a duplicate order: you need an idempotency key.

## 2. Concrete examples?

```http
PUT /users/42/email {"email":"a@x.com"}   ×3 → email is still a@x.com   (idempotent, not safe)
DELETE /carts/7                            ×2 → cart still gone; 2nd may be 404
POST /orders                               ×2 → 2 orders                (not idempotent)
PATCH /accounts/1 {"op":"increment","balance":100} → not idempotent
```

A PATCH that "sets field = value" is idempotent.

## 3. Does safe mean no side effects at all?

No. GETs are still logged, counted in metrics, and update caches. "Safe" means **the client didn't ask for and isn't responsible for** a state change. A GET bumping `view_count` is acceptable; a GET charging money isn't.

## 4. Is being idempotent per the spec enough?

No, **the implementation can break it**: a PUT that generates a new `id` or sends an email on every call is no longer idempotent. That's the code's responsibility.

## Follow-up questions

- **Making POST idempotent?** An idempotency key + a results table with a UNIQUE constraint.
- **Two identical PUTs arriving at once?** They must still yield one result; idempotency must hold under concurrency.
- **Which methods get retry policies?** By default only idempotent ones, whether you use Resilience4j or Spring Framework 7's `@Retryable`.
- **Trap:** "Idempotent means identical responses." Only the server state must match; status codes can differ.
