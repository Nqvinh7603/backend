---
title: "Microservices: when to split, finding service boundaries, and carving up a monolith step by step"
description: "The pros and cons of microservices, the core components and the extras, the path from event storming to bounded contexts, six rules for splitting services, running old and new side by side, and data ownership."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [microservices, bounded-context, service-discovery, api-gateway, strangler-fig]
---

> **Microservices in system design** series: **1. Service boundaries** · [2. Distributed transactions: 2PC, saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox)

Wrong boundaries are the most expensive mistake in microservices: services call each other constantly, every feature touches five repos, transactions span several databases. This post goes from "should we split at all?" to finding boundaries and carving up a monolith without breaking daily deploys. Tactical DDD (aggregates, packages) is in [DDD and package structure](/en/posts/ddd-va-cau-truc-package).

:::summary
- Microservices buy independent deploys and autonomous teams; you pay with operations, harder testing, network latency, inconsistent data.
- Core components: service discovery, API gateway, load balancer; Kubernetes covers most of it.
- Boundaries: event storming → subdomains → bounded contexts; start with **one bounded context = one service**.
- Split coarse first, then fine; keep whatever needs one transaction inside one service.
- Split peripheral first (low risk) or core first; run old and new side by side behind API v1/v2.
- Trap #1: splitting by table or technical layer gives a "distributed monolith": separate deploys, but nothing can change on its own.

**Picture it:** a monolith is one big house; microservices are a row of townhouses. Each can be renovated on its own, but build a wall through the living room and you walk out into the street every day to reach the other half.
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

## 1. Should you use microservices at all

**Key idea:** microservices solve an organizational problem (many teams editing one codebase) more than a technical one; a small team on a new product usually moves faster with a modular monolith.

| Pros | Cons |
| --- | --- |
| Independent deploys | Operations: monitoring, cross-service debugging, infrastructure cost |
| Each team owns a service | Testing: contract tests, an integration environment |
| Scale the hot parts separately | Latency: network calls instead of function calls |
| Pick the right tech for each problem | Data is inconsistent across databases |
| Fault isolation (if designed well) | |

:::tradeoff[Modular monolith or microservices]{level=senior}
| | Modular monolith | Microservices |
| --- | --- | --- |
| What | One deploy, modules with clear boundaries (enforced with ArchUnit) | Many deploys |
| Worth it when | Default: transactions, joins and refactoring stay easy | ≥ 3–4 teams stepping on each other, very different scaling/release rhythm, fault or security isolation |

The safe path: modular monolith first; with the right module boundaries, turning a module into a service is just moving where it runs.
:::

::::deep[Pros, cons and the modular monolith in detail]
- Independent deploys: changing one service doesn't redeploy the whole system. Fits the org: each team owns a service, less coordination. Fault isolation: one dead service doesn't take down everything.
- Modular monolith: separate packages, calls only through interfaces.
::::

## 2. The components of a microservices system

**Key idea:** many services need a way to find each other, one entry point, load distribution and cross-service observability; without these, they're just more problems.

```mermaid
flowchart TD
  C[Client] --> GW[API Gateway]
  GW --> LB[Load balancer]
  LB --> S1a[Order #1]
  LB --> S1b[Order #2]
  GW --> S2[User service]
  S1a -. register, heartbeat .-> SD[Service discovery]
  S2 -. register, heartbeat .-> SD
  S1a --> DB1[(Order DB)]
  S2 --> DB2[(User DB)]
  S1a -->|event| MB[[Message broker]]
```


| Component | Does | Examples |
| --- | --- | --- |
| **API gateway** | Single entry point: authentication, rate limiting, version-based routing | Spring Cloud Gateway, Kong, Envoy |
| **Service discovery** | Services register and send heartbeats; callers ask "where is order?" | Eureka (client-side), Kubernetes Service (server-side) |
| **Load balancer** | Spreads requests, drops unhealthy instances | |
| **Extras** | Broker, logs/metrics, tracing, config/secrets, service mesh | Vault, Istio, Linkerd |

