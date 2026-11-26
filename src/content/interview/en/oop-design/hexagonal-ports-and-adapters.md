---
title: "What is hexagonal architecture (ports and adapters), and what fundamentally separates onion/clean from layered?"
level: mid
access: free
order: 290
tags: [architecture, hexagonal, clean-architecture]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [dependency-inversion-vs-injection, layered-architecture-entity-dto, domain-model-vs-jpa-entity, adapter-pattern-vs-facade-decorator]
---

## Short answer

Hexagonal puts the domain/application at the center and talks to the outside world through **ports** (interfaces defined by the core) and **adapters** (concrete implementations: REST controllers, Kafka consumers, JPA repositories, HTTP clients). Inbound (driving) ports are the use cases the core offers; outbound (driven) ports are what the core needs (store orders, send mail). The key difference of onion/clean versus layered: dependencies point **inward** — the domain doesn't depend on the DB or framework; the DB is a detail on the outer ring.

## Deep dive

```text
adapter.in.web   -> application.port.in  (PlaceOrderUseCase)
                    application.service  (PlaceOrderService)
                    domain               (Order, Money)
                    application.port.out (OrderRepository, PaymentPort)
adapter.out.jpa  -> implement OrderRepository
adapter.out.stripe -> implement PaymentPort
```

### Persisting data without the domain depending on the DB
The domain/application defines `OrderRepository` in business language (`save(Order)`, `findById(OrderId)`), with no `Pageable` or JPA annotations. A persistence adapter implements it and maps to JPA entities. That is Dependency Inversion: the interface lives in the core, the implementation at the edge. The repository interface sits next to the domain/aggregate it stores, not in an infrastructure package.

| | Layered | Hexagonal/onion/clean |
|---|---|---|
| Dependencies | Top-down, business → persistence | Toward the domain |
| Domain knows the DB? | Usually (JPA entities) | No |
| Testing the core | Needs a DB or JPA mocks | Plain-Java fake adapters |

### Functional core, imperative shell
Push decision logic into pure functions (take data, return results/decisions) and let a thin shell do I/O (read DB, call APIs, write). The core is covered by fast unit tests without mocks; the thin shell by a few integration tests (Testcontainers).

## Tips & follow-ups

- Hexagonal, onion and clean are variants of one idea; don't argue names, talk about the dependency rule.
- Cost: more interfaces and mapping; for simple CRUD it isn't worth it.
- Senior angle: enforce the discipline with ArchUnit/Spring Modulith rather than relying on review.
- **Common misconception:** "Hexagonal requires an interface for everything." You only need ports at boundaries with I/O or where substitution matters.
