---
title: "Microservices: when to split, finding service boundaries, and carving up a monolith step by step"
description: "Adding a discount field means deploying four services in order, and creating one order takes six network calls. When to split a monolith, where to cut, and how to move over to a new service gradually with a way back at every step."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [microservices, bounded-context, service-discovery, api-gateway, strangler-fig]
---

> **Microservices in system design** series: **1. Service boundaries** · [2. Distributed transactions: 2PC, saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox)

:::summary
Microservices are worth it when several teams trip over each other in one codebase, while a small team is faster with a monolith divided into clear modules. Cut along the business, not along the tables. Split one part at a time, with old and new running side by side behind a gateway so there's a way back.
:::

::::sheet
### When to use microservices
Microservices mainly solve an organisational problem, where many teams edit one codebase. A small team on a new product is usually faster with a **modular monolith**.

| Benefit | Cost |
| --- | --- |
| Independent deploys | many services to run and monitor |
| One team owns one service | contract tests, integration environments |
| Scale only the busy part | network latency, data sometimes out of step |

### API gateway, load balancer and service discovery
With many services you need a way to find addresses, a single entry point, load balancing and tracing. Kubernetes already handles service discovery and load balancing.

```mermaid
flowchart TD
  C["Client"] --> GW["API Gateway"]
  GW --> LB["Load balancer"]
  LB --> O["Order x2"]
  GW --> U["User service"]
  O -.->|register| SD["Service discovery"]
  O --> DB1[("Order DB")]
  U --> DB2[("User DB")]
```

### Finding service boundaries with bounded contexts
Service boundaries follow the business, so don't cut by table or technical layer. A good starting point is one service per **bounded context**.

- Event storming helps you see the subdomains.
- A Bounded Context Canvas records purpose, terms and data.
- A context map shows who is upstream and downstream.
- "Product" in Catalog, Inventory and Pricing is three models.

### Splitting a monolith gradually with the strangler fig
Split into large services first, and keep whatever needs one transaction in one service. With the **strangler fig**, old and new run side by side behind the gateway.

```mermaid
flowchart TD
  A["Modular monolith + ArchUnit"] --> B["Split a peripheral: Mail"]
  B --> C["Split a core: User, v1/v2 in parallel"]
  C --> D["Shadow reads, compare diffs"]
  D --> E["Shift reads 1% → 100%, then writes"]
```

### Each service has its own database
Only the owning service may query its database. Other services read through an API or keep a copy built from events.

| How to read | Drawback |
| --- | --- |
| Synchronous API call | when it's down, you fail too |
| Copy from events | data is a few seconds old |
| CQRS read model | must handle duplicate, out-of-order events |

### Remember
- Merging two services costs more than splitting one big one.
- Every split step must be reversible with a config flag.
- Three 99.9% services in a synchronous chain give about 99.7%.
- Keep business logic out of the gateway.
### Interview points
- How do you find boundaries? → With event storming, bounded contexts and a context map.
- Why not share a database? → A schema change breaks other services, so deploys aren't independent.
- A screen needs data from 4 services? → Build a CQRS read model updated from events.
### Common mistakes
- Splitting services by table or by technical layer.
- Needing 4 services deployed in order for one feature, which is a distributed monolith.
- Using a "common" library with entities shared across services.
::::

::::lab
**Task:** Move top-up into a `payment-service` with its own database (Phase 3) that adds money only through the wallet's API; measure the synchronous chain when the wallet is slow or down.

**Write yourself:** `TopUpService`, `WalletClient` with timeouts, the idempotent credit API · **Agent may help with:** pom, Flyway, compose, the fake bank, the measuring script.

1. Create `payment-service`, database `payment`, table `top_up`; `POST /top-ups` writes PENDING, calls the fake bank, then the wallet.
2. Add `PUT /internal/top-up-credits/{topUpId}` to the wallet, crediting exactly once thanks to a `top_up_credit` table and `ON CONFLICT`.
3. Make the fake bank send the IPN 5 seconds late, twice; an IPN for a PENDING top-up calls the wallet again.
4. Make the wallet 3 seconds slow, fire 20 concurrent top-ups: no timeout, then a 1-second read timeout.
5. Remove the delay, wait for the IPNs, compare `top_up_credit` rows with top-ups; stop the wallet, fire again.

### What you should see
```text
wallet ok                  201x20  min 0.10s max 0.51s
wallet slow, no timeout    201x20  min 3.21s max 6.42s
wallet slow, timeout 1s    504x20  min 1.07s max 1.13s
right after: PENDING x20
after IPNs:  COMPLETED x63
wallet credits = 63, top-ups = 63
wallet said ALREADY_CREDITED = 21
wallet down                503x20  min 0.01s max 0.03s
```

### Break it
Let `payment-service` read the wallet's `account` table directly to get the owner's name. The wallet renames `owner` to `owner_name`: the wallet's API still works, top-up returns `500 column "owner" does not exist`.

### Questions the agent asks you
- It returned 504 yet the money was credited: why, who completes it?
- No timeout: 10 requests took 3 seconds, 10 took 6. Why?
- The wallet is down and the IPN fails too: who retries the PENDING top-up?
::::

A team splits its monolith by table, because the tables were already there: `user-service`, `order-service`, `order-item-service`. A few months later orders need a discount field. Four services have to change, and they have to be deployed in the right order. Creating one order goes through 6 synchronous calls, and one slow hop makes the whole order slow.

The team now has every difficulty of a distributed system, but not the independent deploys it split the monolith for. This result is called a distributed monolith.

