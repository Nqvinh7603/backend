---
title: "How does an application service differ from a domain service, and where should repository interfaces live?"
level: mid
access: free
order: 720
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
---

## Short answer

An **application service orchestrates a use case** (load, call the domain, save, transaction); it is thin and holds no rules. A **domain service holds business rules** that belong to no single entity, and knows nothing about transactions or HTTP.

```mermaid
flowchart TD
  C["Controller"] --> A["Application service<br/>transaction, authorization"]
  A -->|"load, save"| R["Repository interface<br/>in the domain layer"]
  A --> D["Domain service<br/>cross-aggregate rules"]
  D --> E["Aggregate"]
```

**3 points to say:**

1. Application service: **orchestrates, thin**, knows transactions, authorization, publishing events.
2. Domain service: rules **spanning several aggregates** (a transfer fee between two accounts); put logic in **entities/value objects first**.
3. The **repository interface lives in the domain**, next to the aggregate it stores; the implementation lives in **infrastructure**.

## 1. What do the two services look like?

```java
// domain: pure rules, no framework annotations
public class TransferPolicy {
    public Money feeFor(Account from, Account to, Money amount) {
        return from.bank().equals(to.bank()) ? Money.zero(amount.currency()) : amount.percent(0.1);
    }
}

// application: orchestration
@Service
class TransferMoneyService {
    @Transactional
    public void transfer(TransferCmd cmd) {
        var from = accounts.findById(cmd.from()).orElseThrow();
        var to   = accounts.findById(cmd.to()).orElseThrow();
        var fee  = policy.feeFor(from, to, cmd.amount());
        from.withdraw(cmd.amount().plus(fee));
        to.deposit(cmd.amount());
        events.publish(new MoneyTransferred(cmd.from(), cmd.to(), cmd.amount()));
    }
}
```

## 2. How do they differ?

| Criterion | Application service | Domain service |
|---|---|---|
| Contains | the use case flow | business rules |
| Knows transactions, security | Yes | No |
| Depends on | repositories, ports, domain | the domain only |
| Testing | integration/fakes | plain unit tests |

## 3. What are signs of misplaced logic?

- **An application service full of business `if`s**: an anemic domain model (entities with only getters/setters).
- **A domain service calling repositories/HTTP**: infrastructure leaking into the domain.
- Put logic in **entities/value objects first**; use a domain service when there's no natural home.

## 4. Why does the repository interface live in the domain?

- The domain says "I need to store and find `Order`s" **in its own language**; infrastructure (JPA, JDBC) implements it.
- **Dependencies point toward the domain** (DIP): changing persistence doesn't touch the domain, and tests use in-memory fakes.
- **One repository per aggregate root**; none for child entities.

## Follow-up questions

- **Can repositories return screen DTOs?** They should return complete aggregates; complex read queries take a separate path (light CQRS).
- **Is an anemic domain model ever OK?** For simple CRUD, a transaction script is enough.
- **Trap:** "Putting all logic in `@Service` is proper DDD." That's a transaction script; DDD puts behavior in the domain model.
