---
title: "How do you design good REST resource URLs, and what does stateless mean in REST?"
level: mid
access: free
order: 80
tags: [rest, api-design, stateless]
posts: [thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, rest-api-pagination-offset-vs-cursor, rest-api-versioning-breaking-changes]
---

## Short answer

URLs are plural nouns describing resources (`/orders/123/items`), actions are expressed by the HTTP method, and nesting stays at 1–2 levels. Public URLs reflect the business model, not internal structure such as service names. Stateless means every request carries everything needed (token, parameters) so the server needs no session held in an instance's memory — an app with a database is still stateless, because state lives in shared storage, not on the server handling the request.

## Deep dive

### URL conventions
- `GET /users/42/orders?status=PAID` rather than `/getOrdersByUser?id=42`.
- Actions that don't fit CRUD: model them as a sub-resource or a custom verb — `POST /orders/123/cancellation` or `POST /orders/123:cancel`.
- Kebab-case, lowercase, no `.json` suffix, stable ids (UUID/ULID avoid leaking counts).

### Keep service names out of public URLs
`/order-service/api/orders` couples clients to how you split microservices. Split or merge services and the URL must change. The gateway should route by resource (`/orders/**` → order-service), leaving the inside free to refactor.

### Adding many items at once
`POST /carts/7/items:batch` or `POST /carts/7/items` accepting an array. The key decision: **all-or-nothing** (one transaction, `422` for the whole batch on error) or **partial success** (`207`/`200` with a per-item result). Cap the batch size (e.g. 100) and support an idempotency key.

### Stateless and scaling
No sticky sessions, so the LB can send any request to any instance, making horizontal scaling and rolling deploys easy. Tokens (JWT) or sessions stored in Redis both keep the app stateless. What breaks it is a session or cart living in one instance's heap.

## Tips & follow-ups

- Follow-up: must REST be HATEOAS? That's the top level of the Richardson Maturity Model; most real APIs stop at level 2 (resources + methods + status codes).
- Senior point: consistency across teams — an API style guide plus OpenAPI linting (Spectral) beats debating each endpoint.
- Deep nesting `/a/1/b/2/c/3` is awkward; if `c` has a global id, expose `/c/3` directly.
- **Common misconception:** stateless means the app stores nothing. It only forbids session state held in a specific instance's memory.
