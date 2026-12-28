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

An application service coordinates one use case: load, call the domain, save, hold the transaction. A domain service contains business rules that belong to no single entity.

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

## 1. `feeFor` computes the fee, `transfer` coordinates

Transfer 1,000,000 VND to another bank with a 0.1% fee, which is 1,000. The sender is debited 1,001,000 and the receiver gets the full 1,000,000.

```java
public Money feeFor(Account from, Account to, Money amount) {      // domain: pure rule
    return from.bank().equals(to.bank()) ? Money.zero(amount.currency()) : amount.percent(0.1);
}
@Transactional public void transfer(TransferCmd c) {                 // application: coordination
    var from = accounts.get(c.from()); var to = accounts.get(c.to());
    from.withdraw(c.amount().plus(policy.feeFor(from, to, c.amount()))); to.deposit(c.amount());
}
```

The fee depends on both banks, so it fits awkwardly in either `Account`. It becomes a domain service that takes objects and calculates, and its test needs no DB. `transfer` is the application service: it opens the transaction, loads both accounts and calls the domain. With JPA, the changes are written at commit.

## 2. Signs that a business rule sits in the wrong layer

When an application service has many `if`s about balances and limits, the entities are usually left with only getters and setters (an anemic model). The balance check belongs in `Account.withdraw`.

On the other side, a domain service that calls HTTP or reads the DB itself has pulled infrastructure into the domain. Let the application service load the data and pass it in. For a new rule, try an entity or value object first and create a domain service only if neither fits.

## 3. Repository interface in the domain, JPA version in infrastructure

The domain declares `OrderRepository` with exactly what it needs, such as saving and finding an `Order`. Infrastructure implements it with JPA. Changing the storage leaves the domain alone, and tests use an in-memory fake.

Each aggregate root has one repository. `OrderLine` has none, because changing it has to go through `Order`.

## Follow-up questions

- **Can a repository return screen DTOs?** It should return aggregates; complex read queries take a separate path.
- **Does simple CRUD need this split?** No, writing it straight in the service is enough.
- **Trap:** The `@Service` annotation doesn't tell you which kind a class is. Put every rule there and the domain model is empty, with rules soon copied into other services.
