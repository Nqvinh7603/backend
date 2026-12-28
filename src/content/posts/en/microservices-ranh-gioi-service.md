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
### Should you use microservices
Microservices solve an **organisational problem** (many teams editing one codebase) more than a technical one. A small team on a new product is usually faster with a **modular monolith**.

| You buy | You pay |
| --- | --- |
| Independent deploys | operations, monitoring many things |
| One team owns one service | contract tests, integration environments |
| Scale just the hot part | network latency, inconsistent data |

### The main components
With many services you need a way to find each other, a single entry point, load balancing and cross-service observability. Kubernetes already handles discovery and load balancing.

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

### Finding service boundaries
Boundaries come from the **business**, not from tables or technical layers. A good starting point: **one bounded context = one service**.

- Event storming surfaces the subdomains
- Bounded Context Canvas: purpose, language, data
- Context map: who's upstream, who's downstream
- "Product" in Catalog, Inventory and Pricing is three models

### Splitting a monolith gradually
Split **coarse first, fine later**; whatever needs one transaction stays in one service. Run old and new side by side behind the gateway (**strangler fig**).

```mermaid
flowchart TD
  A["Modular monolith + ArchUnit"] --> B["Split a peripheral: Mail"]
  B --> C["Split a core: User, v1/v2 in parallel"]
  C --> D["Shadow reads, compare diffs"]
  D --> E["Shift reads 1% → 100%, then writes"]
```

### Who owns the data
Each service owns its database; others read through an **API** or a **copy built from events**, never by querying each other's tables.

| Read via | Cost |
| --- | --- |
| Synchronous API call | if it's down, you fail |
| Copy from events | data a few seconds stale |
| CQRS read model | handle duplicate, out-of-order events |

### Remember
- Merging two services costs more than splitting one big one.
- Every split step must be reversible with a config flag.
- Three 99.9% services chained synchronously give about 99.7%.
- Keep business logic out of the gateway.
### Interview points
- How do you find boundaries? → Event storming, bounded contexts, a context map.
- Why not share a database? → The schema becomes a hidden contract; no independent deploys.
- A screen needs 4 services? → Build a CQRS read model from events.
### Common mistakes
- Splitting by table or by technical layer.
- Distributed monolith: one feature needs 4 services deployed in order.
- A "common" library holding entities shared across services.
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

They have taken on every difficulty of a distributed system. What they split for, deploying one part without asking anybody, they didn't get. The name for this is a distributed monolith.

## Count the teams first

The biggest benefit of microservices is that each team deploys its own part when it wants to. With one team, there's nobody to wait for. The costs, on the other hand, arrive at once: tracing a bug crosses several services, function calls become network calls, and data on two sides is sometimes out of step. Chain three services that each reach 99.9% and the whole chain drops to about 99.7%.

So I start with a monolith divided into modules, with ArchUnit in CI stopping one module from reaching into another's insides. When three or four teams get in each other's way every day, or one part needs to scale or deploy at a very different pace from the rest, split. By then you also need CI/CD, tracing and someone on call.

## The line runs through the word "product"

Ask the catalog people and a "product" is a description with photos. Ask the warehouse and it's a quantity. Ask pricing and it's an amount of money. An area where a word keeps exactly one meaning is called a bounded context, and one service per context is a good place to start. To see those areas, have business people and engineers stick events ("Order placed", "Paid") on a wall in time order and look at how they cluster. That session is called event storming.

Once you have a draft line, test it. Open `git log` and check whether things that change together are on the same side. Then look for operations that must be complete within one transaction: an order and its lines certainly are, so they stay together. When in doubt, stay big. Splitting a large service later is cheaper than merging two you've already separated.

Cut the service and you cut the data as well. If `report-service` reads `order-service`'s tables directly, one day the other side renames a column and the report dies. Have it call an API, or listen to events and keep a copy, accepting a delay of a few seconds.

## Mail first, User later

The first part to go should be something on the edge, like sending mail. If it breaks it hurts little, and the whole team gets to practise the pipeline, tracing and being on call. A core part like User opens the way for much of what follows but carries more risk, so don't move it overnight. Put a gateway in front of both versions:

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
3. When the differences are gone, move reads to v2: 1%, 10%, then 100%.
4. Move writes. The User service publishes `UserUpdated`, and the monolith listens so its own data doesn't go stale.
5. When the gateway log shows nobody calling v1, remove the old module.

Each step can be undone with a configuration flag, which is the main reason to put up with going slowly. If the services run on Kubernetes, it already takes care of finding addresses and balancing load, so there's no need for Eureka. Timeouts and circuit breakers on each call are still up to you.

Sooner or later one operation will have to touch two services. [Part 2](https://steelreed.com/en/posts/distributed-transaction-saga-2pc-outbox/) is about that.

## Exercises

### Exercise 1: Split a social-network monolith

The monolith has User, Post, Reaction, Comment, Feed, Mail and Search. 25 people in 4 groups. Feed and Search carry heavy load. The AI proposes "7 modules into 7 services this sprint". In what order would you split, and how do you divide the data?

::::deep[Solution to Exercise 1]
First divide the monolith into modules, with ArchUnit in CI, and use `git log` to see which modules tend to change together.

Split off Mail/Notification first. It only listens to `CommentCreated` and `UserFollowed`, and it's a good place to practise the pipeline, tracing and the outbox. Next comes User, with v1 and v2 side by side; the other modules keep a small copy with the name and avatar, updated through `UserUpdated`.

After that, Search and Feed. They need to scale very differently from the rest, and their data can be rebuilt from events.

Keep Post, Reaction and Comment together as Content, because they change together and one group works on them. Splitting all 7 at once leaves 4 groups running 7 systems, and almost certainly a distributed monolith.
::::

### Exercise 2: Spot the distributed monolith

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
