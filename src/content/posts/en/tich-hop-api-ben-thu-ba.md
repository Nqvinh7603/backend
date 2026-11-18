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

> **Third-party integration** series: **1. Choosing a provider, webhooks and an anti-corruption layer** · [2. Timeouts, retries, circuit breakers and bulkheads](/en/posts/timeout-retry-va-circuit-breaker)

Every system ends up calling out: a payment gateway, a carrier sending SMS OTPs, an eKYC service, a shipping company, an e-invoicing provider. Each integration is a dependency you don't control: it's slow when you need it fast, returns cryptic errors, calls your webhook three times, changes its API version, and occasionally dies outright at peak hour. The course uses the VNPay QR gateway as its running example, and that specific material is already covered in the [payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay) and the [late IPNs and reconciliation post](/en/posts/thanh-toan-ipn-muon-va-doi-soat). This post extracts the **general playbook** that applies to any third party: the order to evaluate requirements in, choosing a provider, choosing an integration style, receiving webhooks safely, hiding the provider behind your own interface, logging and testing. The techniques that stop a slow or dead provider from taking your system down (timeouts, retries, circuit breakers, bulkheads) are in [part 2](/en/posts/timeout-retry-va-circuit-breaker).

The Java webhook-verification code in this post has been run on JDK 21; the interface and Spring configuration are sketches and weren't run.

## 1. Requirements analysis: what to evaluate, in what order

The course proposes this order: **security**, then **reliability**, then **performance** (throughput, latency), then **complexity**. The reasoning is the cost of getting it wrong: a security hole in a financial integration can lose real money you never get back; poor reliability corrupts order state and forces manual reconciliation; poor performance can be patched with caches, queues or more machines; and complexity is a cost you pay gradually in engineering time.

For the course's problem (a product that needs to take payments online, automatically), the requirements read: automated payments, strong security, low fees, many payment methods, plus soft factors like stability, technical support, promotions, UI, integration speed and the merchant portal. The answer is to integrate a payment gateway rather than dealing with each bank yourself.

### 1.1. Choosing a provider

The course is explicit that it isn't advertising anyone: every provider has strengths and weaknesses, and the choice depends on your specific requirements. These are the criteria I use to compare:

| Criterion | Concrete questions |
| --- | --- |
| Security, compliance | Current PCI DSS certification, at what level? How are requests signed? Fixed IPs for callbacks? |
| Fees | Per transaction (percentage + fixed fee), setup fee, monthly fee, refund fees |
| Reliability | Uptime SLA, maintenance windows, incident history, is there a status-query API, how are callbacks retried |
| Settlement | T+1 or T+n, reconciliation via files or an API |
| Integration | Docs, sandbox, SDKs, API versioning, time to get the first flow running |
| Operations | Technical support, merchant portal, partial refunds, reporting |
| Exit | What does switching cost: are card tokens portable, any contractual lock-in |

The slides list the compliance level and domestic QR fee schedule of five popular gateways at the time they were made (roughly 1.1% plus a fixed fee of a couple of thousand dong per transaction, with some adding a setup fee and a monthly fee). These numbers change with contracts and over time, so use the table as a template to fill in yourself, not as reference data.

:::pitfall[PCI DSS 3.2.1 is retired, and the fees on the slide are a snapshot]{level=mid}
The slide's compliance table shows most providers at PCI DSS 3.2.1. That version was retired by the PCI SSC on 31 March 2024; the current version is 4.0.1, whose "future-dated" requirements became mandatory on 31 March 2025 (for example MFA for all access to the cardholder data environment, and control of scripts on payment pages). When you evaluate a provider, ask for a valid **Attestation of Compliance** rather than trusting a line on their website. Likewise, fee schedules are negotiable and change over time; record the decision in an ADR along with the date the numbers were taken.
:::

:::tradeoff[One provider or several]{level=senior}
**One provider**: integrate once, reconcile one source, easier to negotiate volume pricing; but when they have an incident you lose revenue, and switching is hard. **Several providers** (say two payment gateways, two SMS carriers): failover when one dies, routing by fee or success rate; the cost is a shared abstraction, reconciling multiple sources, and twice the testing. For SMS OTPs, multiple providers is close to mandatory, because delivery rates swing by carrier and time of day. For payment gateways, start with one but put it behind your own interface (section 4) so adding a second later doesn't mean rewriting the checkout flow.
:::

## 2. Synchronous or asynchronous

