---
title: "Idempotency part 2: Kafka consumers, the idempotent producer and payment-gateway IPNs"
description: "8,000 customers are told twice that their transfer went through, and one order earns loyalty points three times. Both come from messages arriving again, which Kafka and payment gateways do every day. How to write the receiving side so the second time does no harm."
date: 2026-11-18
area: messaging
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotent-consumer, kafka-producer, payment-ipn, transactional-outbox, reconciliation]
---

> **Idempotency** series: [1. Concepts, APIs and the database](/en/posts/idempotency-trong-he-thong-phan-tan) · **2. Kafka and payment-gateway IPNs**

:::summary
Kafka and payment gateways will sometimes send you something you have already handled, and it is the receiver's job to notice. For a consumer that writes to a database, store the message id in the same transaction as the business change. For an IPN, check the signature, check the amount, and only change the order if it is still waiting for payment. Kafka's idempotent producer covers just a small part of this.
:::

::::sheet
### An idempotent Kafka consumer with a processed_message table
An **at-least-once** consumer can receive the same message again. Store its id in `processed_message` in the same transaction as the business change, then commit the offset.

```java
@KafkaListener(topics = "wallet-transactions")
@Transactional
public void on(FundTransferEvent e) {
    int fresh = jdbc.update("""
      INSERT INTO processed_message VALUES (?, ?)
      ON CONFLICT DO NOTHING""", GROUP, e.messageId());
    if (fresh == 0) return; // duplicate: skip
    notifications.save(Notification.from(e));
}
```

### A fixed dedupe key when the producer resends
If the sender creates a new `message_id` on every resend, the consumer can't spot the duplicate. Generate the id once and store it, or use a **business key**.

- An id in the outbox row stays the same
- A transaction number works as a business key
- Keep ids longer than retention plus the replay window
- Accept duplicate emails, send refunds through a to-do table

### Kafka's idempotent producer
When an ack is lost, the **idempotent producer** lets the broker recognise the resent batch by its PID and sequence number. It can't stop duplicates when code calls `send()` twice or the producer restarts.

| Requirement | Value |
| --- | --- |
| `acks` | `all` |
| `max.in.flight` | ≤ 5 |
| On by default | Since Kafka 3.0 |

### The payment gateway's IPN and return URL
The gateway sends the **IPN** straight to the backend, signed and possibly repeated, so update orders from it. The return URL goes through the browser and is for display only.

```mermaid
sequenceDiagram
  participant B as Browser
  participant BE as Backend
  participant PG as Payment gateway
  PG->>BE: signed IPN, may be resent
  BE-->>PG: received code
  PG->>B: redirect to return URL
  B->>BE: ask for the real status
```

### An IPN handler with a conditional UPDATE
The handler checks the signature and amount, then updates only orders waiting for payment. A resent IPN gets the "already confirmed" code, not an error.

- Verify the signature first
- Compare the amount with the order
- Only change the status from `PENDING_PAYMENT`
- A reconciliation job updates orders missing an IPN

### Remember
- The message id and the business change commit together.
- The dedupe key stays the same across every resend.
- The idempotent producer only recognises the client's own retries.
- Update orders from the IPN; the return URL is for display.
### Interview points
- How do you make a consumer idempotent? → Store the id in the business transaction, then commit the offset.
- Why not trust the return URL? → Customers can edit it, or close the tab before it arrives.
- Kafka has exactly-once, so why idempotency? → The database and emails are outside Kafka's transaction.
### Common mistakes
- Deduplicating on `message_id` when the sender creates a new id each time.
- Setting `acks=1` without `enable.idempotence=true`, so idempotence turns itself off.
- Returning an error to a resent IPN, so the gateway keeps resending.
::::

A Kafka consumer saves a "transfer successful" notification and crashes before committing its offset. Another pod reads again from the old offset, and 8,000 customers get the notification a second time. The same month, the payment gateway sends one order's result three times and the handler awards points for all three. Both senders work as designed, so the receiver has to know which messages it has already handled.

## Store the message_id in the same transaction as the business data

**The message id and the business change must commit or roll back together, or a crash in between makes the work run again.**

```java
@KafkaListener(topics = "wallet-transactions", groupId = "notification")
@Transactional
public void onFundTransfer(FundTransferEvent event) {
    int fresh = jdbc.update("""
        INSERT INTO processed_message (consumer_group, message_id) VALUES ('notification', ?)
        ON CONFLICT DO NOTHING""", event.messageId());
    if (fresh == 0) return;                       // already done: skip, offset still commits
    notificationRepository.save(Notification.from(event));
}
// Crash before the offset commit: the message comes back, the INSERT hits the primary key, skip.
```

- The primary key is `(consumer_group, message_id)`, so two groups reading the same topic don't affect each other.
- Keep these rows longer than the topic's retention plus however far back you might replay, then delete them in batches.

An email or API call that has gone out can't be rolled back. An "order delivered" email arriving twice is acceptable. Write a refund as a row in a to-do table, and let a worker call the API with an idempotency key fixed to that row.

## Keep the message_id the same when the producer resends

**Generate the id once and store it with the data, because a resend with a new id looks like a different message to the consumer.**

