---
title: "Design an e-wallet money transfer that never loses money or debits twice?"
level: senior
access: pro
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
---

## Short answer

A transfer is **one ACID transaction**: **lock both accounts in id order**, check the balance, write two **double-entry** rows to `ledger_entry`, update balances, store a **unique `Idempotency-Key`**; outgoing events go through an **outbox**.

```mermaid
flowchart TD
  K{"Idempotency-Key<br/>seen before?"} -->|"yes"| R["Return stored result"]
  K -->|"no"| L["Lock both accounts<br/>in id order"]
  L --> B["Check balance"]
  B --> E["Write 2 entries,<br/>update balances"]
  E --> O["Commit with outbox"]
```

**3 points to say:**

1. One transaction: **lock in id order** so A→B and B→A don't deadlock; **double-entry**, each transfer's `amount` **sums to 0**.
2. **Unique `Idempotency-Key` in the DB**: resending the same key returns the old result; outgoing events go through an **outbox**.
3. Money is an **integer in the smallest unit** or `DECIMAL`, never `double`; the top NFR is **correct and durable** (RPO 0).

## 1. Which NFRs matter most?

- **Correctness and durability**: no lost updates, no duplicates, RPO 0.
- Full **audit**.
- p99 latency < 300 ms is enough.

## 2. Data model and invariants

- `account(id, balance, version)`, `ledger_entry(id, transfer_id, account_id, amount, created_at)`, `transfer(id, idempotency_key UNIQUE, status, …)`, `outbox(…)`.
- Invariants: each transfer's `amount`s **sum to zero**; a balance equals **the sum of its postings**.

## 3. The transfer code

```java
@Transactional
public Transfer transfer(String key, long from, long to, long amount) {
    var existing = transferRepo.findByIdempotencyKey(key);
    if (existing.isPresent()) return existing.get();          // resend → original result
    var accounts = accountRepo.lockAllByIdOrdered(            // SELECT … FOR UPDATE
        List.of(Math.min(from, to), Math.max(from, to)));
    if (accounts.get(from).balance() < amount) throw new InsufficientFunds();
    ledger.debit(accounts.get(from), amount); ledger.credit(accounts.get(to), amount);
    var t = transferRepo.save(new Transfer(key, from, to, amount)); // unique key
    outbox.add(new TransferCompleted(t.id()));
    return t;
}
```

## 4. Why lock, and how?

- Without a lock, two transactions read the same old balance and overwrite each other (**lost update**).
- **Pessimistic** (`FOR UPDATE`): fits high contention.
- **Optimistic** (`version`): fits low contention; the loser retries.
- Lock **in id order** so A→B and B→A don't deadlock.

## 5. Where does idempotency live?

- A **unique constraint**, so the DB itself blocks two parallel requests, not application code.
- Same key with a different payload → **422**.

## Follow-up questions

- **Transfers across two services/banks?** Saga + outbox, intermediate states, end-of-day reconciliation.
- **A hot account (merchant wallet)?** Split into sub-accounts or batch postings.
- **Trap:** "`@Transactional` is enough." At READ COMMITTED, without a lock or version you still get lost updates.

::::deep[An instalment job running twice, splitting odd amounts, reading from replicas]
- **Duplicate job runs**: a fixed key `installment-{id}` plus a conditional update `WHERE status = 'DUE'`. ShedLock only makes duplicate runs less likely; it can't replace those two.
- **Splitting 1,000,000 VND into 3 instalments**: 333,333 + 333,333 + 333,334, the last one takes the remainder so the total matches.
- **Reads**: transaction history can come from a replica; a balance used to **make a decision** is read from the primary inside the transaction.
::::
