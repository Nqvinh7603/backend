---
title: "Microservices: when to split, finding service boundaries, and carving up a monolith step by step"
description: "The pros and cons of microservices, the core components (API gateway, service discovery, load balancer) and the extras, the path from event storming to bounded contexts, six rules for splitting services, running old and new side by side, and data ownership."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [microservices, bounded-context, service-discovery, api-gateway, strangler-fig]
---

> **Microservices in system design** series: **1. Service boundaries** · [2. Distributed transactions: 2PC, saga, outbox](/en/posts/distributed-transaction-saga-2pc-outbox) · [3. Case study: a liveness system](/en/posts/thiet-ke-he-thong-liveness-heartbeat)

Wrong boundaries are the most expensive mistake in microservices. Services call each other all the time, every feature touches five repos, and transactions span several databases. This post goes from "should we split at all?" to finding boundaries and carving up a monolith without breaking daily deploys. Tactical DDD (aggregates, packages) is covered in [DDD and package structure](/en/posts/ddd-va-cau-truc-package).

:::summary
- Microservices buy you independent deploys and autonomous teams. You pay with operations, harder testing, network latency and inconsistent data.
- Core components: services, service discovery, API gateway, load balancer. Extras: broker, logs/metrics, tracing, config/secret management, service mesh. Kubernetes covers most of the core.
- Boundaries: event storming → subdomains → bounded contexts. A good starting point is **one bounded context = one service**.
- Split coarse first, then fine. Keep whatever needs one transaction inside one service.
- Split a peripheral service first (low risk), or a core service that many others depend on. Run the old module and the new service side by side behind API v1/v2.
- Trap #1: splitting by table or by technical layer gives you a "distributed monolith": separate deploys, but nothing can change on its own.

**Picture it:** a monolith is one big house; microservices are a row of townhouses. Each house can be renovated on its own, but if you build a wall through the middle of the living room, you have to walk out into the street every day to reach the other half.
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

**Key idea:** microservices solve an organizational problem (many teams editing one codebase) more than a technical one. A small team on a new product usually moves faster with a modular monolith.

| Pros | Cons |
| --- | --- |
| Independent deploys: changing one service doesn't redeploy the whole system | Operations: more things to monitor, cross-service debugging, infrastructure cost |
| Fits the org: each team owns a service, less coordination | Testing: you need contract tests and an integration environment |
| Scale the hot parts separately | Latency: network calls instead of function calls |
| Pick the right tech for each problem | Data is inconsistent across databases |
| Fault isolation: one dead service doesn't take down everything (if designed well) | |

:::tradeoff[Modular monolith or microservices]{level=senior}
- **Modular monolith**: one deploy, modules with clear boundaries (separate packages, calls only through interfaces, enforced with ArchUnit). Transactions, joins and refactoring all stay easy.
- **Microservices**: worth it when ≥ 3–4 teams keep stepping on each other, when one part needs a very different scaling or release rhythm, or when you need fault or security isolation.
- The safe path: modular monolith first. If the module boundaries are right, turning a module into a service is just moving where it runs.
:::

## 2. The components of a microservices system

**Key idea:** once you have many services, you need a way for them to find each other, a single entry point, load distribution, and cross-service observability. Without these, microservices are just more problems.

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

- **API gateway**: the single entry point for clients. It handles authentication, rate limiting, version-based routing and response aggregation. Examples: Spring Cloud Gateway, Kong, Envoy.
- **Service discovery**: services register themselves and send heartbeats; callers ask "where is order running right now?". It comes in two flavors: **client-side** (Eureka + Spring Cloud LoadBalancer: the client picks an instance) or **server-side** (Kubernetes Service: you call a DNS name and kube-proxy spreads the load).
- **Load balancer**: spreads requests across instances and drops unhealthy ones.
- **Extras**: a message broker (async communication), logs and metrics, tracing (see [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry)), config and secret management (Vault, Kubernetes Secret), and a service mesh (Istio, Linkerd: mTLS, retries and timeouts in a sidecar instead of in code).

Kubernetes gives you discovery (DNS), load balancing (Service) and part of a gateway (Ingress/Gateway API) out of the box, so on K8s you usually don't need Eureka.

