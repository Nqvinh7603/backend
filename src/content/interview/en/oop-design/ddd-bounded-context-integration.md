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
  question: "The Billing context needs product data from the Catalog context. Which integration should you choose?"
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

A bounded context is an area where each word and model has one meaning. Contexts talk through APIs or events with a translation layer, never through shared DB tables.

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

## 1. Catalog's `Product` differs from Billing's `Product`

The Catalog team turns `imageUrl` into a list of images, and Billing's build breaks, although Billing only needs price and tax. The cause is one 15-field `Product` class shared by both sides.

With bounded contexts each side has its own `Product`: Catalog keeps descriptions and images, Inventory keeps stock per warehouse, Billing keeps price and tax. The product id links them.

## 2. Choosing REST or integration events between contexts

Calling Catalog over REST is simple and reads the latest data, but Billing suffers when Catalog is down. If Catalog publishes `ProductUpdated` and Billing stores a copy of what it needs, Billing keeps running while Catalog is down, with slightly stale data. If you can accept that delay, choose events.

Both ways need an anti-corruption layer (ACL) on Billing's side to translate incoming data into Billing's model. The publisher uses an outbox: it writes the event in the same transaction as the data change, so no event is lost.

## 3. Shared tables or entity libraries tie two contexts together

Once Billing runs `SELECT` on the `product` table, Catalog can no longer rename a column, because it doesn't know who is reading it. A shared entity library does the same: change one field and every service has to upgrade.

Events should also carry only the fields the receiver needs, never a whole internal entity.

## Follow-up questions

- **Domain event vs integration event?** A domain event is used inside a context; an integration event is a public contract between contexts.
- **How do you find boundaries?** Where words change meaning, how teams are split, an event storming session with the business.
- **Trap:** Treating every bounded context as a microservice leads to splitting services too early. It is a model boundary and may be just a module in a monolith.
