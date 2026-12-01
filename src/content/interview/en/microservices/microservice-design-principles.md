---
title: "Which principles do you follow when designing microservices?"
level: junior
access: free
order: 120
subtopic: boundaries
tags: [microservices, cohesion, coupling, design-principles]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, monolith-vs-microservices-tradeoffs, ddd-bounded-context-integration]
quiz:
  question: "A team made one service per DB table; now one feature means changing and deploying 5 services together. What does this signal?"
  options:
    - "Good design: the smaller the service, the more microservice it is"
    - "A distributed monolith: split by table instead of by business capability"
    - "Normal, just add one pipeline that deploys all 5 together"
    - "Missing circuit breakers is why the 5 services depend on each other"
  answer: 1
  why: "A service should own one business capability; splitting by table spreads one feature across many services and loses independent deploys. Circuit breakers stop failures spreading, they do not fix wrong boundaries."
---

## Short answer

Each service owns **one business capability**, with **high cohesion** inside and **loose coupling** outside. The concrete rules follow: **its own data**, talking via **APIs or events**, **independent deploys**, and **designing for failure**.

```mermaid
flowchart TD
  P["One business capability"] --> C["High cohesion inside"]
  P --> L["Loose coupling outside"]
  L --> D["Own DB, API or events"]
  L --> I["Independent deploys"]
  L --> F["Designed for failure"]
```

**3 points to say:**

1. One service = **one business capability** (ordering, payment), not a table; splitting too fine creates a **distributed monolith**.
2. **High cohesion** inside, **loose coupling** outside: own data, communication via **APIs/events**, **versioned** contracts.
3. **Independent deploys**, **design for failure** (timeouts, circuit breakers, idempotent consumers) and **observability** from day one.

## 1. How big is "one thing"?

- One **business capability** (ordering, payment, shipping), not one table or one CRUD operation.
- Too small ("a tax service", "a send-order-email service") creates long call chains and a distributed monolith.

```java
// Wrong: OrderService does three other services' jobs
void placeOrder(Order o) {
    validateUser(o);      // User's job
    chargeCard(o);        // Payment's job
    sendEmail(o);         // Notification's job
    orders.save(o);
}
```

## 2. How do cohesion and coupling differ?

| | High cohesion | Loose coupling |
|---|---|---|
| About | Inside one service | Relationships between services |
| Good sign | Order logic (create, cancel, compute totals) lives together | Changing Payment doesn't require redeploying Order |
| Bad sign | One feature means editing three services | Reading another service's tables directly |

## 3. Which concrete rules follow?

- **Database per service**: nobody else reads your tables; if they need data, they call an API or keep a copy from events.
- **Clear, versioned contracts**: OpenAPI, `.proto`, event schemas; changes must be backward compatible.
- **Independent deploys**: one pipeline per service; needing to deploy together is a problem.
- **Design for failure**: timeouts, bounded retries, circuit breakers, idempotent consumers.
- **Observable**: logs with a `traceId`, metrics, health checks from day one.
- **A team owns the service**: one team is responsible from code to operations.

## Follow-up questions

- **What if two services always change together?** Merge them; the boundary is in the wrong place.
- **Can services share libraries?** Technical libraries (logging, HTTP clients), yes; libraries holding business entities, no.
- **Trap:** "The smaller the service, the more microservice-y." Size isn't the goal; changing and deploying independently is.

::::deep[Smart endpoints, dumb pipes]
Business logic lives in the services, while the pipes (HTTP, Kafka) just move data. The opposite is the old ESB style: a broker or gateway holding business routing rules, transforming messages, orchestrating processes. It is fast at first but becomes the place every team queues up to change. Putting business orchestration in the gateway or in broker configuration is a sign you're walking down that road again.
::::
