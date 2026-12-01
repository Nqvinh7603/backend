---
title: "How do you prevent replay on webhooks/partner APIs and rotate signing secrets without downtime?"
level: senior
access: pro
order: 620
subtopic: service-to-service
tags: [webhook, replay-attack, key-rotation, hmac]
posts: [tan-cong-web-va-owasp-top-10, ma-hoa-hash-va-chu-ky-so]
related: [hmac-vs-digital-signature, aes-gcm-encrypt-pii-column]
quiz:
  question: "A webhook is correctly HMAC-signed. An attacker captures a valid request and resends it unchanged an hour later. What stops it?"
  options:
    - "The HMAC signature, since each signature is valid only once"
    - "HTTPS, since TLS prevents replay at the application level"
    - "Signing a timestamp and nonce, and rejecting requests outside the window"
    - "Switching from HMAC to an RSA digital signature"
  answer: 2
  why: "A signature only prevents tampering: a captured request stays valid as is, with RSA or HMAC alike. A signed timestamp blocks old requests, a nonce blocks resends within the window, and idempotency by event id covers the rest."
---

## Short answer

**A signature alone doesn't stop replay**: a captured valid request stays valid. **Sign the timestamp and a nonce too**, reject requests outside the window (say 5 minutes) or with a seen nonce, plus **idempotency by event ID**; rotate secrets with a **`kid`** and a period that **accepts both old and new keys**.

```mermaid
flowchart TD
  R["Webhook arrives"] --> T{"Timestamp within 5 minutes?"}
  T -->|"yes"| S{"HMAC valid for kid key?"}
  S -->|"yes"| N{"SETNX nonce is new?"}
  N -->|"yes"| P["Process, event_id UNIQUE"]
  T -->|"no"| X["Reject"]
```

**3 points to say:**

1. The signature covers **integrity**, timestamp + nonce cover **freshness**, idempotency (`processed_events`) covers **business effect**; senders retry, so idempotency is always required.
2. **Verify the signature first, then record the nonce**, with nonce TTL ≥ the timestamp window.
3. Key rotation: load **both `k1` and `k2`**, the signer switches to `kid=k2`, wait until `k1`-signed data expires, then remove it; **one secret per partner**.

## 1. How do you check an incoming request?

```java
long ts = Long.parseLong(req.getHeader("X-Timestamp"));
if (Math.abs(now - ts) > 300) throw unauthorized();
String payload = ts + "." + nonce + "." + rawBody;
if (!verifyHmac(keys.get(kid), payload, signature)) throw unauthorized();
// record the nonce only AFTER the signature checks out, atomically
Boolean fresh = redis.opsForValue().setIfAbsent("nonce:" + kid + ":" + nonce, "1", Duration.ofMinutes(10));
if (!Boolean.TRUE.equals(fresh)) throw conflict();
```

- **Verify the signature before storing the nonce**, or attackers can flood Redis with junk nonces.
- **Nonce TTL ≥ the timestamp window**, so memory stays bounded.
- **Business layer**: a `processed_events(event_id UNIQUE)` table; reprocessing the same event is a no-op. Webhook senders retry, so idempotency is mandatory even without attackers.

## 2. How do you rotate a secret with zero downtime?

1. Create key `k2` in the secret manager/KMS; the verifier loads **both `k1` and `k2`** (dynamic reload, no deploy).
2. The signer switches to `k2` and sends `kid=k2` in a header (or sends two signatures in parallel, as Stripe does).
3. Wait out the lifetime of data signed with `k1` (webhook retries, live tokens), then remove `k1`.

**If a secret leaks**: rotate now, investigate later, and shorten the overlap period.

## 3. What about data-encryption keys?

With envelope encryption, rotating the KEK **only re-encrypts the DEKs**. Old ciphertexts carry a `keyId` and still decrypt; re-encrypt them gradually with a background job.

## Follow-up questions

- **Clock skew between the two sides?** Use NTP, a window of a few minutes, and return a clear error so the partner knows.
- **Why one secret per partner?** A leak at one partner doesn't affect others, and each can be revoked separately.
- **Log rejected nonces?** Yes, and alert on spikes: a sign of replay or a partner-side bug.
- **Trap:** "A timestamp alone is enough." Within a 5-minute window a request can still be replayed many times.