:::pitfall[Chained synchronous calls can bring down the whole system]{level=mid}
Gateway → A → B → C. If each service has 99.9% uptime, the chain drops to ~99.7%, and latency adds up. One slow service holds threads in every service upstream. Put a timeout, circuit breaker and bulkhead on every call (see [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)), and move steps that don't need an immediate answer to events.
:::

## 3. Finding service boundaries

**Key idea:** boundaries come from the business, not from tables or technical layers. The process: discover subdomains, define bounded contexts, map the relationships between them, then turn each context into a service.

1. **Event storming + domain storytelling**: business people and engineers stick events ("Order placed", "Payment received", "Order delivered") on a wall in time order, then retell the user's story. Clusters of events reveal the **subdomains**.
2. **Bounded Context Canvas**: for each context, write down its purpose, its language (one word has one meaning inside the context), the data it owns, the commands coming in, the events going out, and its dependencies.
3. **Context map**: draw the relationships between contexts (who is upstream, who is downstream; customer–supplier, conformist, anti-corruption layer) and how they talk (sync API, events).
4. **One bounded context = one service** is the starting point. If a context is still too big (several teams, very different load), split it further.

A bounded context is a boundary inside which one model and one vocabulary stay consistent. "Product" in Catalog (description, images) is not the same as "Product" in Inventory (quantity, warehouse) or in Pricing (price, promotions). That's three contexts, three models, and possibly three services.

## 4. Six rules for splitting services

**Key idea:** split so that a business change usually touches only one service, cross-service transactions are rare, and the split doesn't disrupt daily releases.

1. **High cohesion, low coupling**: things that change together live together. Order and Finance are two services because their changes rarely overlap.
2. **Coarse first, fine later**: start with a big service (say "Commerce") and split again once the fault line is clear. Merging two services back is much more expensive than splitting a big one.
3. **Avoid or limit distributed transactions**: whatever must be correct together in one transaction (an order and its lines) stays in one service. Two services that interact but don't need a shared transaction make a good boundary. See [the distributed transactions post](/en/posts/distributed-transaction-saga-2pc-outbox).
4. **Split a peripheral service first**: for example, pull Mail out of a monolith (User, Post, Mail) first. Few dependencies, small blast radius if it breaks, and the team learns how to run a new service.
5. **Or split a core service first**: User is what Post and Reaction both call. Pull User out first, and later splitting Post or Reaction just means calling a stable service, not untangling circular dependencies.
6. **Run side by side at first**: keep the User module in the monolith (API v1) and the new User service (API v2) running at the same time behind the gateway. Shift traffic to v2 gradually, compare results, and fall back to v1 on errors. This is the **strangler fig** pattern: the new service slowly "strangles" the old part.

:::tradeoff[Peripheral first or core first]{level=senior}
- **Peripheral first** (Mail, Notification, Report): low risk and quick wins, good when the team isn't used to running microservices yet. But it doesn't fix the core that's actually the bottleneck.
- **Core first** (User, Catalog): paves the way for every later split and cuts coupling early. But the risk is high because everything depends on it, so you need side-by-side running and a way back.
- Teams often do both: one peripheral service to practice the process, then the core.
:::

::::deep[Running v1/v2 side by side in detail: shadow traffic and result comparison]
1. The gateway routes `/api/v1/users/**` to the monolith and `/api/v2/users/**` to the User service.
2. **Data sync**: at first the User service reads from a copy of the monolith's data (CDC from the `users` table). The monolith is still where writes happen.
3. **Shadow reads**: the gateway sends a copy of each read request to v2, doesn't return v2's result to the client, and only logs differences. Fix things until the difference is ~0.
4. **Shift reads**: 1% → 10% → 100% of read traffic goes to v2 (feature flag per user).
5. **Shift writes**: the User service becomes the write owner and publishes `UserUpdated` events. The monolith consumes them to update its own copy until the old module is removed.
6. **Remove v1** once nobody calls it (measured from gateway logs).

Every step can be rolled back with one config flag. That's why the "dual run" matters more than writing the new service fast.
::::

