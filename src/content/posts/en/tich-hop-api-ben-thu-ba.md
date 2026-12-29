---
title: "Third-party integration: choosing a provider, sync versus async, webhooks and an anti-corruption layer"
description: "Webhook signatures fail now and then, somebody turns the check off, and from then on anyone can change an order's status. How to receive results from a payment gateway or eKYC provider without forgeries, duplicates or their error codes all over your code."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [third-party-integration, webhook, anti-corruption-layer, vendor-selection, signature-verification]
---

> **Third-party integration** series: **1. Choosing a provider, webhooks and an anti-corruption layer** · [2. Timeouts, retries, circuit breakers and bulkheads](/en/posts/timeout-retry-va-circuit-breaker)

:::summary
For slow work such as payments or eKYC, call the partner to create a request, then wait for the result by webhook, with a job that asks for the status when no webhook comes. Verify the signature on the exact bytes you received, before parsing. Keep the partner's status codes inside one adapter, so changing partners doesn't mean changing the whole system.
:::

::::sheet
### Criteria for choosing an API provider
Look first at whatever is hardest to repair if you choose wrong.

- Poor security can lose real money
- Poor reliability means wrong order states
- Poor performance can be offset with caches or queues
- A complex integration costs extra engineering hours

### Synchronous API calls or waiting for a webhook
For quick work, call and wait. For payments or eKYC, call to create a request, get the result by **webhook**, and poll if it is late.

```mermaid
flowchart TD
  A["Backend creates the request"] --> B["Third party"]
  B -->|"webhook when done"| U["Idempotent update function"]
  P["Query status when late"] --> U
  J["Job sweeps stuck requests"] --> U
  R["Daily reconciliation"] --> U
```

### Verifying the webhook signature on the raw body
Anyone can call a webhook endpoint, so verify the signature on the **raw body** before parsing.

| Step | Stops |
| --- | --- |
| HMAC over the raw body | Forgery, tampering |
| Timestamp off by > 5 min | Replays of old requests |
| Skip event ids already handled | Double processing |
| Store, then 2xx fast | Resends due to slow handling |

### Handling duplicate and out-of-order webhooks
Partners resend until they get a 2xx (**at-least-once**), and `refunded` can arrive before `succeeded`. A conditional `UPDATE` only lets the status move forward.

```sql
UPDATE payment SET status = 'PAID'
WHERE id = ? AND status = 'PENDING';
-- 0 rows: duplicate or already further
```

### An anti-corruption layer keeps partner codes in an adapter
An **anti-corruption layer** is an interface in your own business language, with one adapter per partner. Codes like `vnp_ResponseCode` stay in the adapter.

```java
sealed interface GatewayStatus {
  record Paid(long amountMinor)
      implements GatewayStatus {}
  record Pending() implements GatewayStatus {}
  record Unknown(String rawCode)
      implements GatewayStatus {} // alert
}
```

### Remember
- Compare signatures with `MessageDigest.isEqual`, so timing doesn't leak them.
- Also log your reply code and response time.
- Test with a sandbox, a fault-injecting fake server and sample signatures.
### Interview points
- How do webhooks differ from polling? → They call you; with polling you ask periodically.
- How do you secure a webhook endpoint? → Check the signature, timestamp and event id.
- What if eKYC takes 5–60 s? → Create the request, then wait for the webhook.
### Common mistakes
- Computing the HMAC over re-serialized JSON, so the signature is sometimes wrong.
- Letting partner status codes spread through business code.
- Applying webhooks in arrival order, so the status moves backwards.
::::

A payment gateway calls `/webhooks/payments` whenever a customer has paid, with a signature so you know it is really them. The code receives a `@RequestBody WebhookEvent`, turns that object back into JSON and computes the signature. Most of the time it matches, and now and then it doesn't. After a week of this, somebody switched the signature check off to stop the errors.

From that day, anyone who knows the address can send a piece of JSON saying their order has been paid.

## Verifying the webhook signature on the raw body

The partner signs the exact bytes it sends. Parse them into an object and write them out again, and the field order, spacing or number format may change slightly, and one different byte gives a completely different signature. So take the raw body, and parse only after the check:

```java
@PostMapping("/webhooks/payments")
ResponseEntity<String> receive(@RequestBody byte[] raw,
                               @RequestHeader("X-Signature") String sig,
                               @RequestHeader("X-Timestamp") long ts) throws Exception {
    if (Math.abs(clock.instant().getEpochSecond() - ts) > 300) return ResponseEntity.status(400).build();
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    byte[] expected = HexFormat.of().formatHex(mac.doFinal(concat(ts + ".", raw))).getBytes(US_ASCII);
    if (!MessageDigest.isEqual(expected, sig.getBytes(US_ASCII)))   // constant time
        return ResponseEntity.status(401).build();
    WebhookOutcome o = gateway.parseCallback(raw);                  // adapter: their codes -> our enum
    payments.apply(o);                                              // UPDATE ... WHERE status = 'PENDING'
    return ResponseEntity.ok("received");
}
```

The sending time is part of what is signed, and anything more than 5 minutes off is refused, so someone who captured an old request can't keep sending it. Compare signatures with `MessageDigest.isEqual`, because an ordinary `equals` stops at the first wrong character and the response time slowly gives the right signature away.

