---
title: "How does an application service differ from a domain service, and where should repository interfaces live?"
level: mid
access: free
order: 720
subtopic: ddd
tags: [ddd, service, repository]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, hexagonal-ports-and-adapters, dependency-inversion-vs-injection]
---

## Short answer

**An application service orchestrates one use case**: it loads aggregates through repositories, calls domain methods, saves, manages the transaction, authorization and event publishing; it's **thin, with no business rules**. **A domain service holds business rules that don't naturally belong to any entity** (often spanning several aggregates, like the fee for transferring between two accounts), and knows nothing of transactions or HTTP. **Repository interfaces live in the domain layer**, next to the aggregate they store; implementations live in infrastructure.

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

## Summary

- Application service: orchestration, thin, knows transactions.
- Domain service: cross-entity business rules, no infrastructure.
- Logic goes into entities/value objects first.
- Repository interface in the domain, implementation in infrastructure.

## Follow-up questions

- **Can repositories return screen DTOs?** They should return complete aggregates; complex read queries take a separate path (light CQRS).
- **Is an anemic domain model ever OK?** For simple CRUD, a transaction script is enough.
- **Trap:** "Putting all logic in `@Service` is proper DDD." That's a transaction script; DDD puts behavior in the domain model.
