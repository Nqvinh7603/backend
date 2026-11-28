---
title: "How do you prevent replay on webhooks/partner APIs and rotate signing secrets without downtime?"
level: senior
access: pro
order: 200
tags: [webhook, replay-attack, key-rotation, hmac]
posts: [tan-cong-web-va-owasp-top-10, ma-hoa-hash-va-chu-ky-so]
related: [hmac-vs-digital-signature, aes-gcm-encrypt-pii-column, searchable-encrypted-pii-blind-index]
---

## Short answer

**A signature alone doesn't stop replay**: a captured valid request stays valid. **Sign a timestamp and a nonce too**, reject timestamps outside a window (e.g. 5 minutes) and nonces already seen in that window, plus **idempotency by transaction id** in the business layer. Zero-downtime secret rotation relies on a **`key_id`** in every signature and a period where the verifier **accepts both the old and new keys**.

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

## Summary

- Signature: integrity; timestamp + nonce: freshness; idempotency: business effect.
- Verify the signature first, then record the nonce.
- Key rotation: a `kid` + a period accepting both keys.
- One secret per partner.

## Follow-up questions

- **Clock skew between the two sides?** Use NTP, a window of a few minutes, and return a clear error so the partner knows.
- **Why one secret per partner?** A leak at one partner doesn't affect others, and each can be revoked separately.
- **Log rejected nonces?** Yes, and alert on spikes: a sign of replay or a partner-side bug.
- **Trap:** "A timestamp alone is enough." Within a 5-minute window a request can still be replayed many times.
