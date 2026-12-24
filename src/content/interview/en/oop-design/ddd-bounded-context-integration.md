---
title: "What is a bounded context, and how do two contexts communicate without tight coupling?"
level: senior
access: pro_only
order: 830
subtopic: ddd
tags: [ddd, bounded-context, integration]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, adapter-pattern-vs-facade-decorator, spring-eventlistener-vs-transactional]
quiz:
  question: "The Billing context needs product data from the Catalog context. Which integration does the page recommend?"
  options:
    - "Billing reads the `product` table in Catalog's database directly"
    - "Call Catalog's API or consume its events, translated by an anti-corruption layer"
    - "Share Catalog's `Product` class through a common library"
    - "Merge Catalog and Billing so there is a single `Product`"
  answer: 1
  why: "Contexts talk through a narrow contract (API, integration event) with an ACL translating the model. Sharing tables or entities couples them so a change on one side breaks the other."
  wrong:
    - "Reading the table ties Billing to Catalog's schema: a column change in Catalog breaks Billing."
    - "A shared class drags Billing along with every `Product` change in Catalog, though each side needs different fields."
    - "A product means different things in Catalog and in Billing; merging gives one bloated model serving both."
---

## Short answer

A **bounded context** is an area where **one model and its words mean the same thing**. Contexts talk through **APIs or events** with a **translation layer (ACL)**, **never shared DB tables or entities**.

```mermaid
flowchart TD
  P["The word Product"] --> C["Catalog: description, images"]
  P --> I["Inventory: stock per warehouse"]
  P --> B["Billing: price, tax"]
  C -->|"integration event"| A["ACL translates the model"]
  A --> B
```

**3 points to say:**

1. The same word means different things in each context.
2. Talk through APIs or events, not a shared DB.
3. A bounded context is not necessarily one service.

## 1. Why does the same word mean different things?

Like "guest" in a hotel: reception needs a name and ID, the kitchen needs dietary needs, accounting needs an invoice. Forcing all of it into one 15-field `Product` class means every team meets whenever one field changes.

## 2. Synchronous or asynchronous integration?

| Style | How it works | Trade-off |
|---|---|---|
| Synchronous (REST) | A calls B's API, translates the DTO through an ACL | simple; if B is down, A suffers |
| Asynchronous (events) | B publishes `ProductUpdated`, A keeps the copy it needs | loose, resilient; data lags a little |

Publish events in the same transaction as the data change with an **outbox**.

## 3. What should you avoid?

- **Reading another context's DB tables directly**: the table becomes a hidden API nobody dares change.
- **A shared entity library** across services.
- **Events carrying whole internal entities**: send only what the other side needs.

## Follow-up questions

- **Domain event vs integration event?** A domain event is used inside a context; an integration event is a public contract between contexts.
- **How do you find boundaries?** Where words change meaning, how teams are split, an event storming session with the business.
- **Trap:** "One bounded context = one microservice." It is a model boundary; it may be just a module in a monolith.