The course's QR flow uses both: the backend calls synchronously to create the payment URL (step 4), while the result arrives **asynchronously**, through a server-to-server IPN (step 9.1) and through the browser returning (step 9.2). That's the general shape of any task a third party can't finish instantly: payments, eKYC, invoicing, shipping.

```mermaid
flowchart LR
    A[Our backend] -->|1. Sync call to create the request| B[Third party]
    B -->|2. Webhook when done| A
    A -->|3. Query status when the webhook is late| B
    J[Scheduled job] -->|4. Sweep stuck requests| A
```

| Style | When to use it | The cost |
| --- | --- | --- |
| Synchronous call, wait for the result | Fast tasks (under 1–2 s) where you need the answer now: exchange rates, address validation | Their latency and errors become yours |
| Synchronous create, result via webhook | Long or user-dependent tasks: payments, eKYC | A public endpoint to protect, plus duplicates, reordering and lost webhooks |
| Synchronous create, poll for status | The provider has no webhooks, or you can't expose an endpoint | Extra requests, latency tied to the poll interval, easy to hit rate limits |
| Put the call on your own queue, a worker calls out | The user doesn't need to wait: emails, SMS notifications, pushing orders to a carrier | One more broker, intermediate states, and you need a dead-letter path |

:::tradeoff[Trust webhooks, polling, or both]{level=senior}
Webhooks give low latency and cost no requests, but may never arrive (your endpoint was down when they called and they ran out of retries, a misconfigured URL, a firewall). Polling is more dependable but slower and eats quota. A robust design uses **both**, through the same idempotent update function: the webhook is the main path; when the user comes back, or a request passes its deadline without a result, you actively query the status; and a scheduled job sweeps stuck requests. That's exactly the "improvements" slide at the end of the course: the IPN can be missed, so step 9.2.3 actively asks the gateway, and if both paths are missed the backend sweeps periodically. Last comes daily reconciliation against the provider's files, as in the [reconciliation post](/en/posts/thanh-toan-ipn-muon-va-doi-soat).
:::

The last style in the table (a queue plus a worker that calls out) decouples the provider's latency from your user's request and flattens load spikes; the why and how of choosing a broker are in the [message broker post](/en/posts/message-broker-va-cach-chon).

## 3. Receiving webhooks safely

A webhook is a public endpoint that anyone on the Internet can call. The checklist, in processing order:

1. **Verify the signature on the raw body.** The sender signs with an HMAC under a secret specific to you (or a digital signature, verified with their public key). The slides present this as the one mechanism that solves integrity and authenticity together; the difference between HMACs and signatures is in the [encoding, hashing and signatures post](/en/posts/ma-hoa-hash-va-chu-ky-so).
2. **Replay protection**: a valid signature doesn't mean it's the first delivery. The sender includes a timestamp inside the signed content; reject anything more than 5 minutes off. On top of that, dedupe by event id.
3. **Filter by source IP** against the provider's published list (the course mentions this) as an extra layer, never a replacement for the signature.
4. **Store it verbatim, answer fast**: write the event to the DB (or an outbox) and return 2xx; heavy processing runs later. Senders have short timeouts; slow handling means redelivery.
5. **Return the right code** per their docs, because the reply code decides whether they retry (per the course: `00` on success, `01` when the order isn't found, and at the very least a try/catch so failures don't turn into stack traces).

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

You also need to know how the sender retries. A VNPay-style gateway resends the IPN when the merchant replies `01`, `04`, `97`, `99` or doesn't answer in time, up to 10 times within about 5 minutes (per the course slides; check the current docs). So your handler will see duplicates: sequential (one request, then another later) or **concurrent** (two at once), and it must be idempotent and safe under concurrency; the `UPDATE ... WHERE status = 'PENDING'` plus unique-constraint approach is in [idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan).

:::pitfall[Verifying the signature on re-serialized JSON instead of the raw body]{level=senior}
The controller takes `@RequestBody WebhookEvent event`, then calls `objectMapper.writeValueAsString(event)` to compute the HMAC. The re-serialized string is almost guaranteed to differ from the original bytes: field order, whitespace, number formatting, whether Unicode gets escaped. The result is a signature that "sometimes fails", until someone turns verification off to make it work. Always take the raw body (`@RequestBody byte[] raw` or `String`), verify against exactly those bytes, and only then parse. For VNPay-style gateways that sign the query string, the equivalent bug is re-encoding parameters differently from the gateway.
:::