## When to split a monolith into microservices

The biggest benefit of microservices is that each team deploys its own part when it wants to. With one team that benefit almost disappears, because there's no other team to wait for. The costs are there from the start: tracing a bug crosses several services, function calls become network calls, and data on two sides is sometimes out of step. Chain three services that each reach 99.9% and the whole chain drops to about 99.7%.

So I start with a monolith divided into modules, with ArchUnit in CI stopping one module from calling another's internal classes. When three or four teams have to wait for each other every day, or one part needs to scale or deploy at a very different pace from the rest, split. By then you also need CI/CD, tracing and someone on call.

## Finding service boundaries with bounded contexts and event storming

Take the word "product". To the catalog team it means a description with photos, to the warehouse a quantity in stock, and to pricing an amount of money. An area where a word keeps exactly one meaning is called a bounded context, and one service per context is a good place to start. To find the bounded contexts, have business people and engineers stick events ("Order placed", "Paid") on a wall in time order and see which ones form a group. That session is called event storming.

Once you have draft boundaries, check them. Open `git log` and see whether parts that change together are in the same service. Then look for operations that must be complete within one transaction: an order and its lines certainly are, so they stay together. When in doubt, keep the service large, because splitting it later is cheaper than merging two you've already separated.

When you split a service, split its data as well. If `report-service` reads `order-service`'s tables directly, the report fails as soon as the other side renames a column. Have it call an API, or listen to events and keep a copy, accepting a delay of a few seconds.

## Splitting a monolith gradually with the strangler fig and a gateway

The first part to split off should be one that few other modules depend on, like sending mail. If it breaks the impact is small, and the whole team gets to practise the pipeline, tracing and being on call. A core part like User is needed by many modules and carries more risk, so move it step by step. Put a gateway in front of both versions:

```yaml
# Spring Cloud Gateway: strangler fig for the User module
# This prefix exists since Gateway 4.3; older versions use spring.cloud.gateway.routes
spring.cloud.gateway.server.webflux.routes:
  - id: users-v2
    uri: http://user-service            # new service, gradually takes traffic
    predicates: [Path=/api/v2/users/**]
  - id: users-v1
    uri: http://monolith                # old module, still the writer at first
    predicates: [Path=/api/v1/users/**]
```

Replacing a system bit by bit like this is called the strangler fig. For User it goes through these steps:

1. The User service receives a copy of the `users` table through CDC. The monolith is still where writes go.
2. The gateway sends an extra copy of each read request to v2, drops the answer, and only logs the differences (shadow reads).
3. When both versions give the same answers, move reads to v2: 1%, 10%, then 100%.
4. Move writes. The User service publishes `UserUpdated`, and the monolith listens so its own data doesn't go stale.
5. When the gateway log shows nobody calling v1, remove the old module.

Each step can be undone with a configuration flag, which is the main reason to go step by step even though it takes longer. If the services run on Kubernetes, it already takes care of finding addresses and balancing load, so there's no need for Eureka. Timeouts and circuit breakers on each call are still up to you.

When one operation has to write data in two services, you face a distributed transaction. [Part 2](https://steelreed.com/en/posts/distributed-transaction-saga-2pc-outbox/) explains how to handle it.

## Exercises

### Exercise 1: Choose the order for splitting a social-network monolith

The monolith has User, Post, Reaction, Comment, Feed, Mail and Search. 25 people in 4 groups. Feed and Search carry heavy load. The AI proposes "7 modules into 7 services this sprint". In what order would you split, and how do you divide the data?

::::deep[Solution to Exercise 1]
First divide the monolith into modules, with ArchUnit in CI, and use `git log` to see which modules tend to change together.

Split off Mail/Notification first. It only listens to `CommentCreated` and `UserFollowed`, and it's a good place to practise the pipeline, tracing and the outbox. Next comes User, with v1 and v2 side by side; the other modules keep a small copy with the name and avatar, updated through `UserUpdated`.

After that, Search and Feed. They need to scale very differently from the rest, and their data can be rebuilt from events.

Keep Post, Reaction and Comment together as Content, because they change together and one group works on them. Splitting all 7 at once leaves 4 groups running 7 systems, and almost certainly a distributed monolith.
::::

### Exercise 2: Fix three signs of a distributed monolith

A system shows three signs: every feature needs 4 services deployed in order; a `shop-common` library holds the `Order` and `User` entities; `report-service` reads `order-service`'s database directly. How do you fix each one?

::::deep[Solution to Exercise 2]
Having to deploy in order means those services change together. Merge them, or evolve the APIs in a backward-compatible way (add new fields, keep the old ones) so either side can go first.

Drop the shared entities. Each service defines its own model, and they share only contracts such as OpenAPI and event schemas.

Let `report-service` listen to events and build its own read tables, or call the API.
::::

## Useful phrases for interviews

- "Microservices mostly solve an organizational problem: many teams stepping on each other in one codebase."
- "I'd start with a modular monolith and enforce the module boundaries with ArchUnit."
- "A good starting point is one bounded context per service."
- "Event storming surfaced three subdomains we had lumped together."
- "High cohesion means things that change together live together."
- "Whatever has to be consistent in one transaction stays inside one service."
- "We used the strangler fig pattern behind the gateway and ran v1 and v2 side by side."
- "Shadow traffic let us compare v1 and v2 responses safely before we shifted any reads."
- "Each service owns its data; nobody queries another service's tables."
- "If every release needs four services deployed in order, it's a distributed monolith."
