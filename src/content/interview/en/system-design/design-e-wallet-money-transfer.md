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

Each transfer is one ACID transaction: lock both accounts in id order, check the balance, write two double-entry postings and store the `Idempotency-Key` under a unique constraint. Outgoing events go through an outbox.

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

## 1. Locking both accounts in ascending id order prevents deadlock

Account 7 sends money to account 12 just as 12 sends some back. If every transfer locks its sender first, one holds 7 and waits for 12 while the other holds 12 and waits for 7. They stay stuck until the database detects the deadlock and kills one of them.

With ascending id order both ask for account 7 first. The later one waits there without holding anything the other needs, so no cycle can form.

## 2. Balance, postings and outbox in the same transaction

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

The balance is read after the lock is taken, so no other transfer can change it between the check and the debit. Double-entry means every transfer has one debit and one credit posting that sum to zero. Validate `amount > 0` and `from != to` before calling this method.

## 3. A unique constraint stops duplicate `Idempotency-Key` requests

A user taps twice, and two parallel requests may both find no key at the first `find`. The unique constraint lets only one of them insert. The loser rolls back completely, and when it retries it gets the stored result. The same key with a different amount or receiver returns 422.

## Follow-up questions

- **What about transfers between two banks?** They can't share one transaction, so use a saga with an outbox and reconcile at the end of the day.
- **A merchant wallet receives money constantly and its lock is contended?** Split it into sub-accounts; the balance is their sum.
- **Trap:** With `@Transactional` alone and no row lock or version check, two transfers read the same old balance and the later write overwrites the earlier one (a lost update).