## 5. Data ownership

**Key idea:** each service owns its data (database per service). Other services read it only through an API or through a copy built from events. They never query each other's tables directly.

With a shared database, every service depends on every other service's schema. Changing a column means coordinating several teams, and independent deploys are gone. There are three ways to read another service's data:

| Approach | When | Cost |
| --- | --- | --- |
| Sync API call | You need the latest data, and calls are rare | Runtime coupling: if the other service is down, you fail |
| Local copy from events (event-carried state transfer) | Read-heavy, a few seconds of lag is fine | Stale data; you must handle duplicate and out-of-order events |
| Replicated cache | Small reference data that rarely changes | Same as above, plus a startup dependency |

Queries that combine several services (a "my orders" screen with product names and delivery status) use a **CQRS read model**: one service listens to everyone's events and builds its own pre-joined read table. Writes still go through the owning service.

:::pitfall[The distributed monolith]{level=senior}
Signs: one feature needs four services deployed together in a specific order; services read each other's tables; a single request makes six synchronous hops; a "common" library holds shared entities. You pay every cost of microservices and get none of the benefits. The fix: merge services that always change together, and move communication to events.
:::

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

- Explain the pros and cons of microservices and when a modular monolith is better.
- List the core components, the extras, and what Kubernetes already handles.
- Describe the path from event storming to bounded contexts to services.
- Explain the six splitting rules and the v1/v2 side-by-side pattern.
- Spot the signs of a distributed monolith, and know the ways to read another service's data.

## Interview questions

### Mid

:::interview[What is service discovery, and how do client-side and server-side differ?]{level=mid}
**Service discovery is how a service finds the addresses of another service's live instances, because IPs change all the time as things scale and restart.**

Client-side: the client asks a registry (Eureka, Consul), then picks an instance and balances the load itself. Server-side: the client calls a fixed address (Kubernetes Service DNS, a load balancer) and the infrastructure picks the instance. On Kubernetes you usually go server-side.
:::

:::interview[What does an API gateway do?]{level=mid}
**It's the single entry point for clients: routing to services, authentication, rate limiting, API version switching, and sometimes aggregating several responses.**

Don't put business logic in the gateway. It turns into a new monolith that every team has to edit.
:::

:::interview[Why shouldn't several services share one database?]{level=mid}
**Because the schema becomes a hidden contract between services: changing a table needs everyone to coordinate, independent deploys are lost, and one heavy query from one service slows everyone down.**

Each service owns its data; others read it through an API or through a copy built from events.
:::

### Senior

:::interview[How do you decide on microservice boundaries?]{level=senior}
**From the business: event storming to find subdomains, define bounded contexts, draw a context map, then start with one context per service.**

To check a boundary: a business change usually touches only one service, cross-service transactions are rare, and one team owns it end to end. If a context is big, split it further by load or by team. Avoid splitting by table or by layer.
:::

:::interview[How would you break up a monolith that's running in production, step by step?]{level=senior}
**Modular monolith first, then strangler fig: carve out one part at a time behind the gateway, run old and new side by side, shift traffic gradually, and always keep a way back.**

Order: one peripheral service to practice the process, then a core service that many modules depend on. Data: sync with CDC at first, use shadow reads to compare results, shift reads first and writes after.
:::

:::interview[What signs tell you that you have a distributed monolith?]{level=senior}
**One feature needs several services deployed together in order, services read each other's tables, synchronous call chains are long, and a shared library holds entities.**

The fix: merge services that always change together, move communication to events, give each service ownership of its data, and add contract tests so APIs can change without lockstep deploys.
:::

:::interview[A screen needs data from 4 services. How do you avoid 4 synchronous calls per request?]{level=senior}
**Build a read model (CQRS): one service listens to the events of all 4, stores a pre-joined table for that screen, and answers in one query.**

The price is a few seconds of lag, plus handling duplicate and out-of-order events (versions, idempotency). If one part truly needs fresh data, make a separate sync call just for that part, with a timeout and a fallback value.
:::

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

---

Notes based on the System Design course (Ronin Engineer), rewritten in my own words.
