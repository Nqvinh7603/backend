---
title: "How does an application service differ from a domain service, and where should repository interfaces live?"
level: mid
access: free
order: 320
tags: [ddd, service, repository]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, hexagonal-ports-and-adapters, dependency-inversion-vs-injection]
---

## Short answer

An application service orchestrates a use case: load aggregates via repositories, call domain methods, save, manage the transaction, check authorization, publish events — it is thin and holds no business rules. A domain service holds business rules that don't naturally belong to one entity (often spanning aggregates, such as the fee for a transfer between two accounts) and knows nothing of transactions or HTTP. Repository interfaces live in the domain layer next to the aggregate they store; implementations live in infrastructure.

## Deep dive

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

| | Application service | Domain service |
|---|---|---|
| Contains | Use-case flow | Business rules |
| Knows transactions, security | Yes | No |
| Depends on | Repositories, ports, domain | Domain only |
| Testing | Integration/fakes | Plain unit tests |

Warning signs: an application service full of business `if`s (anemic domain model — entities with only getters/setters); a domain service calling repositories/HTTP.

### Why repository interfaces live in the domain
The domain says "I need to store and find `Order`s" in its own language; infrastructure (JPA, JDBC) implements it. Dependencies point toward the domain (DIP), switching persistence doesn't touch the domain, and tests use in-memory fakes. One repository per aggregate root; none for child entities.

## Tips & follow-ups

- Put logic in entities/value objects first; a domain service is the fallback when there's no natural home.
- Repositories return whole aggregates, not screen DTOs — complex read queries can take a separate path (light CQRS).
- Senior angle: recognize the anemic domain model and when it's acceptable (CRUD).
- **Common misconception:** "Putting all logic in `@Service` classes is DDD." That's a transaction script; DDD puts behavior in the domain model.
