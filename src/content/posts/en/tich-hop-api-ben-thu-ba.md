---
title: "Third-party integration: choosing a provider, sync versus async, webhooks and an anti-corruption layer"
description: "A common playbook for integrating payment gateways, SMS, eKYC or shipping providers: the order to evaluate requirements in, provider selection criteria, picking an integration style, receiving webhooks safely, hiding the provider behind your own interface, logging and testing."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [third-party-integration, webhook, anti-corruption-layer, vendor-selection, signature-verification]
---

Every third-party integration (payment gateway, SMS OTP, eKYC, shipping) is a dependency you don't control: slow, cryptic errors, duplicate webhooks, API changes. This post extracts the **general playbook**. The concrete VNPay QR example lives in the [payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay) and the [late IPNs and reconciliation post](/en/posts/thanh-toan-ipn-muon-va-doi-soat); timeouts, retries, circuit breakers and bulkheads are in [part 2](/en/posts/timeout-retry-va-circuit-breaker).

:::summary
```mermaid
flowchart LR
    A["Our backend"] -->|"1. synchronous call to create"| B["Third party"]
    B -->|"2. webhook when done"| A
    A -->|"3. ask for status when the webhook is late"| B
    J["Job scanning stuck requests"] --> A
```

- Evaluate in order: **security → reliability → performance → complexity** (by the cost of getting it wrong).
- Long tasks (payments, eKYC): call synchronously to create, receive the result asynchronously via **webhook**.
- Webhooks are the main path; polling and a scanning job are the safety net; all go through one **idempotent** update.
- Webhooks: verify the signature on the **raw body**, check the timestamp, dedupe by event id, store then return 2xx fast.
- **Anti-corruption layer**: the provider's status codes live only in the adapter; unknown codes become `Unknown`.

**Read on if:** you are about to integrate a payment gateway, eKYC, or any external API that sends webhooks.
:::

::::sheet
### Evaluating and picking a vendor
Assess in order of **cost of getting it wrong**: what loses the most goes first. There's no "best" vendor, only one that fits the requirements.

- **Security** wrong: real money lost, unrecoverable
- **Reliability** wrong: orders in wrong states, manual reconciliation
- **Performance** poor: offset with cache, queues, more machines
- **Complexity**: paid off over time in engineer hours

### Sync or async
Instant work: call synchronously. Long work (payments, eKYC): **call synchronously to create**, get the result asynchronously via **webhook**, with polling as the safety net.

```mermaid
flowchart TD
  A["Backend creates the request"] --> B["Third party"]
  B -->|"webhook when done"| U["Idempotent update function"]
  P["Query status when late"] --> U
  J["Job sweeps stuck requests"] --> U
  R["Daily reconciliation"] --> U
```

### Receiving webhooks safely
A webhook is a public endpoint anyone can call. Verify the signature on the **raw body**, then parse.

| Step | Stops |
| --- | --- |
| HMAC over the raw body | Forgery, tampering |
| Timestamp off by > 5 min | Replays of old requests |
| Dedupe by event id | Double processing |
| Store, then 2xx fast | Resends due to slow handling |

### Duplicates and reordering
Senders deliver **at least once**: `refunded` can arrive before `succeeded`. A forward-only state machine uses a conditional UPDATE.

```sql
UPDATE payment SET status = 'PAID'
WHERE id = ? AND status = 'PENDING';
-- 0 rows: duplicate or already further
```

### The anti-corruption layer
An **anti-corruption layer**: an interface in your own business language, one adapter per vendor. Codes like `vnp_ResponseCode` live only in the adapter.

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
- Webhook is the main path; polling and sweep jobs are the net.
- Compare signatures with `MessageDigest.isEqual` (constant time).
- Log "what code we replied with, and how fast" too.
- Test: sandbox, a fault-injecting fake server, fixed signature vectors.
### Interview points
- Webhook vs polling? → They call you vs you ask periodically.
- Securing a webhook endpoint? → Raw-body signature, timestamp, dedupe by event id.
- eKYC taking 5–60 s? → Create synchronously, result via webhook.
### Common mistakes
- HMAC over re-serialized JSON: signature "sometimes wrong", then checks get disabled.
- Vendor status codes scattered across business services.
- Applying webhooks in arrival order, so state moves backwards.
::::

## 1. The problem

A webhook controller takes `@RequestBody WebhookEvent` and computes the HMAC over re-serialized JSON. The signature is "sometimes wrong" because field order and whitespace differ from the original bytes. A week later someone **disables signature checks** to make it work: now anyone can call the public endpoint and change order status.

## 2. Key idea

The provider speaks a foreign language; the adapter is the company's only interpreter. Changing partners means changing the interpreter. Look first at what costs most when wrong: a security mistake loses real money, a performance mistake can be patched with caches and machines.

| Style | Use when | Don't use when |
| --- | --- | --- |
| Synchronous, wait for the result | fast, under 1–2 s: exchange rates, address checks | long tasks: their latency becomes yours |
| Create synchronously, result via webhook | payments, eKYC | you can't expose a public endpoint |
| Create synchronously, poll | they have no webhooks | they rate-limit tightly |
| Queue + worker | no need to wait: email, SMS, pushing orders | the user needs the result now |

