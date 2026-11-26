---
title: "How do a monolith and microservices differ, and when should you split?"
level: junior
access: free
order: 10
tags: [microservices, monolith, architecture]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, strangler-fig-monolith-migration, sync-vs-async-service-communication]
---

## Short answer

A monolith is one deployable unit where modules call each other in-process and share a single transaction. Microservices split the system into small, independently deployable services, each owning its data and talking over the network. Split when several teams need to deploy independently or parts have very different scaling needs, not because it is "more modern".

## Deep dive

| Criterion | Monolith | Microservices |
|---|---|---|
| Deploy | One artifact | One pipeline per service |
| Calls | Method call, nanoseconds | HTTP/gRPC/messages, milliseconds, can fail |
| Transactions | ACID in one DB | Saga, outbox, eventual consistency |
| Scaling | Scale the whole thing | Scale only the hot part |
| Operations | Simple | Needs discovery, tracing, CI/CD, on-call per service |

Microservices trade in-code complexity for distributed complexity: slow and failing networks, lagging data, debugging across services. The real benefits are **team autonomy** (change and deploy without waiting for anyone) and **fault/scale isolation**.

A sensible default for most new projects is a **modular monolith** with strict module boundaries (separate packages, no reading each other's tables), then extracting modules into services when there is a measurable reason.

### Distributed monolith

The worst of both worlds: many services that are still tightly coupled. Signs: one feature requires deploying several services together in a specific order, services read each other's tables, long synchronous call chains, a shared library containing entities. Fixes: merge services that always change together, move to events, give each service its own data, add contract tests.

## Tips & follow-ups

- Lead with organisational reasons (Conway's law, number of teams) before technical ones; that is what scores at senior level.
- Common follow-ups: "What are the signs of a distributed monolith?", "How would you split a running monolith?".
- Mention concrete operational costs: tracing, centralised logging, a gateway or service mesh, on-call per service.
- **Common misconception:** microservices automatically make the system faster. Every network hop adds latency and a failure point.
