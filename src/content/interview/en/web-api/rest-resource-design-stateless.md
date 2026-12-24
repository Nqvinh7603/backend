---
title: "How do you design good REST resource URLs, and what does stateless mean in REST?"
level: mid
access: pro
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
  wrong:
    - "Statelessness does not forbid a database. It forbids keeping client state in one instance's own memory."
    - "URL naming is a separate matter. However clean the URLs, a heap session is lost when a request hits another instance."
    - "Only with sticky sessions, which are off by default. Even then, a restart or scale-in still loses the sessions."
---

## Short answer

URLs are **plural nouns** (`/orders/123/items`); **the action is the HTTP method**. **Stateless** means every request carries enough information, with **no session in one instance's memory**.

```mermaid
flowchart TD
  C["request + token"] --> LB["load balancer"]
  LB --> A["instance A"]
  LB --> B["instance B"]
  A --> S["shared DB, Redis"]
  B --> S
```


**3 points to say:**

1. Plural nouns, nest 1–2 levels.
2. Don't expose service names.
3. A session in the heap breaks statelessness.

## 1. How do you design URLs?

Like a home address: it says "where" (`/users/42/orders`), and "what to do" is the verb that comes with it (GET, POST).

- `GET /users/42/orders?status=PAID`, not `/getOrdersByUser?id=42`.
- Actions outside CRUD: `POST /orders/123/cancellation`.
- Lowercase, hyphens, no `.json` suffix.

## 2. Why not put the service name in the URL?

`/order-service/api/orders` ties clients to **how you split microservices**. Split or merge services and the URL must change. The gateway routes by resource (`/orders/**` → order-service) so the inside can change freely.

## 3. How does statelessness help scaling?

With no session stuck to an instance, the load balancer can send requests to **any instance**: adding machines and deploying are easy. JWT or sessions stored in Redis both keep the app stateless. The violation is **a session kept in one instance's `HashMap`**.

## Follow-up questions

- **Adding many items at once?** Choose clearly between all-or-nothing and per-item success.
- **Is HATEOAS required for REST?** No; most APIs stop at resources + methods + status codes.
- **Trap:** "Stateless means the app stores nothing." With a database it's still stateless; only in-memory state on one instance is forbidden.
