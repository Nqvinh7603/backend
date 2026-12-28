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
### An idempotent Kafka consumer
An **at-least-once** consumer can receive the same message again. Record "processed" in a **`processed_message`** table in the **same transaction** as the business change; commit the offset afterwards.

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

### The dedupe key must be stable
If the producer retries at the application level and generates a **new `message_id`**, deduplicating on that id catches nothing. Use a stable **business key** instead.

- A retry that builds a new event: new id, slips through
- A business key like `(user_id, request_id)`: caught
- Keep markers longer than retention plus the replay window
- Emails, API calls: accept duplicates or go through a task table

### The idempotent producer
**`enable.idempotence`** lets the broker spot a batch resent after a lost ack, using the **PID and sequence number**. It only stops duplicates from the client's internal retries, within one session.

| Requirement | Value |
| --- | --- |
| `acks` | `all` |
| `max.in.flight` | ≤ 5 |
| On by default | Since Kafka 3.0 |

### IPN is the source of truth
The payment gateway reports results two ways. The **IPN** calls the backend directly, signed, possibly several times; the **return URL** goes through the browser and is for display only.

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

### An idempotent IPN handler
Check in order, then update with a **conditional update** following the state machine. A resend gets "already confirmed", **not** an error.

- Verify the signature first
- Compare the amount with the order
- Only transition from `PENDING_PAYMENT`
- A reconciliation job patches orders that missed the IPN

### Remember
- The dedupe marker and the business change commit together.
- The dedupe key must stay the same across every retry.
- The idempotent producer only covers internal client retries.
- IPN is the truth; the return URL is for display.
### Interview points
- An idempotent consumer? → Insert marker ON CONFLICT in the same transaction, commit offset after.
- Why not trust the return URL? → Goes through the browser, tamperable, may never arrive.
- Exactly-once exists, why idempotent? → DB writes and emails are outside Kafka's transaction.
### Common mistakes
- Deduplicating on `message_id` when producer retries create new messages.
- Setting `acks=1` without explicit idempotence: silently turned off.
- Returning an error to a resent IPN, so the gateway keeps resending.
::::

A Kafka consumer saves a "transfer successful" notification to the database and crashes before committing its offset. The partition goes to another pod, which reads again from the old offset, and 8,000 customers get the notification a second time. Some think they were charged twice, others call support.

The same month, the payment gateway sends the result of one order three times and the handler awards loyalty points for all three.

Neither side did anything wrong. Kafka promises to deliver at least once, and the gateway keeps sending until it hears the answer it wants. Recognising "I have done this one" is up to the receiver.

## Leave a mark in the same transaction

To know whether a message has been handled, you have to write it down. What goes wrong is where and when. If you check, do the work, and record it in another transaction, there is still a gap: crash in the middle and the work is done again. The mark and the business change must both happen or neither.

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

The primary key of `processed_message` is `(consumer_group, message_id)`, so two groups reading the same topic don't get in each other's way. When a message arrives a second time, the `INSERT` adds no row, the method returns, and the offset is still committed. Keep these rows longer than the topic's retention plus however far back you might want to replay, then delete them in batches.

This only covers what lives in the database. An email or an API call that has gone out can't be rolled back. An "order delivered" email arriving twice hurts nobody, so accept it. A refund is different: write it as a row in a to-do table and let a worker call the API with an idempotency key that belongs to that row.

## One transaction, two message ids

Checking by `message_id` has a hole. The sender hits a timeout, calls its own send method again, and that method generates a new id. To the consumer these are two different messages. So generate the id once and store it with the data, for example in the outbox row. If you already have a business key such as a transaction number, use that.

Kafka has a feature whose name suggests this is taken care of, the idempotent producer. When the broker has written a batch but the ack gets lost, the producer sends it again, and the broker looks at the batch's sequence number and knows it already has it. It has been on by default since Kafka 3.0. But it only recognises retries made by the client itself. If your code calls `send()` twice, or the producer restarts, the broker sees new records.

## Three IPNs, points awarded once

A gateway like VNPay reports the result in two ways. The return URL brings the customer back to your site. It goes through the browser, so the customer can edit it, and if they close the tab it never arrives. The IPN is the gateway calling your backend directly, with a signature. Trust the IPN. Use the return URL only to open a page that asks your backend how the order is doing.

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

The order of the checks matters. Until the signature is right, every other parameter could be forged. The amount has to match the order in your database, or someone pays 10,000 dong for an order worth a million. Only then does the status come in.

Two IPNs can arrive at the same moment and both get past `isFinal()`. That is where `UPDATE ... WHERE status = 'PENDING_PAYMENT'` decides: one of them changes a row, the other changes none. Points, emails and anything else that may only happen once belong under `changed == 1`, in the same transaction.

A resend has to get the "already confirmed" code from the gateway's documentation. Answer with an error and it assumes you never received it and keeps sending.

Sometimes the IPN never comes at all, for example because your server was being deployed when the gateway called. You need a job that finds orders that have been `PENDING_PAYMENT` for more than a few minutes, calls the gateway's query API and goes through the same update as above. Past the payment deadline they become `EXPIRED`. Money that arrives after the order has expired is another story, told in [the post about late IPNs](https://steelreed.com/en/posts/thanh-toan-ipn-muon-va-doi-soat/).

## Exercises

### Exercise 1: A producer configured "for speed"

An AI gives you `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, `enable.idempotence=false`, and messages without a key. It says the `enable.idempotence=false` line is there so the producer can start. Is that true, what are the risks of this configuration, and how would you fix it?

::::deep[Solution to Exercise 1]
It is true that without that line a Kafka 4 producer won't start: `To use the idempotent producer, max.in.flight.requests.per.connection must be set to at most 5. Current value is 10.` The error is telling you to lower the 10. Turning idempotence off is switching off the fire alarm.

The risks: when an ack is lost, the retry creates a duplicate record, and with many requests in flight a retry can also change the order. `acks=1` loses data if the leader dies before the followers have copied it. Without a key, the events of one account are spread over many partitions.

The fix: `enable.idempotence=true`, `acks=all`, drop the `max.in.flight` line to use the default of 5, and use `account_id` as the key. Write `enable.idempotence=true` explicitly, because if it isn't there and someone sets `acks=1`, it turns itself off and leaves only one log line. The consumer still has to handle duplicates.
::::

### Exercise 2: +5000 points, three times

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
