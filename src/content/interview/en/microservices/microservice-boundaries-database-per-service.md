---
title: "How do you define microservice boundaries, and why should each service own its database?"
level: mid
access: free
order: 20
tags: [microservices, ddd, bounded-context, database]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, strangler-fig-monolith-migration, sync-vs-async-service-communication]
---

## Short answer

Boundaries come from **the business**, not from tables or technical layers: find subdomains (**event storming**), define **bounded contexts**, and start with one service per context **owned by one team**. Each service **owns its data**, because a shared database turns the schema into **an implicit contract** and kills independent deployment.

## 1. How do you find boundaries?

1. **Event storming** with people who know the business: list domain events (`OrderPlaced`, `PaymentCaptured`), group them by shared language.
2. Each group is a **bounded context**: inside it a word like "Product" has **exactly one meaning**.
3. Draw a **context map**: who is upstream, who is downstream, where an anti-corruption layer (shielding your model from the other side's) is needed.

## 2. What are the signs of a good boundary?

- A business change usually **touches only one service**.
- **Few cross-service transactions**; if every flow needs a long saga, the boundary may be wrong.
- **One team owns the service fully**: code, data, on-call.
- Avoid splitting by table (`user-service`, `address-service`) or by layer (`validation-service`): you get dense call chains.

## 3. Why not share a database?

| When tables are shared | Consequence |
|---|---|
| Changing a column | Everyone must coordinate → no independent deploys |
| One service runs a heavy query | Every service slows down |
| Anyone can write | Nobody truly owns the invariants |

## 4. How do other services get the data?

- Through an **API**, or a **local copy** updated from events (accepting a few seconds of lag).
- "Separate" can be just **a separate schema or user** on the same cluster, as long as nobody reads another service's data directly.

## Summary

- Business-driven boundaries: event storming → bounded contexts.
- One team fully owns one service.
- Database per service: nobody reads or writes another's tables directly.
- Cross-service data via APIs or event-fed copies.

## Follow-up questions

- **Reports that join data from many services?** A read model/CQRS, or a data warehouse fed by CDC.
- **How do boundaries relate to teams?** They mirror team structure (Conway's law); an oversized context gets split further by load or by team.
- **Trap:** "Smaller services are always better." Too small and you get a distributed monolith with dozens of network calls per request.

::::deep[Enforcing boundaries automatically in a modular monolith]
Before splitting into services, let a machine hold the boundaries: **ArchUnit** tests like "package `order` must not import `payment.internal`", or **Spring Modulith** declaring modules and verifying cross-module access, with tests per module. Once a boundary has stood for months without violations, splitting that module into a service is far less risky.
::::
