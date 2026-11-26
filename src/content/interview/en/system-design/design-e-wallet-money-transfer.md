---
title: "Design an e-wallet money transfer that never loses money or debits twice?"
level: senior
access: pro
order: 240
tags: [classic-design, e-wallet, transaction, idempotency]
posts: [du-an-miniwallet-vi-dien-tu]
related: [prioritize-nfr-wallet-vs-social-network, pet-project-end-to-end-wallet, booking-system-data-model]
---

## Short answer

A transfer is one ACID transaction in a relational database: lock both account rows in a fixed id order, check the balance, write two double-entry rows to `ledger_entry` and update balances, and store the `Idempotency-Key` under a unique constraint in the same transaction. A resent request with the same key gets the stored result; outgoing events (notifications, analytics) go through an outbox. Money is stored as integer minor units or `DECIMAL`, never `double`.

## Deep dive

**NFRs:** correctness and durability first (no lost updates, no duplicates, RPO 0), full audit; p99 < 300 ms is plenty.

**Data model:** `account(id, balance, version)`, `ledger_entry(id, transfer_id, account_id, amount, created_at)`, `transfer(id, idempotency_key UNIQUE, status, ...)`, `outbox(...)`. Invariants: the amounts of each transfer sum to 0, and a balance equals the sum of its entries.

```java
@Transactional
public Transfer transfer(String key, long from, long to, long amount) {
    var existing = transferRepo.findByIdempotencyKey(key);
    if (existing.isPresent()) return existing.get();
    var ids = List.of(Math.min(from, to), Math.max(from, to));
    var accounts = accountRepo.lockAllByIdOrdered(ids); // SELECT ... FOR UPDATE
    var src = accounts.get(from);
    if (src.balance() < amount) throw new InsufficientFunds();
    ledger.debit(src, amount); ledger.credit(accounts.get(to), amount);
    var t = transferRepo.save(new Transfer(key, from, to, amount)); // unique key
    outbox.add(new TransferCompleted(t.id()));
    return t;
}
```

**Locking:** without locks, two transactions read the same old balance and overwrite each other (lost update). Pessimistic (`FOR UPDATE`) suits high contention; optimistic (`version`) suits low contention, with the loser retrying. Locking in id order keeps A→B and B→A from deadlocking.

**Idempotency:** the unique constraint lets the database, not code, stop two parallel requests; same key with a different payload returns 422.

**A scheduled job (instalments) runs twice:** a fixed key `installment-{id}` plus a conditional update `WHERE status = 'DUE'`; ShedLock only reduces double runs and replaces neither. Splitting 1,000,000 VND into 3 instalments: 333,333 + 333,333 + 333,334, with the remainder on the last.

## Tips & follow-ups

- Follow-up: "Transfers across services/banks?" Saga + outbox, intermediate states, end-of-day reconciliation.
- Senior signal: hot accounts (merchant wallets) — split into sub-accounts or batch ledger entries.
- Transaction history can come from a replica; a balance used for a decision is read from the primary inside the transaction.
- **Common misconception:** `@Transactional` is enough. At READ COMMITTED, without a lock or version you still get lost updates.
