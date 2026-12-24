---
title: "Design an e-wallet money transfer that never loses money or debits twice?"
level: senior
access: max
order: 580
subtopic: classic-designs
tags: [classic-design, e-wallet, transaction, idempotency]
posts: [du-an-miniwallet-vi-dien-tu]
related: [prioritize-nfr-wallet-vs-social-network, pet-project-end-to-end-wallet, booking-system-data-model, double-entry-ledger-design]
quiz:
  question: "Transfers A→B and B→A run at once, each locking its sender first. How do you avoid deadlock while keeping one ACID transaction?"
  options:
    - "Always lock the two accounts in ascending id order"
    - "Drop the locks and update balances with `double` for speed"
    - "Lock the receiver first, then the sender"
    - "Retry forever whenever the DB reports a deadlock"
  answer: 0
  why: "With id order both transfers lock the lower id first, so a circular wait is impossible. Locking the receiver first is still a role-based order, so A→B and B→A still lock in opposite order."
  wrong:
    - "Without locks the two transfers overwrite each other's updates, and `double` introduces rounding errors in money."
    - "That is still an order by role: A→B locks B first, B→A locks A first, so they still wait on each other."
    - "Retrying handles the aftermath; it does not avoid the deadlock, and under load the two can keep colliding."
---

## Short answer

A transfer is **one ACID transaction**: **lock both accounts in id order**, check the balance, write two **double-entry** postings, store a **unique `Idempotency-Key`**; outgoing events go through an **outbox**.

```mermaid
flowchart TD
  K{"Idempotency-Key<br/>seen before?"} -->|"yes"| R["Return stored result"]
  K -->|"no"| L["Lock both accounts<br/>in id order"]
  L --> B["Check balance"]
  B --> E["Write 2 entries,<br/>update balances"]
  E --> O["Commit with outbox"]
```


**3 points to say:**

1. Lock in id order to avoid deadlock.
2. Unique idempotency key in the DB.
3. Money is an integer, never `double`.

## 1. Why lock in id order?

Like two people grabbing two chairs: if everyone must touch the lower-numbered chair first, nobody ends up waiting on the other.

A→B locks A then waits for B, B→A locks B then waits for A: **deadlock**. Locking by ascending id makes both lock the smaller account first.

## 2. Transfer code

```java
@Transactional
public Transfer transfer(String key, long from, long to, long amount) {
    var existing = transferRepo.findByIdempotencyKey(key);
    if (existing.isPresent()) return existing.get().requireSame(from, to, amount); // different content → 422
    var acc = accountRepo.lockAllByIdOrdered(List.of(Math.min(from, to), Math.max(from, to)));   // Map id → Account
    if (acc.get(from).balance() < amount) throw new InsufficientFunds();
    ledger.debit(acc.get(from), amount); ledger.credit(acc.get(to), amount);
    var t = transferRepo.save(new Transfer(key, from, to, amount));
    outbox.add(new TransferCompleted(t.id()));
    return t;
}
```

**Double-entry**: each transfer has one debit and one credit posting, summing **to zero**.

## 3. Where does idempotency live?

A **unique constraint** in the DB, so the DB itself blocks two parallel requests: the loser rolls back, and its retry gets the stored result. Validate first: `amount > 0`, `from != to`. Same key with different content returns **422**.

## Follow-up questions

- **Transfers between two banks?** Saga + outbox, end-of-day reconciliation.
- **A very hot merchant wallet?** Split into sub-accounts.
- **Trap:** "`@Transactional` is enough." Without locks or versions you still get lost updates.
