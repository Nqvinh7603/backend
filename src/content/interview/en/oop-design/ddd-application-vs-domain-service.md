---
title: "How does an application service differ from a domain service, and where should repository interfaces live?"
level: mid
access: pro_only
order: 820
subtopic: ddd
tags: [ddd, service, repository]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, hexagonal-ports-and-adapters, dependency-inversion-vs-injection]
quiz:
  question: "The transfer fee rule depends on both the sending and the receiving account. Where should this rule live?"
  options:
    - "A domain service, because the rule spans several aggregates"
    - "The application service, since it already loads both accounts"
    - "The controller, since it receives the transfer request"
    - "The repository implementation in the infrastructure layer"
  answer: 0
  why: "A business rule that belongs to no single entity and spans several aggregates goes in a domain service. The application service only orchestrates (load, call domain, save) and holds no rules."
  wrong:
    - "Loading the data does not mean owning the rule: an application service only coordinates load, call domain, save."
    - "A controller handles HTTP only. A rule placed there cannot be reused by a job or a message consumer."
    - "A repository only reads and writes data. A fee rule is business logic and does not belong in infrastructure."
---

## Short answer

An **application service coordinates one use case** (load, call the domain, save, transaction); it is thin and holds no rules. A **domain service holds business rules** that belong to no single entity.

```mermaid
flowchart TD
  C["Controller"] --> A["Application service<br/>transaction, authorization"]
  A -->|"load, save"| R["Repository interface<br/>in the domain layer"]
  A --> D["Domain service<br/>cross-aggregate rules"]
  D --> E["Aggregate"]
```

**3 points to say:**

1. The application service coordinates, holds no rules.
2. Rules spanning several aggregates go to a domain service.
3. Repository interfaces live in the domain.

## 1. What do the two services look like?

Like a restaurant: the **manager** (application service) takes the order, calls the kitchen, takes payment; the **chef** (domain service) knows the recipe.

```java
public Money feeFor(Account from, Account to, Money amount) {      // domain: pure rule
    return from.bank().equals(to.bank()) ? Money.zero(amount.currency()) : amount.percent(0.1);
}
@Transactional public void transfer(TransferCmd c) {                 // application: coordination
    var from = accounts.get(c.from()); var to = accounts.get(c.to());
    from.withdraw(c.amount().plus(policy.feeFor(from, to, c.amount()))); to.deposit(c.amount());
}
```

## 2. Signs of misplaced logic?

- **An application service full of business `if`s**: entities left with only getters and setters (anemic model).
- **A domain service calling repositories or HTTP**: infrastructure leaking into the domain.
- Put logic in **entities and value objects first**; use a domain service when there is no natural home.

## 3. Why do repository interfaces live in the domain?

- The domain says "I need to save and find an `Order`" in its own language; infrastructure (JPA) implements it.
- Changing storage does not touch the domain; tests use an in-memory fake.
- **One repository per aggregate root**, none for child entities.

## Follow-up questions

- **Can a repository return screen DTOs?** It should return aggregates; complex read queries take a separate path.
- **Does simple CRUD need this split?** No, writing it straight in the service is enough.
- **Trap:** "Putting all logic in a `@Service` is proper DDD." DDD puts behaviour in the domain model.
