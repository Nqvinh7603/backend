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
- Evaluate in this order: security → reliability → performance → complexity (by the cost of getting it wrong).
- Long tasks (payments, eKYC): create synchronously, receive the result asynchronously via webhook.
- Webhooks are the main path; polling and a sweep job are the safety net, all through one idempotent update function.
- Webhooks: verify the signature on the **raw body**, check the timestamp, dedupe by event id, store and return 2xx fast.
- Duplicate and out-of-order webhooks: a forward-only state machine (conditional UPDATE).
- Anti-corruption layer: the provider's status codes live only in the adapter; unknown codes become `Unknown` and alert.
- Trap #1: computing the HMAC over re-serialized JSON, so the signature "sometimes fails", and someone turns verification off.

**Picture it:** the provider speaks a foreign language; the adapter is the company's only interpreter, so changing partners means changing the interpreter.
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

## 1. Requirements analysis: what to evaluate, in what order

**Key idea:** check first whatever loses the most when it's wrong.

| Order | When it's wrong |
| --- | --- |
| 1. Security | You lose real money you never get back |
| 2. Reliability | Orders end up in the wrong state, forcing manual reconciliation |
| 3. Performance (throughput, latency) | Still fixable with caches, queues, more machines |
| 4. Complexity | Paid gradually in engineering time |

### 1.1. Choosing a provider

There is no "best" provider. Compare across seven groups: security, fees, reliability, settlement, integration, operations, exit cost.

:::pitfall[PCI DSS 3.2.1 is retired, and fee schedules are a snapshot in time]{level=mid}
PCI DSS 3.2.1 was retired on 31/03/2024; the current version is 4.0.1: ask for a valid **Attestation of Compliance** (AOC). Fees change over time: record the decision in an ADR with the date of the figures.
:::

::::deep[Provider selection criteria, fee schedules and current PCI DSS]
| Criterion | Concrete questions |
| --- | --- |
| Security, compliance | Current PCI DSS certification, at what level? How are requests signed? Fixed IPs for callbacks? |
| Fees | Per transaction (percentage + fixed fee), setup fee, monthly fee, refund fees |
| Reliability | Uptime SLA, maintenance windows, incident history, is there a status-query API, how are callbacks retried |
| Settlement | Settlement (money landing in the merchant account) T+1 or T+n, reconciliation via files or an API |
| Integration | Docs, sandbox, SDKs, API versioning, time to get the first flow running |
| Operations | Technical support, merchant portal, partial refunds, reporting |
| Exit | What does switching cost: are card tokens portable, any contractual lock-in |

The compliance level and domestic QR fee schedule of five popular gateways, at one point in time: roughly 1.1% plus a couple of thousand dong per transaction, with some adding a setup fee and a monthly fee. These numbers change with contracts and over time. Use the table as a template to fill in yourself, not as reference data.
**The sample problem:**

A product needs to take payments online, automatically. Requirements: automated payments, strong security, low fees, many payment methods, plus soft factors (stability, technical support, promotions, UI, integration speed, merchant portal). The answer: integrate a payment gateway rather than dealing with each bank yourself.

- Each provider has strengths and weaknesses, and the choice depends on your requirements. Exit cost means switching to someone else. Many comparison tables still list PCI DSS 3.2.1.
- The PCI SSC retired 3.2.1; the "future-dated" requirements of 4.0.1 became mandatory on 31/03/2025 (for example MFA for all access to the cardholder data environment, script control on payment pages). The AOC is the attestation document, don't trust one line on a website. Fees are negotiable; an ADR is an Architecture Decision Record.
- One provider: integrate once, reconcile one source, negotiate volume pricing; hard to switch. Several: routing by fee or success rate. SMS OTP needs several because delivery rates swing by carrier and time of day.
::::

:::tradeoff[One provider or several]{level=senior}
One provider is easy to integrate, reconcile and negotiate with, but their incident is your lost revenue; several give failover at the cost of a shared abstraction, multi-source reconciliation and twice the testing. SMS OTP almost requires several; payment gateways start with one, behind your own interface (section 4).
:::

## 2. Synchronous or asynchronous

**Key idea:** if the third party finishes instantly, call synchronously; if it takes a while, create synchronously and receive the result asynchronously. The same shape fits payments, eKYC, invoicing and shipping.