Store the id in the outbox row, or use a business key such as a transaction number. Kafka's idempotent producer, on by default since 3.0, only stops part of this:

| Situation | Does the broker see the duplicate? |
| --- | --- |
| The ack is lost and the client resends the batch | Yes, by the batch's sequence number |
| Your code calls `send()` twice | No |
| The producer restarts | No |

## Handle repeated IPNs with a conditional UPDATE

**Update orders from the IPN, and change the status only while the order is waiting for payment.**

| | Return URL | IPN |
| --- | --- | --- |
| Path | Through the customer's browser | The gateway calls your backend directly, signed |
| Risk | The customer can edit it, or close the tab before it arrives | May be sent many times |
| Use it to | Open a page that asks the backend for the order's status | Update the order |

```java
@GetMapping("/payment/ipn")
public IpnReply ipn(@RequestParam Map<String, String> params) {
    if (!signature.verify(params)) return IpnReply.INVALID_CHECKSUM;          // signature first
    Order order = orders.findByTxnRef(params.get("txn_ref")).orElse(null);
    if (order == null) return IpnReply.ORDER_NOT_FOUND;
    if (order.amountMinor() != Long.parseLong(params.get("amount"))) return IpnReply.INVALID_AMOUNT;
    if (order.isFinal()) return IpnReply.ALREADY_CONFIRMED;                 // a resend
    boolean ok = "00".equals(params.get("response_code"));
    int changed = ok ? orders.markPaid(order.id(), params.get("gateway_txn_no"))   // WHERE status = 'PENDING_PAYMENT'
                     : orders.markFailed(order.id(), params.get("response_code"));
    return changed == 1 ? IpnReply.CONFIRMED : IpnReply.ALREADY_CONFIRMED;
}
```

1. Check the signature first, because until it is right every parameter could be forged.
2. Compare the amount with the order, or someone pays 10,000 dong for an order worth a million.
3. Change the status with `UPDATE ... WHERE status = 'PENDING_PAYMENT'`. If two IPNs arrive together, only one statement changes the row.
4. Award points only when `changed == 1`, in the same transaction. For email, write a row to the to-do table and let a worker send it later.
5. Give a resend the "already confirmed" code. Answer with an error and the gateway keeps sending.

Sometimes the IPN never comes. You need a job that finds orders `PENDING_PAYMENT` for more than a few minutes, calls the gateway's query API and goes through the same update. Past the payment deadline they become `EXPIRED`.

Money that arrives after the order has expired needs its own handling, see [the post about late IPNs](https://steelreed.com/en/posts/thanh-toan-ipn-muon-va-doi-soat/).

## Exercises

### Exercise 1: A Kafka producer with acks=1 and idempotence off

An AI gives you `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, `enable.idempotence=false`, and messages without a key. It says the `enable.idempotence=false` line is there so the producer can start. Is that true, what are the risks of this configuration, and how would you fix it?

::::deep[Solution to Exercise 1]
It is true that without that line a Kafka 4 producer won't start: `To use the idempotent producer, max.in.flight.requests.per.connection must be set to at most 5. Current value is 10.` The error is telling you to lower the 10. Turning idempotence off only removes the error message; the risk is still there.

The risks: when an ack is lost, the retry creates a duplicate record, and with many requests in flight a retry can also change the order. `acks=1` loses data if the leader dies before the followers have copied it. Without a key, the events of one account are spread over many partitions.

The fix: `enable.idempotence=true`, `acks=all`, drop the `max.in.flight` line to use the default of 5, and use `account_id` as the key. Write `enable.idempotence=true` explicitly, because if it isn't there and someone sets `acks=1`, it turns itself off and leaves only one log line. The consumer still has to handle duplicates.
::::

### Exercise 2: Three IPNs award points three times

The log has 3 `IPN received` lines for the same `txn_ref=ORD-88`, 30 seconds apart, each followed by `points +5000`. For the second and third, the handler returned HTTP 200 with the body `{"status":"error","msg":"order already paid"}`. There are two bugs here. Find and fix them.

::::deep[Solution to Exercise 2]
The first bug is awarding points before checking the order's status, so every arrival adds more. The second is the answer to the resends: the body reports an error, so the gateway thinks it isn't done and sends again.

The fix: check the status and run the conditional update first, then award points in the same transaction and only when `changed == 1`. Answer resends with the "already confirmed" code from the gateway's documentation. Add a unique `(order_id)` to the points table, so that if someone breaks the handler later, the database still refuses.
::::

## Useful phrases for interviews

- "Our consumers are at-least-once, so every handler starts by inserting the message id into a dedupe table in the same transaction."
- "Where we have a business key, we deduplicate on that rather than on the message id."
- "Idempotence is on by default since Kafka 3.0, but we still set it explicitly so a conflicting acks setting fails fast."
- "The idempotent producer only protects against its own retries; it can't tell that the application sent the same thing twice."
- "We treat the IPN as the source of truth; the return URL only drives the UI."
- "A resent IPN for an order that's already final gets an 'already confirmed' reply, never an error."
- "A reconciliation job queries the gateway for orders stuck in pending and expires them after the payment window."
- "For side effects outside the database, we either accept duplicates or route them through a task table with its own idempotency key."
