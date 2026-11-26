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

Boundaries come from the business domain, not from tables or technical layers: discover subdomains (event storming), define bounded contexts, and start with one context per service owned by one team. Each service owns its data because a shared database turns the schema into an implicit contract and kills independent deployment.

## Deep dive

### Finding boundaries

1. Event storming with domain experts: list domain events (`OrderPlaced`, `PaymentCaptured`) and group them by shared language.
2. Each group is a bounded context: inside it a word (say "Product") has exactly one meaning.
3. Draw a context map: who is upstream, who is downstream, which relationships need an anti-corruption layer.

Checks for a good boundary:
- A typical business change touches only one service.
- Few cross-service transactions; if every flow needs a long saga, the boundary is probably wrong.
- One team owns the service end to end (code, data, on-call).

Avoid splitting by table (`user-service`, `address-service`) or by layer (`validation-service`): you get chatty call chains.

### Database per service

When several services read and write the same tables:
- Changing a column requires coordinating everyone, so no independent deploys.
- One service's heavy query slows everyone down.
- Nobody really owns the data invariants.

Other services get data through an API, or keep a local copy updated from events (accepting a few seconds of lag). "Own" can just mean a separate schema or DB user on the same cluster, as long as nobody touches another service's data directly.

## Tips & follow-ups

- Follow-up: "What about reports that join data from many services?" → a read model/CQRS or a data warehouse fed by CDC.
- Senior angle: boundaries mirror team structure (Conway); split a large context further by load or by team.
- Mention automated enforcement: ArchUnit or Spring Modulith modules to block cross-module access while still a modular monolith.
- **Common misconception:** the smaller the service, the better. Too small and you get a distributed monolith with dozens of network calls per request.
