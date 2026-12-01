---
title: "How do a monolith and microservices differ, and when should you split?"
level: junior
access: free
order: 110
subtopic: boundaries
tags: [microservices, monolith, architecture]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, strangler-fig-monolith-migration, sync-vs-async-service-communication]
quiz:
  question: "A 5-dev startup with one product and low load wants microservices because it sounds more modern. Best advice?"
  options:
    - "Split from day one, because splitting later is much harder"
    - "Split by technical layer: one controller service, one DB service"
    - "Split into services but share one DB to keep transactions"
    - "Keep a modular monolith; split for many teams or different scaling"
  answer: 3
  why: "Microservices trade code complexity for distributed complexity; the reasons to split are organizational (teams needing independent deploys) or different scaling needs. Splitting by layer or sharing a DB just builds a distributed monolith."
---

## Short answer

A **monolith** deploys as one unit, calls are method calls, one shared transaction; **microservices** split into **independently deployed** services, each **owning its data**, calling each other over the network. Split when **many teams need independent deploys** or parts **need to scale differently**, not because it's "more modern".

```mermaid
flowchart TD
  S["New project"] --> M["Modular monolith"]
  M --> Q["Measurable reason to split?"]
  Q -->|"teams wait on deploys"| T["Split along team lines"]
  Q -->|"one part's load differs"| X["Split it, scale separately"]
  Q -->|"not measured yet"| O["Measure, optimize first"]
```

**3 points to say:**

1. Microservices trade **complexity in code** for **distributed complexity**: slow and failing networks, lagging data, debugging across services.
2. The reason to split is **organizational** first (Conway's law, many teams), then **different scaling**; start with a **modular monolith**.
3. Avoid a **distributed monolith**: having to **deploy several services together** is the clearest sign.

## 1. How do they differ?

| Criterion | Monolith | Microservices |
|---|---|---|
| Deploy | One artifact | One pipeline per service |
| Calls | Method calls, nanoseconds | HTTP/gRPC/messages, milliseconds, can fail |
| Transactions | ACID in one DB | Sagas, outbox, eventual consistency |
| Scaling | Scale the whole thing | Scale the hot parts alone |
| Failures | One memory leak takes down the whole app | A failure stays inside one service (given timeouts, breakers) |
| Technology | One stack | Each service can pick its own stack |
| Operations | Simple | Discovery, tracing, CI/CD, on-call per service |

## 2. What do you trade for what?

- You swap **complexity in code** for **distributed complexity**: slow and failing networks, lagging data, debugging across services.
- The real benefits: **team autonomy** (change and deploy without waiting) and **isolation of failures/scaling**.
- Give the **organisational** reason (Conway's law, number of teams) before the technical one.

## 3. How should a new project start?

- A **modular monolith**: clear module boundaries (separate packages, no access to each other's tables).
- Split a module into a service when there's **a measurable reason**.

## 4. What is a distributed monolith?

Many services that are still **tightly coupled**, the worst of both. Signs:

- A feature requires **deploying several services together, in order**.
- Services **read each other's tables**; long synchronous call chains.
- **A shared library containing entities**.

Fix: **merge** services that always change together, move communication to **events**, give each service its own data, add **contract tests**.

## 5. Which situation calls for which?

| Situation | Choose |
|---|---|
| Startup, small team, still testing the idea | Modular monolith |
| Many teams editing one codebase, waiting on each other to deploy | Split along team boundaries |
| One part has very different load (on sale days only order and payment are hot) | Split that part, scale it alone |
| The monolith is slow but the bottleneck isn't measured | Measure and optimize first, don't split yet |

## Follow-up questions

- **How do you split a running monolith?** Strangler fig: intercept routes one by one at the gateway and move them to new services.
- **Concrete operating costs?** Tracing, centralised logging, a service mesh or gateway, on-call per service.
- **Trap:** "Microservices make the system faster." Every network hop adds latency and a failure point.

::::deep[Quick maths on the cost of a network hop]
An in-process method call takes nanoseconds; an HTTP call within a datacenter takes ~0.5–1 ms plus serialisation, and can time out. A request passing through 5 services sequentially adds several ms in the good case, and availability multiplies: five 99.9% services give ~99.5%. That's why good boundaries keep the main flow within as few services as possible.
::::

::::deep[What to have before splitting off the first service]
If you only build the platform after splitting, the first incident will be very hard to untangle. At minimum, have:

- **Per-service CI/CD** and environments created from code.
- **A shared entry point**: an API gateway or Ingress handling TLS, authentication, rate limiting.
- **Discovery and central configuration**: on Kubernetes, Service + ConfigMap/Secret; outside it, Eureka/Consul + a config server.
- **Observability**: centralised logs with a `traceId`, metrics, distributed tracing.
- **A message broker** (Kafka, RabbitMQ) if there are asynchronous flows, plus an outbox.

A rough yardstick: for a team under about 10 people with a product still finding its shape, a modular monolith is almost always cheaper.

**Polyglot** (a language per service) has a price too: every stack adds its own libraries, build, debugging and on-call knowledge. Most teams pick one main stack and make exceptions only with a clear reason (say, Python for ML).
::::