:::pitfall[Webhooks arrive duplicated, late and out of order]{level=mid}
Senders deliver at least once: the same event can arrive several times, and `payment.refunded` can arrive before `payment.succeeded` when the first delivery of the latter failed and was retried later. Applying events in arrival order overwrites the newer state with the older one. The fix: dedupe by event id; move state through a state machine that only goes forward (a conditional UPDATE on the current state); and when in doubt, treat the webhook as a "something changed" signal and call their API for the latest state.
:::

## 4. An anti-corruption layer: keep their model out of your system

A common design mistake is letting the provider's DTOs and status codes flow straight into business code: `if (resp.getVnpResponseCode().equals("00"))` scattered across the order service. When you switch or add a provider, you edit everywhere. Put each third party behind an **anti-corruption layer**: an interface you define in your own domain language, plus one adapter per provider that handles signing, calling and mapping error codes.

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

The adapter is the only place that knows about `vnp_ResponseCode`, the ×100 amount unit, or how parameters are encoded for signing. It's the [Adapter pattern](/en/posts/adapter-va-factory-pattern) applied at a system boundary. A few more jobs belong in this layer:

- **Pin API and library versions** (the course mentions this): start on the latest supported version, then upgrade deliberately; turn on dependency vulnerability scanning (Dependabot, OWASP Dependency-Check), because the provider's SDK drags in a whole tree of libraries.
- **One secret per environment and per provider**, in a secret manager, rotatable.
- **Map unknown codes to `Unknown` and alert**, never default them to success or failure.

## 5. Logging and tracing every step

The course says to log the input and output of every step in the flow, on the success path, the failure path and exceptions alike, and to look at the Nginx log for the step where the browser comes back. The reason: when a customer says "I paid but the order is still pending", whoever is on call needs to tell, within minutes, how far the request got. In practice:

- Every outbound call and every inbound webhook writes one structured log line: provider, operation, our reference, their transaction id, HTTP status, business code, duration, attempt number, trace id.
- Store the important requests and responses verbatim (with sensitive data masked) in a dedicated table for reconciliation and disputes; centralized logs have short retention.
- Metrics per provider: p50/p99 latency, error rate by code, circuit-breaker state, webhooks rejected for bad signatures. Alert when p99 approaches their timeout or the error rate climbs.
- Propagate the trace id on outbound calls (the `traceparent` header) if they support it; at a minimum send your own reference so you can cross-check. Setting up tracing is covered in the [distributed tracing post](/en/posts/distributed-tracing-opentelemetry).

:::til[Recording "what we replied" matters as much as "what they sent"]{level=mid}
In a dispute with a provider ("the gateway says it sent the IPN, we say we never got it"), the receiving side's logs often only have the incoming request. But the real question is which code you replied with and how fast: reply `99` or time out and they retry, reply `00` and they stop. Storing the reply code and the handling time next to the callback record answers that immediately, and exposes subtle bugs like a handler that replies `00` before its transaction commits.
:::

## 6. Testing the integration

