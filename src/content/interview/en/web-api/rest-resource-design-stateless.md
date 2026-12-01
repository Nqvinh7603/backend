---
title: "How do you design good REST resource URLs, and what does stateless mean in REST?"
level: mid
access: free
order: 260
subtopic: rest-design
tags: [rest, api-design, stateless]
posts: [thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, offset-vs-keyset-pagination, rest-api-versioning-breaking-changes]
quiz:
  question: "A service keeps login sessions in a heap `HashMap` and runs 3 instances behind a load balancer. What is the problem?"
  options:
    - "None: REST statelessness just means not using a database"
    - "It breaks statelessness: a request landing on another instance loses the session"
    - "None, as long as URLs are plural nouns per REST style"
    - "Only RAM cost, since the load balancer always sends a user to one instance"
  answer: 1
  why: "Stateless means each request carries what is needed and any instance can serve it. Using a database is still stateless because state is in shared storage; a session in one instance's heap is the violation."
---

## Short answer

A URL is a **plural noun** naming a resource (`/orders/123/items`), the **action is the HTTP method**, nested at most 1–2 levels. **Stateless** means each request carries everything needed to handle it, with **no session in an instance's memory**.

```mermaid
flowchart TD
  C["request + token"] --> LB["load balancer"]
  LB --> A["instance A"]
  LB --> B["instance B"]
  A --> S["shared DB, Redis"]
  B --> S
```

**3 points to say:**

1. Plural nouns, 1–2 levels of nesting; URLs reflect the business model and **never expose internal service names**.
2. A bulk-add endpoint must pick **all-or-nothing** (`422` for the batch) or **partial success** (a result per item).
3. Using a database is still **stateless** because state lives in **shared storage**; the violation is a session in one instance's **heap**.

## 1. URL conventions?

- `GET /users/42/orders?status=PAID` instead of `/getOrdersByUser?id=42`.
- **Actions that don't fit CRUD**: model them as sub-resources or sub-verbs: `POST /orders/123/cancellation` or `POST /orders/123:cancel`.
- Kebab-case, lowercase, no `.json` suffix, stable ids (UUID/ULID avoid revealing volumes).

## 2. Why keep service names out of URLs?

`/order-service/api/orders` ties clients to **how you split microservices**. Split or merge services and the URLs must change. The gateway routes by resource (`/orders/**` → order-service), leaving the inside free to restructure.

## 3. How do you design an endpoint that adds many items?

`POST /carts/7/items:batch`, or `POST /carts/7/items` accepting an array. The key decision:

| Style | Behavior | Response |
|---|---|---|
| All-or-nothing | One transaction, any failure aborts all | `422` for the whole batch |
| Partial success | Each item independent | `207`/`200` with per-item results |

Cap the batch size (e.g. 100) and support an idempotency key.

## 4. How does statelessness help scaling?

Without sticky sessions, the LB can send a request to **any instance**: horizontal scaling and rolling deploys are easy. JWTs or sessions in Redis both keep the app stateless. What breaks it is **a session/cart held in one instance's heap**.

## Follow-up questions

- **Does REST require HATEOAS?** That's the top level of the Richardson Maturity Model; most real APIs stop at level 2 (resources + methods + status codes).
- **Keeping teams consistent?** An API style guide and OpenAPI linting (Spectral) beat arguing endpoint by endpoint.
- **Deep nesting `/a/1/b/2/c/3`?** Awkward; if `c` has a global id, access `/c/3` directly.
- **Trap:** "Stateless means the app stores nothing." It only forbids session state in one particular instance's memory.
