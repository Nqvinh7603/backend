---
title: "What is the difference between safe and idempotent? Name a method that is idempotent but not safe?"
level: junior
access: free
order: 230
subtopic: rest-design
tags: [http, idempotency, rest]
posts: [web-va-rest-api, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, put-vs-patch-rest-api, idempotency-key-rest-api]
---

## Short answer

**Safe** means the request **doesn't change server state** at the client's request (GET, HEAD, OPTIONS). **Idempotent** means sending it once or N times **leaves the same final state** (every safe method, plus PUT and DELETE). **PUT and DELETE** are idempotent but not safe; POST is neither.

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

## Summary

- Safe: no state change (GET, HEAD, OPTIONS).
- Idempotent: N calls equal one (adds PUT, DELETE).
- PUT/DELETE are idempotent but not safe; POST is neither.
- Idempotency is about state, not the response.

## Follow-up questions

- **Making POST idempotent?** An idempotency key + a results table with a UNIQUE constraint.
- **Two identical PUTs arriving at once?** They must still yield one result; idempotency must hold under concurrency.
- **Which methods get retry policies?** By default only idempotent ones, whether you use Resilience4j or Spring Framework 7's `@Retryable`.
- **Trap:** "Idempotent means identical responses." Only the server state must match; status codes can differ.