- The provider's **sandbox** for end-to-end flows and whatever scenarios they can simulate (success, customer cancels, wrong OTP). Testing payments in a sandbox is covered in the [reconciliation post](/en/posts/thanh-toan-ipn-muon-va-doi-soat).
- A **fake server** (WireMock, MockWebServer, or the JDK's `HttpServer` as in [part 2](/en/posts/timeout-retry-va-circuit-breaker)) in CI to test what the sandbox can't: responding slower than the timeout, 503 then 200, unknown codes, connections dropped mid-response, duplicate and out-of-order webhooks.
- **Signature tests with fixed vectors**: a sample payload, secret and signature taken from their docs, so that a library or encoding change can't silently break signing.
- **Contract tests** for the adapter: real (masked) sample responses are recorded and the adapter must map them correctly; when they change their API, the test goes red before production does.

## Exercises

### Exercise 1: Design an eKYC integration

An eKYC service accepts an ID-card photo and a selfie and returns a result after 5–60 seconds via webhook; it has no batch status API but does have a per-request status API. Design the flow.

**Solution**: A `kyc_request(id, user_id, provider_ref, status, created_at, updated_at)` table with states `SUBMITTED → PROCESSING → APPROVED | REJECTED | NEEDS_REVIEW`. The user uploads; the backend stores the images (encrypted, see [the personal data post](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), creates the record and queues the call; a worker calls the provider with `kyc_request.id` as the idempotency key, with a timeout and jittered retries, and stores `provider_ref`. The webhook: verify the signature on the raw body and the timestamp, store it verbatim, apply a conditional (forward-only) state transition, reply 2xx immediately. A job runs every minute to query requests stuck in `PROCESSING` for over 2 minutes, rate-limited so it stays within quota. The frontend shows "verifying" and gets the result by polling your own backend or via server-sent events. Unknown codes become `NEEDS_REVIEW` for manual review. Metrics: time from submission to result, and the lost-webhook rate (results that came from the job rather than the webhook).

## Interview questions

### Junior

:::interview[What is a webhook, and how is it different from polling?]{level=junior}
A webhook is the third party calling an endpoint of yours when something happens; polling is you asking them periodically. Webhooks are fast and cheap in requests, but they can be lost, duplicated or reordered, and they need a public endpoint protected by a signature. Polling is more dependable but slower and eats quota. A good system uses webhooks as the main path and polling as the safety net.
:::

:::interview[Why must a webhook or IPN handler be idempotent?]{level=junior}
Senders deliver at least once: they resend when they don't get a valid reply in time (a VNPay-style gateway resends up to about 10 times in 5 minutes), so the same event can arrive several times, even twice at the same moment. A non-idempotent handler credits money twice or decrements stock twice. Dedupe by event id and apply state changes with a conditional UPDATE so the second delivery does nothing.
:::

### Mid

:::interview[How do you protect a webhook endpoint?]{level=mid}
Verify the HMAC (or digital signature) on the raw body with a constant-time comparison; check a timestamp inside the signed content against replays; dedupe by event id; filter source IPs as an extra layer; store the event verbatim and return 2xx fast, processing later; move state through a forward-only state machine so duplicates and reordering are harmless; and reply with the documented codes, because they decide whether the sender retries.
:::

:::interview[Why wrap a provider behind your own interface?]{level=mid}
So the provider's status codes, DTOs, amount units and signing rules don't leak into business code (an anti-corruption layer). Switching or adding a provider means adding an adapter; business tests use a fake of the interface; unknown codes map to an `Unknown` state that raises an alert instead of being mistaken for success.
:::

:::interview[A `refunded` webhook arrives before `succeeded`. How do you handle it?]{level=mid}
Don't apply events in arrival order. State goes through a state machine that only allows forward transitions (a conditional UPDATE on the current state), so an older event arriving late is ignored rather than overwriting. When an event doesn't fit the current state, treat it as a signal, call the provider's API for the latest state, and apply that through the same update function. Store every event verbatim for investigation.
:::

### Senior

:::interview[How do you choose between two payment gateways, and how do you keep the option to switch?]{level=senior}
Evaluate in the order security, reliability, performance, complexity, plus cost: current PCI DSS certification (ask for the AOC), how requests are signed and callbacks protected, SLA and incident history, whether there's a status-query API and reconciliation files, settlement timing, total fees (per transaction, fixed, refunds), sandbox quality and support. Record the decision in an ADR with the date of the numbers. To keep switching possible: your own `PaymentGateway` interface, one adapter per provider, a provider-independent payment-attempt table, no card data on your side (redirect or hosted fields), and contract tests per adapter.
:::

:::interview[An eKYC integration returns results after 5–60 seconds. Synchronous or asynchronous?]{level=senior}
Asynchronous: holding a user request for 60 seconds holds a thread, tends to hit load balancer timeouts and can't absorb retries. Create the request (through a queue and worker, with the request id as the idempotency key), receive the result via a signed webhook, and add a job that queries the status of requests stuck past their deadline. The frontend shows "verifying" and asks your backend (polling or server-sent events), never the provider directly.
:::

## Useful phrases for interviews

- "We evaluate integrations in this order: security first, then reliability, then performance, then complexity."
- "The fee table is a snapshot; we record the numbers and their date in an ADR."
- "The webhook is the fast path, and a status-query job is the safety net for the ones that never arrive."
- "We verify the signature on the raw bytes before we parse anything."
- "A valid signature isn't proof of a first delivery, so we also check a signed timestamp and dedupe by event id."
- "Our business code only talks to our own gateway interface; the provider's codes stay inside the adapter."
- "Unknown status codes map to an explicit unknown state and page someone; we never guess."
- "For disputes, we record not only what they sent us but what we replied and how long it took."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