```mermaid
flowchart LR
    A[Our backend] -->|1. Sync call to create the request| B[Third party]
    B -->|2. Webhook when done| A
    A -->|3. Query status when the webhook is late| B
    J[Scheduled job] -->|4. Sweep stuck requests| A
```

| Style | When to use it | The cost |
| --- | --- | --- |
| Synchronous, wait for the result | Fast (under 1–2 s): exchange rates, address validation | Their latency and errors become yours |
| Synchronous create, result via webhook | Long or user-dependent: payments, eKYC | A public endpoint; duplicates, reordering, loss |
| Synchronous create, polling | The provider has no webhooks | Extra requests, latency, easy to hit rate limits |
| Queue + worker | No need to wait: emails, SMS, pushing orders | One more broker, a dead-letter path |

:::tradeoff[Trust webhooks, polling, or both]{level=senior}
Webhooks are low-latency but may never arrive (your endpoint was down when they called, a wrong URL, a firewall); polling is more dependable but slower and eats quota. Use **both** through the same idempotent update function: the webhook is the main path; when the user comes back or a request passes its deadline, query the status; a job sweeps stuck requests; daily reconciliation against their files ([reconciliation post](/en/posts/thanh-toan-ipn-muon-va-doi-soat)).
:::

::::deep[More on integration styles]
- The VNPay QR flow: the payment URL is created synchronously (step 4), and the result arrives through a server-to-server IPN (step 9.1) and through the browser returning (step 9.2).
- A webhook is the third party calling an endpoint of yours when something happens; polling is you asking them periodically. Webhooks cost no requests; they're lost when the provider runs out of retries.
- The queue + worker style decouples the provider's latency from the user's request and flattens load spikes; choosing a broker is covered in the [message broker post](/en/posts/message-broker-va-cach-chon).
- Polling also fits when you can't expose an endpoint; latency is tied to the poll interval. A queue adds intermediate states; more examples are SMS notifications and pushing orders to a carrier.
- The scheduled sweep is for when both paths above are missed.
::::

## 3. Receiving webhooks safely

**Key idea:** a webhook is a public endpoint anyone can call: verify the signature on the raw body, block replays, store and answer fast, tolerate duplicates and reordering.

| Step | What |
| --- | --- |
| 1. Signature on the raw body | HMAC or digital signature ([encoding, hashing and signatures post](/en/posts/ma-hoa-hash-va-chu-ky-so)) |
| 2. Replay protection | Signed timestamp, reject anything more than 5 minutes off; dedupe by event id |
| 3. Source IP filter | An extra layer, never instead of the signature |
| 4. Store, then return 2xx | Write to the DB (or an outbox), heavy processing later |
| 5. Return the right code | Typically `00` on success, `01` when the order isn't found |

`MessageDigest.isEqual` compares in constant time, so nobody can guess the signature from response timing (the code has been run on JDK 21):

```java
static String sign(byte[] secret, long ts, String body) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    return HexFormat.of().formatHex(mac.doFinal((ts + "." + body).getBytes(StandardCharsets.UTF_8)));
}

static String verifyWebhook(byte[] secret, String tsHeader, String sigHeader, String body, Clock clock) throws Exception {
    long ts;
    try { ts = Long.parseLong(tsHeader); } catch (NumberFormatException e) { return "reject: bad timestamp"; }
    if (Math.abs(clock.instant().getEpochSecond() - ts) > 300) return "reject: outside 5-minute window";
    byte[] expected = HexFormat.of().parseHex(sign(secret, ts, body));
    byte[] given;
    try { given = HexFormat.of().parseHex(sigHeader); } catch (IllegalArgumentException e) { return "reject: bad signature format"; }
    return MessageDigest.isEqual(expected, given) ? "accept" : "reject: signature mismatch";
}
// valid: accept; tampered body: signature mismatch; redelivered 10 minutes later: outside 5-minute window (verified)
```

VNPay resends the IPN when the merchant replies `01`, `04`, `97`, `99` or doesn't answer in time, up to 10 times within about 5 minutes: the handler must be idempotent and safe under **concurrent** delivery ([idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan)).