A webhook may never arrive (endpoint down when they call, wrong URL). Use **both**: webhooks as the main path; ask for status when overdue; a job scans stuck requests; daily reconciliation by file.

### 2.1 Receiving webhooks safely

| Step | What |
| --- | --- |
| 1. Signature on the raw body | take `byte[]`/`String`, verify the HMAC, then parse |
| 2. Replay protection | a signed timestamp, reject skew over 5 minutes; dedupe by event id |
| 3. Store, then 2xx | write to the DB or outbox; heavy work runs later |
| 4. Tolerate duplicates and reordering | `refunded` can arrive before `succeeded`: the state machine only moves forward |
| 5. Record what you replied | the response code decides whether they retry |

Source IP filtering is an extra layer, not a replacement for signatures. VNPay resends IPNs when the merchant returns an error or doesn't answer in time, so the handler must be safe under **concurrency**.

## 3. In Java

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

Outside the adapter, business code sees only `PaymentGateway` with `createCheckout`, `queryStatus`, `parseCallback` and our own enums; no `vnp_ResponseCode` leaks out. Other languages: Node.js needs `express.raw()` to keep the raw body; Go reads `io.ReadAll(r.Body)` before `json.Unmarshal`.

::::deep[Choosing a provider]
Compare across seven groups: security and compliance, fees, reliability (SLA, a status query API, callback retries), settlement (T+1 or T+n, reconciliation by file or API), integration (docs, sandbox), operations (support, incident channels), exit cost.

PCI DSS 3.2.1 retired on 31/03/2024; the current version is 4.0.1: ask for a valid Attestation of Compliance. Fee schedules change: record them in an ADR with the date you took them.

One provider is easy to integrate and reconcile, but their outage is your lost revenue; several give failover but double reconciliation and testing. SMS OTP nearly always needs several; payment gateways usually start with one, behind your own interface.
::::

## 4. Working with AI

**Give the AI:** adapters from the provider's docs, fixed signature test vectors, a mock server (WireMock) for slow responses, 503s, unknown codes, duplicate webhooks.

**Check in AI-written code:**

- [ ] Signatures are verified on the raw body, compared with `MessageDigest.isEqual`.
- [ ] Timestamps are checked and event ids deduplicated.
- [ ] State transitions are conditional `UPDATE`s that only move forward.
- [ ] Provider codes never appear outside the adapter; unknown codes become `Unknown` and alert.
- [ ] Outbound calls have timeouts and idempotency keys; each call logs one line with both sides' reference ids.

## 5. Exercises

### Exercise 1: Designing an eKYC integration

An eKYC service takes an ID card photo and a portrait, returns results 5–60 s later via webhook, and offers a per-request status API. Design the flow.

::::deep[Solution to Exercise 1]
- **Table** `kyc_request(id, user_id, provider_ref, status, ...)`, states `SUBMITTED → PROCESSING → APPROVED | REJECTED | NEEDS_REVIEW`.
- **Submit**: store the encrypted images, create the record, queue the call.
- **Worker** calls the provider with idempotency key = `kyc_request.id`, a timeout, jittered retries.
- **Webhook**: verify the raw-body signature and timestamp, store it verbatim, transition conditionally, return 2xx at once.
- **Job** every minute queries requests stuck in `PROCESSING` for over 2 minutes, rate-limited.
- Unknown codes become `NEEDS_REVIEW` for a human.
::::

### Exercise 2: "Paid but the order is still pending"

A customer was charged but the order is still `PENDING`. Logs show an IPN at 10:02 and the handler returned `00`, yet the DB didn't change. The gateway won't resend. Diagnose and fix.

::::deep[Solution to Exercise 2]
The handler returned `00` **before** the transaction committed (e.g. it replied in the controller while the update ran asynchronously and failed, or the commit failed after the response went out). The gateway saw `00` and stopped retrying.

Fix: return `00` only after a durable write (the callback record plus the status change in one transaction, or an outbox write first). Store the response code and handling time next to the callback record so this kind of bug is visible at once. A job querying overdue `PENDING` payments is the final safety net.
::::

## Summary

- Security first, complexity last.
- Long tasks: create synchronously, results via webhook, plus polling and a scanning job.
- Verify signatures on the raw body, check timestamps, dedupe, store then 2xx.
- The state machine only moves forward; duplicate and out-of-order webhooks are normal.
- Provider codes live only in the adapter.

Read more: [Integrating the VNPay gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay).

## Useful phrases for interviews

- "We evaluate integrations in this order: security first, then reliability, then performance, then complexity."
- "The fee table is a snapshot; we record the numbers and their date in an ADR."
- "The webhook is the fast path, and a status-query job is the safety net for the ones that never arrive."
- "We verify the signature on the raw bytes before we parse anything."
- "A valid signature isn't proof of a first delivery, so we also check a signed timestamp and dedupe by event id."
- "Our business code only talks to our own gateway interface; the provider's codes stay inside the adapter."
- "Unknown status codes map to an explicit unknown state and page someone; we never guess."
- "For disputes, we record not only what they sent us but what we replied and how long it took."
