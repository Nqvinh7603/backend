---
title: "What is the difference between safe and idempotent? Name a method that is idempotent but not safe?"
level: junior
access: pro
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
  wrong:
    - "The definition says nothing about responses. It only requires N sends to leave the server as one send does."
    - "A `204` on the second call is fine but not required. `404` is valid too, since order 42 is still deleted."
    - "The reverse: DELETE changes data, so it is not safe, but repeats end in the same state, so it is idempotent."
---

## Short answer

**Safe**: the request **changes no data** on the server. **Idempotent**: sending it once or N times leaves **the same final state**. PUT and DELETE are idempotent but not safe; POST is neither.

| Method | Safe | Idempotent |
|---|---|---|
| GET, HEAD, OPTIONS | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST | No | No |
| PATCH | No | Depends on design |

**3 points to say:**

1. Idempotent methods can be retried automatically.
2. Idempotency is about state, not the response.
3. Code can break idempotency.

## 1. Why do these properties matter?

Like pressing the lift button: once or ten times, the lift comes once (idempotent); feeding coins into a vending machine ten times gets ten cans (not idempotent).

A client that times out **doesn't know whether the server handled it**. With idempotent methods, clients and proxies can **retry automatically**. POST needs an **idempotency key**.

## 2. Concrete examples?

```http
PUT /users/42/email {"email":"a@x.com"}  ×3 → email is still a@x.com
DELETE /carts/7                           ×2 → cart still deleted; 2nd may be 404
POST /orders                              ×2 → 2 orders
```

A second DELETE returning `404` is still **idempotent**, since the final state is the same.

## 3. Does safe mean nothing is written?

No. GET can still be logged or bump a view count. "Safe" means **the client doesn't ask for data changes**. A GET that charges money is wrong.

## Follow-up questions

- **How do you make POST idempotent?** An idempotency key + a results table with UNIQUE.
- **Is PUT always idempotent?** Not if the code generates a new id or sends an email each call.
- **Trap:** "Idempotent means identical responses." Only the server state must match.