Every partner has its own header names and its own way of joining the string, so turn the example in their documentation into a fixed test. [VNPay](https://steelreed.com/en/posts/tich-hop-cong-thanh-toan-vnpay/), for one, signs URL parameters and not a body.

## Handling duplicate, out-of-order and missing webhooks

The partner keeps sending until it gets a 2xx, so duplicates are normal. `refunded` can also arrive before `succeeded`. Store the event id so you recognise one you have handled, and only let the status move forward, with an `UPDATE` that includes the current status in its condition. If it changes 0 rows, ignore the event.

Reply quickly, but only after saving. If you send a 2xx first and saving then fails, the event is gone, because the partner believes you have it. Emails and calls to other services can run afterwards.

As for the webhook that never comes, perhaps because your server was restarting when they called, you have to go and ask:

```mermaid
flowchart LR
    A["Our backend"] -->|"1. synchronous call to create"| B["Third party"]
    B -->|"2. webhook when done"| A
    A -->|"3. ask for status when the webhook is late"| B
    J["Job scanning stuck requests"] --> A
```

A job looks for requests stuck for more than a few minutes and calls the status API, and at the end of the day you reconcile against the partner's file. All three routes go through the same update method, so it doesn't matter which one gets there first. [The post on late IPNs](https://steelreed.com/en/posts/thanh-toan-ipn-muon-va-doi-soat/) says more about reconciliation.

Creating first and getting the result later is for slow work. An exchange rate or an address check answers in a second or two, so simply call and wait. Sending an SMS or passing an order to a carrier goes in a queue, because the customer doesn't need to wait for the result. Every kind of call needs [timeouts and a circuit breaker](https://steelreed.com/en/posts/timeout-retry-va-circuit-breaker/).

## Keeping partner error codes in an anti-corruption layer

At VNPay, code 24 means the customer cancelled. Another partner has another table, and it is very easy for `vnp_ResponseCode` to spread through your business code. On the day you add a second gateway, you have to add an `if` in every one of those places.

Define an interface in your own language, `PaymentGateway` with `createCheckout`, `queryStatus` and `parseCallback`, and give each partner an adapter that translates its codes into your statuses. This is known as an anti-corruption layer. Translate a code you have never seen into `Unknown` and raise an alert. If you guess that it means failure, the customer may pay again and you will have to refund them.

## Choosing a provider by security and reliability first

When people compare vendors, the price list usually comes out first. I look first at what is hardest to repair if the choice is wrong. Security comes first; for a payment gateway, ask for a valid PCI DSS attestation (the current version is 4.0.1). Reliability is next: is there a status API, how often do they resend a failed webhook, what does the reconciliation file look like? Slowness can be softened with a queue and poor documentation costs extra hours, so those come later.

For SMS OTP, have two senders ready, because when one is congested customers can't log in. One payment gateway is enough to start with, as long as the interface above is in place.

## Exercises

### Exercise 1: Design an eKYC integration flow

An eKYC service takes photos of an ID card and a face, reports the result by webhook 5 to 60 seconds later, and has an API to ask for the status of each request. How do you design the flow?

::::deep[Solution for Exercise 1]
The customer submits photos: encrypt and store them, create a `kyc_request` row with status `SUBMITTED`, put the partner call in a queue, and answer the customer right away.

A worker calls the partner with `kyc_request.id` as the idempotency key, a timeout, and spaced-out retries. Once the call succeeds, the status becomes `PROCESSING`.

The webhook arrives: check the signature on the raw body and the sending time, store it exactly as received, move to `APPROVED`, `REJECTED` or `NEEDS_REVIEW` with a conditional `UPDATE`, then return 2xx.

Every minute a job asks for the status of requests that have been `PROCESSING` for more than 2 minutes, with a rate limit so the partner doesn't block you.
::::

### Exercise 2: The customer paid but the order is still PENDING

A customer has been charged and the order is still `PENDING`. The log shows the gateway calling at 10:02 and your code replying `00` (received), but nothing changed in the database. The gateway didn't call again. What happened?

::::deep[Solution for Exercise 2]
The code replied `00` before the data was saved. Perhaps the update ran asynchronously and failed, or the commit failed after the reply had gone out. The gateway saw `00` and considered it done.

The fix: record the call and update the order in the same transaction, and reply `00` only after the commit. If the processing is slow, at least store the call in a table first.

Also store which code you replied with and how long it took, so next time you see it at a glance. And the job that asks for the status of overdue `PENDING` orders will update any orders that were missed, including today's.
::::

## Useful phrases for interviews

- "We evaluate integrations in this order: security first, then reliability, then performance, then complexity."
- "The fee table is a snapshot; we record the numbers and their date in an ADR."
- "The webhook is the fast path, and a status-query job is the safety net for the ones that never arrive."
- "We verify the signature on the raw bytes before we parse anything."
- "A valid signature isn't proof of a first delivery, so we also check a signed timestamp and dedupe by event id."
- "Our business code only talks to our own gateway interface; the provider's codes stay inside the adapter."
- "Unknown status codes map to an explicit unknown state and page someone; we never guess."
- "For disputes, we record not only what they sent us but what we replied and how long it took."