Kubernetes gives you discovery (DNS), load balancing (Service) and part of a gateway (Ingress/Gateway API), so on K8s you usually don't need Eureka.

:::pitfall[Chained synchronous calls can bring down the whole system]{level=mid}
Gateway → A → B → C at 99.9% each drops the chain to ~99.7%, latency adds up, and one slow service holds threads everywhere upstream. Put a timeout, circuit breaker and bulkhead on every call ([timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)); move steps that don't need an immediate answer to events.
:::

::::deep[Client-side vs server-side discovery, and the extras]
- The API gateway also aggregates responses.
- **Client-side** discovery: Eureka + Spring Cloud LoadBalancer, the client picks an instance. **Server-side**: Kubernetes Service, you call a DNS name and kube-proxy spreads the load.
- Extras: a message broker (async communication), logs and metrics, tracing ([distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry)), config and secret management (Vault, Kubernetes Secret), a service mesh (Istio, Linkerd: mTLS, retries and timeouts in a sidecar instead of in code).
- The chain example assumes 99.9% uptime per service.
::::

## 3. Finding service boundaries

**Key idea:** boundaries come from the business, not from tables or technical layers.

| # | Step | Output |
| --- | --- | --- |
| 1 | **Event storming + domain storytelling** | Clusters of events ("Order placed", "Payment received") reveal **subdomains** |
| 2 | **Bounded Context Canvas** | Purpose, language, owned data, commands in, events out |
| 3 | **Context map** | Upstream/downstream relationships and how contexts talk |
| 4 | **One bounded context = one service** | The starting point; split further if a context is too big |

A bounded context is a boundary inside which one model and vocabulary stay consistent: "Product" in Catalog (description, images) differs from Inventory (quantity, warehouse) and Pricing (price, promotions).

::::deep[Each boundary step in detail]
1. Event storming: business people and engineers stick events ("Order placed", "Payment received", "Order delivered") on a wall in time order, then retell the user's story.
2. Canvas: language means one word has one meaning inside the context; also write down dependencies.
3. Context map: customer–supplier, conformist, anti-corruption layer; communication via sync API or events.
4. Too big means several teams or very different load.

The process: discover subdomains, define bounded contexts, map their relationships, then turn each context into a service. In the Product example that's three contexts, three models, and possibly three services.
::::

## 4. Six rules for splitting services

**Key idea:** a business change usually touches one service, cross-service transactions are rare, and the split doesn't disrupt releases.

| # | Rule | Example |
| --- | --- | --- |
| 1 | **High cohesion, low coupling** | Order and Finance split because their changes rarely overlap |
| 2 | **Coarse first, fine later** | Start with "Commerce"; merging back costs more than splitting |
| 3 | **Limit distributed transactions** | An order and its lines in one service ([distributed transactions](/en/posts/distributed-transaction-saga-2pc-outbox)) |
| 4 | **Peripheral first** | Pull Mail out of a monolith (User, Post, Mail) |
| 5 | **Or core first** | User, which Post and Reaction both call |
| 6 | **Run side by side** | User module (API v1) and User service (API v2) behind the gateway: **strangler fig** |

:::tradeoff[Peripheral first or core first]{level=senior}
- **Peripheral first** (Mail, Notification, Report): low risk, quick wins, good when the team is new to microservices; but it doesn't fix the bottlenecked core.
- **Core first** (User, Catalog): paves the way for every later split; but high risk, so you need side-by-side running and a way back.
- Teams often do both: one peripheral service to practice the process, then the core.
:::

::::deep[Running v1/v2 side by side in detail: shadow traffic and result comparison]
Why each rule:
- Cohesion: things that change together live together. Coarse first: split again once the fault line is clear; merging two services back is much more expensive than splitting a big one.
- Transactions: whatever must be correct together in one transaction stays in one service; two services that interact but don't need a shared transaction make a good boundary.
- Peripheral: few dependencies, small blast radius if it breaks, and the team learns to run a new service. Core: later splitting Post or Reaction just means calling a stable service, not untangling circular dependencies. Core first cuts coupling early, risky because everything depends on it.
- Side by side: shift traffic to v2 gradually, compare results, fall back to v1 on errors; the new service slowly "strangles" the old part.

