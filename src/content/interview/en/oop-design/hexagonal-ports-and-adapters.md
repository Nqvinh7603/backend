---
title: "What is hexagonal architecture (ports and adapters), and what fundamentally separates onion/clean from layered?"
level: mid
access: free
order: 620
subtopic: architecture
tags: [architecture, hexagonal, clean-architecture]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [dependency-inversion-vs-injection, layered-architecture-entity-dto, domain-model-vs-jpa-entity, adapter-pattern-vs-facade-decorator]
---

## Short answer

**Hexagonal** puts the domain/application in the center and talks to the outside through **ports** (interfaces the core defines) and **adapters** (implementations at the edge). Unlike layered, **dependencies point inward**: the domain knows nothing about the DB or framework.

```mermaid
flowchart TD
  C["REST controller<br/>driving adapter"] --> I["Inbound port: use case"]
  I --> D["Domain, application"]
  D --> O["Outbound port: interface"]
  J["JPA, Kafka adapter"] -->|"implements"| O
```

**3 points to say:**

1. **Port = an interface the core defines**; **adapter** = an implementation at the edge (REST controller, Kafka consumer, JPA repository, HTTP client).
2. **Inbound ports** (driving) are the use cases the core offers; **outbound ports** (driven) are what the core needs (save orders, send mail).
3. **Dependencies point inward**; pure logic in the core, I/O in the shell (functional core, imperative shell).

## 1. What does the package structure look like?

```text
adapter.in.web     -> application.port.in  (PlaceOrderUseCase)
                      application.service  (PlaceOrderService)
                      domain               (Order, Money)
                      application.port.out (OrderRepository, PaymentPort)
adapter.out.jpa    -> implement OrderRepository
adapter.out.stripe -> implement PaymentPort
```

## 2. How does layered differ from hexagonal?

| Criterion | Layered | Hexagonal/onion/clean |
|---|---|---|
| Dependencies | top-down, business → persistence | toward the domain |
| Does the domain know the DB? | usually (JPA entities) | no |
| Testing the core | needs a DB or JPA mocks | plain-Java fake adapters |

Hexagonal, onion and clean are **variants of the same idea**; don't argue about names, talk about **the dependency rule**.

## 3. How does the domain persist data without depending on the DB?

- The core defines `OrderRepository` **in business language** (`save(Order)`, `findById(OrderId)`), with no `Pageable` or JPA annotations.
- **A persistence adapter** implements it, mapping to JPA entities.
- That's **Dependency Inversion**: the interface in the core, the implementation at the edge.
- The repository interface sits next to the aggregate it stores, **not in an infrastructure package**.

## 4. What is functional core, imperative shell?

- **Functional core**: decision logic as pure functions (data in, result/decision out). Tested with fast unit tests, no mocks.
- **Imperative shell**: a thin layer doing I/O (reading the DB, calling APIs, writing). Tested with a few integration tests (Testcontainers).

## Follow-up questions

- **What's the cost?** More interfaces and mapping; for simple CRUD it isn't worth it.
- **How do you keep the discipline?** ArchUnit/Spring Modulith in CI rather than relying on review alone.
- **Trap:** "Hexagonal requires an interface for everything." You only need ports at boundaries with I/O or a need to swap.
