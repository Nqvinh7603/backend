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

Safe means the request doesn't ask to change data. Idempotent means sending it once or N times leaves the server in the same final state. PUT and DELETE are idempotent but not safe; POST is neither.

| Method | Safe | Idempotent |
|---|---|---|
| GET, HEAD, OPTIONS | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST | No | No |
| PATCH | No | Depends on design |

**3 points to say:**

1. Idempotent methods can be retried automatically.
2. Idempotency is about state, not the response.
3. Careless code can break idempotency.

## 1. Repeating PUT, DELETE and POST gives different results

```http
PUT /users/42/email {"email":"a@x.com"}  ×3 → email is still a@x.com
DELETE /carts/7                           ×2 → cart still deleted; 2nd may be 404
POST /orders                              ×2 → 2 orders
```

`PUT` assigns a fixed value, so the third call just writes the email that is already there. The second `DELETE` returns `404` and is still idempotent, because cart 7 is gone after either call. `POST` creates one more order each time.

## 2. After a timeout, only idempotent methods can be retried automatically

A client that times out can't tell whether the server never got the request, or finished it and the response was lost. With `PUT` and `DELETE` the client or a proxy can simply send it again and the final state is still right.

Resending `POST /orders` may create a second order. To retry it, attach an idempotency key so the server recognises the earlier request.

## 3. GET is still safe when the server logs it or counts a view

Safe describes what the client asks for. A client calls `GET /products/9` to read; if the server writes a log line or bumps a view counter on its own, `GET` is still safe.

A `GET` that charges money is wrong. Browsers may prefetch links, so the charge can happen without anyone clicking.

## Follow-up questions

- **How do you make POST idempotent?** The server stores the idempotency key with the result in a table with a UNIQUE constraint, and returns the old result for a repeated key.
- **Is PUT always idempotent?** Not if the code generates a new id or sends another email on each call.
- **Trap:** Many people see `204` then `404` and conclude DELETE isn't idempotent. The definition only looks at server state, so the two responses may differ.
