---
title: "What is the difference between safe and idempotent? Name a method that is idempotent but not safe?"
level: junior
access: free
order: 50
tags: [http, idempotency, rest]
posts: [web-va-rest-api, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, put-vs-patch-rest-api, idempotency-key-rest-api]
---

## Short answer

Safe means the request does not change server state on the client's behalf (GET, HEAD, OPTIONS). Idempotent means sending it once or N times leaves the same final state (all safe methods, plus PUT and DELETE). PUT and DELETE are idempotent but not safe; POST is neither.

## Deep dive

### Why it matters
Networks are unreliable: a client that times out does not know whether the server processed the request. With idempotent methods, clients, proxies and service meshes can retry automatically without harm. Retrying a POST can create a duplicate order — you need an idempotency key.

### Examples
- `PUT /users/42/email {"email":"a@x.com"}` sent 3 times → email is still `a@x.com`. Idempotent, not safe.
- `DELETE /carts/7` sent twice → the cart is still deleted. The second response may be `404`; idempotency is about state, not responses.
- `POST /orders` sent twice → two orders. Not idempotent.
- `PATCH /accounts/1 {"op":"increment","balance":100}` → not idempotent; a "set field = value" PATCH is.

### Safe does not mean zero side effects
GET still writes logs, bumps metrics, fills caches. "Safe" means the client neither requested nor is responsible for a state change. A GET that increments `view_count` is acceptable; a GET that charges money is not.

### Idempotency is on you
A method can be idempotent by spec while your code breaks it: a PUT that generates a new `id` or sends an email on every call is no longer idempotent. That is the implementation's responsibility.

## Tips & follow-ups

- Follow-up: how do you make POST idempotent? An idempotency key plus a result table with a UNIQUE constraint.
- Senior point: idempotency must hold under concurrency — two identical PUTs arriving at once must still produce one outcome.
- Tie it to retry policy: Spring Retry / Resilience4j should retry by default only idempotent methods.
- **Common misconception:** idempotent means identical responses. Only server state must match; status codes may differ.
