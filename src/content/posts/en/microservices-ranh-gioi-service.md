---
title: "Microservices: when to split, finding service boundaries, and carving up a monolith step by step"
description: "The pros and cons of microservices, the core components and the extras, the path from event storming to bounded contexts, six rules for splitting services, running old and new side by side, and data ownership."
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
```mermaid
flowchart LR
  E["Event storming"] --> SD["Subdomain"] --> BC["Bounded context"] --> S["One context = one service"]
  S -.->|"split by table, by layer"| DM["Distributed monolith"]
```

- Microservices buy independent deploys and autonomous teams, paid for with operations, harder testing, network latency, inconsistent data.
- Boundaries: event storming → subdomain → bounded context; start with **one bounded context = one service**.
- Split big services first, then smaller; what needs a shared transaction stays in one service.
- Each service owns its data; run old and new side by side behind a gateway (strangler fig).
- Trap number one: splitting by table or technical layer gives a "distributed monolith": deployed separately, yet nothing can change alone.

**Read on if:** every feature touches five repos and deploys in a fixed order.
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

## 1. The problem

A team splits the monolith by table: `user-service`, `order-service`, `order-item-service`. Adding a discount field means deploying 4 services in order; creating one order takes 6 synchronous calls.

## 2. Key idea

Microservices solve an **organisational** problem (many teams editing one codebase) more than a technical one.

| Pros | Cons |
| --- | --- |
| Independent deploys, one team owns one service | Operations: monitoring, debugging across services |
| Scale the hot part separately | Network latency; a chain of 99.9% hops drops to ~99.7% |
| Fault isolation (if designed right) | Inconsistent data across databases |

| Architecture | Use when | Don't use when |
| --- | --- | --- |
| **Modular monolith** (clear modules, checked with ArchUnit) | the default; small teams, new products | many teams trip over each other daily |
| **Microservices** | ≥ 3–4 teams, very different scaling/deploy rhythms, fault isolation needed | no CI/CD, tracing or ops people yet |

### 2.1 How do you find boundaries?

Boundaries come from the **business**, not from tables or technical layers. **Event storming**: domain experts and engineers stick events ("Order placed", "Paid") on a wall in time order; clusters of events reveal **subdomains**. A **bounded context** is a boundary within which one model and vocabulary stay consistent: "Product" in Catalog (description, images) differs from Inventory (quantity) and Pricing (price).

### 2.2 Rules for splitting

- **High cohesion, low coupling**: things that change together live in one service.
- **Big first, small later**: merging two split services costs more than splitting one big one.
- **Limit distributed transactions**: an order and its lines stay in one service.
- **Periphery first** (Mail) to practise the process; or **core first** (User) to clear the way, at higher risk.
- **Run side by side**: the old module (API v1) and the new service (v2) behind a gateway, shifting traffic gradually, reversible: the **strangler fig**.
- **Each service owns its data**: others read through an API or a copy built from events, never querying each other's tables.

## 3. Worked example

Kubernetes already provides discovery and load balancing, so you usually don't need Eureka. What's left is routing for the side-by-side run:

```yaml
# Spring Cloud Gateway: strangler fig for the User module
# Gateway 4.3+ (Spring Cloud 2025.0): the prefix is spring.cloud.gateway.server.webflux.routes
spring.cloud.gateway.routes:
  - id: users-v2
    uri: http://user-service            # new service, gradually takes traffic
    predicates: [Path=/api/v2/users/**]
  - id: users-v1
    uri: http://monolith                # old module, still the writer at first
    predicates: [Path=/api/v1/users/**]
```

::::deep[Steps for the v1/v2 side-by-side run]
1. The gateway routes v1 to the monolith and v2 to the User service.
2. **Sync data**: the User service reads a copy via CDC on the `users` table; the monolith is still the writer.
3. **Shadow reads**: the gateway mirrors read requests to v2 without returning its results, logging differences until they reach ~0.
4. **Shift reads**: 1% → 10% → 100% to v2 behind a feature flag.
5. **Shift writes**: the User service becomes the writer and publishes `UserUpdated`; the monolith listens until the old module is removed.
6. **Remove v1** when gateway logs show nobody calls it.

Every step reverts with one config flag. Synchronous call chains need timeouts, circuit breakers and bulkheads on each call.
::::

## 4. Working with AI

**Delegate to AI:** turning event-storming notes into a table, writing ArchUnit rules, gateway and CDC configuration.

**Check yourself:**

- [ ] Service boundaries follow the business, not tables or layers.
- [ ] No service reads another service's tables directly.
- [ ] No "common" library holding shared entities.
- [ ] A feature usually touches one service; deploys need no fixed order.

## 5. Exercises

### Exercise 1: Split a social-network monolith

The monolith has User, Post, Reaction, Comment, Feed, Mail, Search. 25 people in 4 teams. Feed and Search carry heavy load. AI proposes "7 modules into 7 services this sprint". Propose an order and data boundaries.

::::deep[Solution to Exercise 1]
- **Step 0:** a modular monolith with ArchUnit in CI; use git log to see which modules change together.
- **Step 1, periphery:** split **Mail/Notification** (listening to `CommentCreated`, `UserFollowed`) to practise the pipeline, tracing and outbox.
- **Step 2, core:** split **User** with a v1/v2 side-by-side run; other modules keep a small copy (name, avatar) via `UserUpdated`.
- **Step 3, by load:** **Search** (listening to Post events) and **Feed**: very different scaling, read models rebuildable from events.
- **Keep together:** Post, Reaction, Comment as **Content**: they change together and belong to one team.
- 7 services at once means 4 teams running 7 systems, and almost certainly a distributed monolith.
::::

### Exercise 2: Spot the distributed monolith

Three signs: a feature deploys 4 services in order; a `shop-common` library holds `Order` and `User` entities; `report-service` reads `order-service`'s DB directly. How do you fix each?

::::deep[Solution to Exercise 2]
- **Ordered deploys:** those services change together, so merge them; or evolve APIs backward-compatibly (add fields, keep old ones) so they deploy independently.
- **Shared entities:** each service defines its own model; share only contracts (OpenAPI, event schemas).
- **Direct DB reads:** `report-service` listens to events and builds its own read model, or calls the API.
::::

## Summary

- Microservices solve an organisational problem; the default is a modular monolith.
- Boundaries follow the business: event storming → bounded context → service.
- Big first, small later; what needs one transaction stays in one service.
- Each service owns its data; split gradually with the strangler fig.
- Splitting by table or layer gives a distributed monolith.

Next: [Part 2: Distributed transactions: 2PC, saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox).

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