:::pitfall[Verifying the signature on re-serialized JSON instead of the raw body]{level=senior}
An HMAC over `objectMapper.writeValueAsString(event)` almost certainly differs from the original bytes, so the signature "sometimes fails". Take `@RequestBody byte[] raw` or `String`, verify those exact bytes, then parse.
:::

:::pitfall[Webhooks arrive duplicated, late and out of order]{level=mid}
`payment.refunded` can arrive before `payment.succeeded`. Dedupe by event id, move state forward only; when in doubt, call their API for the latest state.
:::

::::deep[Webhook handling details]
- The HMAC uses a secret specific to you; a digital signature is verified with their public key. The timestamp sits inside the signed content. Write the event to the DB, then return 2xx. At the very least a try/catch so failures don't become stack traces.
- An HMAC is a hash keyed with a shared secret; the signature guarantees integrity and origin together. A replay is an attacker resending an old valid request: a valid signature doesn't mean it's the first delivery.
- The IP filter uses the provider's published list. Slow handling means redelivery. The returned code, per their docs, decides whether they retry.
- VNPay retry counts: check the current docs. The handler sees duplicates, sequential or concurrent; the approach is `UPDATE ... WHERE status = 'PENDING'` plus a unique constraint.
- The raw-body trap: the controller takes `@RequestBody WebhookEvent event`. The re-serialized string differs in field order, whitespace, number formatting, whether Unicode is escaped; then someone turns verification off to make it work. For gateways like VNPay that sign the query string, the equivalent bug is re-encoding parameters differently from the gateway.
- Senders deliver at least once (one or more times). The other event arrives later when its first delivery failed and was retried; applying in arrival order overwrites newer state with older. The state machine uses a conditional UPDATE on the current state; treat the webhook as a "something changed" signal.
::::

## 4. An anti-corruption layer: keep their model out of your system

**Key idea:** put each third party behind an **anti-corruption layer**: an interface in your own domain language, plus one adapter per provider that handles signing, calling and mapping error codes.

The common mistake: `if (resp.getVnpResponseCode().equals("00"))` scattered across the order service, so switching providers means editing everywhere. A sketch (not run):

```java
public interface PaymentGateway {
    CheckoutSession createCheckout(PaymentAttempt attempt);          // URL or QR
    GatewayStatus queryStatus(String attemptRef);                   // for the reconciliation job
    WebhookOutcome parseCallback(Map<String, String> rawParams);    // verify signature + map
}

public sealed interface GatewayStatus {
    record Paid(long amountMinor, String providerTxnId, Instant paidAt) implements GatewayStatus {}
    record Failed(String reason) implements GatewayStatus {}
    record Pending() implements GatewayStatus {}
    record Unknown(String rawCode) implements GatewayStatus {}       // unknown code: don't guess, alert
}
```

The adapter is the only place that knows about `vnp_ResponseCode`, the ×100 amount unit, or how parameters are encoded for signing: the [Adapter pattern](/en/posts/adapter-va-factory-pattern) at a system boundary.

::::deep[Other jobs of the adapter layer: versions, secrets, unknown codes]
- **Pin API and library versions**: start on the latest supported version, then upgrade deliberately. Turn on dependency vulnerability scanning (Dependabot, OWASP Dependency-Check), because the provider's SDK drags in a whole tree of libraries.
- **One secret per environment and per provider**, in a secret manager, rotatable.
- **Map unknown codes to `Unknown` and alert**, never default them to success or failure.
- The provider's DTOs and status codes must not flow straight into business code.
::::

## 5. Logging and tracing every step

**Key idea:** log the input and output of every step, success, failure and exceptions alike; when a customer says "I paid but the order is still pending", whoever is on call can tell within minutes how far the request got.

At a minimum: one structured log line per outbound call and inbound webhook (your reference, their transaction id), a dedicated table with verbatim important requests/responses, per-provider metrics and a trace id propagated on outbound calls.

:::til[Recording "what we replied" matters as much as "what they sent"]{level=mid}
Reply `99` or time out and they retry, reply `00` and they stop. Store the reply code and handling time next to the callback record; it exposes bugs like a handler replying `00` before its transaction commits.
:::