1. The gateway routes `/api/v1/users/**` to the monolith and `/api/v2/users/**` to the User service.
2. **Data sync**: at first the User service reads from a copy of the monolith's data (CDC from the `users` table). The monolith is still where writes happen.
3. **Shadow reads**: the gateway sends a copy of each read request to v2, doesn't return v2's result to the client, and only logs differences. Fix things until the difference is ~0.
4. **Shift reads**: 1% → 10% → 100% of read traffic goes to v2 (feature flag per user).
5. **Shift writes**: the User service becomes the write owner and publishes `UserUpdated` events. The monolith consumes them to update its own copy until the old module is removed.
6. **Remove v1** once nobody calls it (measured from gateway logs).

Every step can be rolled back with one config flag. That's why the "dual run" matters more than writing the new service fast.
::::

## 5. Data ownership

**Key idea:** each service owns its data (database per service); others read it through an API or a copy built from events, never by querying each other's tables.

With a shared database, changing a column means coordinating several teams, and independent deploys are gone.

| Reading another service's data | When | Cost |
| --- | --- | --- |
| Sync API call | You need the latest data, calls are rare | If the other service is down, you fail |
| Copy from events (event-carried state transfer) | Read-heavy, a few seconds of lag is fine | Stale data; duplicate and out-of-order events |
| Replicated cache | Small reference data that rarely changes | Same as above, plus a startup dependency |

Screens combining several services ("my orders") use a **CQRS read model**: one service listens to events and builds a pre-joined read table; writes still go through the owning service.

:::pitfall[The distributed monolith]{level=senior}
Signs: one feature needs four services deployed in order; services read each other's tables; one request makes six synchronous hops; a "common" library holds shared entities. Fix: merge services that always change together, move communication to events.
:::

::::deep[Shared schemas and read models]
- With a shared database every service depends on every other service's schema. A sync API call is runtime coupling.
- Read model example: "my orders" with product names and delivery status; the read-model service listens to everyone's events and builds its own read table.
- A distributed monolith makes you pay every cost of microservices and get none of the benefits.
::::

## Exercises

### Exercise 1: Splitting a social network monolith

**Problem:** a Spring Boot monolith has the modules User, Post, Reaction, Comment, Feed, Mail and Search. The team is 25 people in 4 groups. Feed and Search take heavy load; Post and Reaction are write-heavy. Propose a split order, data boundaries, and a side-by-side plan.

::::deep[Solution to Exercise 1]
- **Step 0**: make it a modular monolith: one package per module, no cross-calls except through interfaces, ArchUnit in CI. Measure which modules change together (git log) to find the real boundaries.
- **Step 1, peripheral**: extract **Mail/Notification** (listens to `CommentCreated`, `UserFollowed`). Practice the deploy pipeline, tracing and the outbox.
- **Step 2, core**: extract **User/Identity** with a v1/v2 side-by-side run. Other modules keep `user_id` plus a small copy (name, avatar) updated through `UserUpdated` events.
- **Step 3, by load**: extract **Search** (Elasticsearch, listens to Post events) and **Feed** (fan-out, Redis). These two scale on a very different rhythm from the rest.
- **Keep together**: Post, Reaction and Comment start as one **Content** service. They change together, belong to the same group, and reaction counters are tied to posts. Split further only with a clear reason.
- **Data**: one schema/DB per service. Feed and Search are read models that can be rebuilt from events.
- **Teams**: Identity + Notification (1 group), Content (1), Feed (1), Search + platform (1), matching the service boundaries.
::::

## Remember

- [ ] Explain the pros and cons of microservices and when a modular monolith is better.
- [ ] List the core components, the extras, and what Kubernetes already handles.
- [ ] Describe the path from event storming to bounded contexts to services.
- [ ] Explain the six splitting rules and the v1/v2 side-by-side pattern.
- [ ] Spot the signs of a distributed monolith.
- [ ] Know the three ways to read another service's data and the cost of each.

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
