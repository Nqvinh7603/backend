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

URLs are plural nouns (`/orders/123/items`) and the HTTP method states the action. Stateless means each request carries everything needed for any instance to serve it, so no instance keeps a session in its own memory.

```mermaid
flowchart TD
  C["request + token"] --> LB["load balancer"]
  LB --> A["instance A"]
  LB --> B["instance B"]
  A --> S["shared DB, Redis"]
  B --> S
```

**3 points to say:**

1. Plural nouns, nested 1–2 levels.
2. Keep service names out of the URL.
3. A session in the heap breaks statelessness.

## 1. The URL names the resource, the HTTP method names the action

`/getOrdersByUser?id=42` puts a verb in the path, so every new operation needs another URL. Written around the resource it becomes `GET /users/42/orders?status=PAID`: the path points at user 42's orders, `GET` says it is a read, and the query string does the filtering.

An operation outside CRUD can become a sub-resource: cancelling an order is `POST /orders/123/cancellation`. Use lowercase, join words with hyphens and leave off suffixes such as `.json`.

## 2. A service name in the URL ties clients to your microservice layout

Clients are calling `/order-service/api/orders`. When the team splits `order-service` in two, that URL has to change and so does every client.

Let clients call `/orders/123` and keep the rule `/orders/**` → `order-service` in the gateway. Splitting or merging services then only touches a gateway route.

## 3. A session in a `HashMap` is lost when the request hits another instance

A user logs in on instance A and the session sits in A's heap. The load balancer sends the next request to B, which has no such session and answers `401`.

To stay stateless, have the client send a JWT with each request, or keep sessions in a shared Redis. Any instance can then serve the user, so adding machines or restarting during a deploy logs nobody out.

## Follow-up questions

- **What about adding many items in one request?** Document the choice: either one bad item cancels everything (all-or-nothing), or the valid items are still saved.
- **Is HATEOAS required for REST?** By the original definition yes, but most real APIs stop at resources, methods and status codes.
- **Trap:** Stateless doesn't mean the app stores nothing. An app that writes to a database is still stateless, because every instance can read that data.