::::deep[Details: log fields, the verbatim table, metrics and trace ids]
- The structured log line holds: provider, operation, our reference, their transaction id, HTTP status, business code, duration, attempt number, trace id.
- Store the important requests and responses verbatim (with sensitive data masked) in a dedicated table, because centralized logs have short retention.
- Metrics per provider: p50/p99 latency, error rate by code, circuit-breaker state, webhooks rejected for bad signatures. Alert when p99 approaches their timeout or the error rate climbs.
- Propagate the trace id in the `traceparent` header if they support it; at a minimum send your own reference so you can cross-check. Setting up tracing is covered in the [distributed tracing post](/en/posts/distributed-tracing-opentelemetry).
- Check the Nginx log too, for the step where the browser comes back. Verbatim copies serve reconciliation and disputes.
- In a dispute ("the gateway says it sent the IPN, we say we never got it"), the receiving side's logs often only have the incoming request; the real question is which code you replied with and how fast. Storing the reply code answers that immediately.
::::

## 6. Testing the integration

**Key idea:** the sandbox for end-to-end flows, a fake server in CI for failures the sandbox can't produce, fixed tests for signatures and mapping.

| Kind | What it checks |
| --- | --- |
| Sandbox | Success, customer cancels, wrong OTP ([reconciliation post](/en/posts/thanh-toan-ipn-muon-va-doi-soat)) |
| Fake server (WireMock, MockWebServer, the JDK's `HttpServer` as in [part 2](/en/posts/timeout-retry-va-circuit-breaker)) | Slower than the timeout, 503 then 200, unknown codes, dropped connections, duplicate and out-of-order webhooks |
| Fixed signature vectors | A sample payload, secret and signature from their docs |
| Contract tests for the adapter | Real (masked) sample responses map correctly; an API change turns the test red before production |

## Exercises

### Exercise 1: Design an eKYC integration

An eKYC service accepts an ID-card photo and a selfie and returns a result after 5–60 seconds via webhook; it has no batch status API but does have a per-request status API. Design the flow.

::::deep[Solution to Exercise 1: an asynchronous eKYC flow]
- **Table** `kyc_request(id, user_id, provider_ref, status, created_at, updated_at)`, states `SUBMITTED → PROCESSING → APPROVED | REJECTED | NEEDS_REVIEW`.
- **Submit**: the user uploads; the backend stores the images (encrypted, see [the personal data post](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), creates the record and queues the call.
- **Worker** calls the provider with `kyc_request.id` as the idempotency key, with a timeout and jittered retries, and stores `provider_ref`.
- **Webhook**: verify the signature on the raw body and the timestamp, store it verbatim, apply a conditional (forward-only) state transition, reply 2xx immediately.
- **Job** runs every minute to query requests stuck in `PROCESSING` for over 2 minutes, rate-limited so it stays within quota.
- **Frontend** shows "verifying" and gets the result by polling your own backend or via server-sent events.
- Unknown codes become `NEEDS_REVIEW` for manual review.
- **Metrics**: time from submission to result; the lost-webhook rate (results that came from the job rather than the webhook).
::::

## Remember

- [ ] Why security comes first and complexity last.
- [ ] When to call synchronously, use webhooks, polling or a queue; why use both webhooks and polling.
- [ ] The five steps for receiving webhooks safely; why verify on the raw body.
- [ ] Handling duplicate, concurrent and out-of-order webhooks.
- [ ] What an anti-corruption layer keeps out of business code; why unknown codes become `Unknown`.
- [ ] Store "what we replied" for every webhook.

Further reading for the AI era: [Calling an LLM from the backend: timeouts, retries, streaming and fallbacks](/en/posts/goi-llm-tu-backend), the same wrapping applied to LLM calls.

## Useful phrases for interviews

- "We evaluate integrations in this order: security first, then reliability, then performance, then complexity."
- "The fee table is a snapshot; we record the numbers and their date in an ADR."
- "The webhook is the fast path, and a status-query job is the safety net for the ones that never arrive."
- "We verify the signature on the raw bytes before we parse anything."
- "A valid signature isn't proof of a first delivery, so we also check a signed timestamp and dedupe by event id."
- "Our business code only talks to our own gateway interface; the provider's codes stay inside the adapter."
- "Unknown status codes map to an explicit unknown state and page someone; we never guess."
- "For disputes, we record not only what they sent us but what we replied and how long it took."
