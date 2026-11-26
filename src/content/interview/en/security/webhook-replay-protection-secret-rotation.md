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

A signature alone doesn't stop replay: a captured valid request stays valid. Sign the timestamp and a nonce too, reject timestamps outside a window (e.g. 5 minutes) and nonces already seen within it, and add idempotency on the transaction ID at the business layer. Zero-downtime secret rotation relies on a `key_id` attached to every signature and a period during which verifiers accept both the old and new key.

## Deep dive

### Verifying an incoming request

```java
long ts = Long.parseLong(req.getHeader("X-Timestamp"));
if (Math.abs(now - ts) > 300) throw unauthorized();
String payload = ts + "." + nonce + "." + rawBody;
if (!verifyHmac(keys.get(kid), payload, signature)) throw unauthorized();
// record the nonce only AFTER the signature is valid, atomically
Boolean fresh = redis.opsForValue().setIfAbsent("nonce:" + kid + ":" + nonce, "1", Duration.ofMinutes(10));
if (!Boolean.TRUE.equals(fresh)) throw conflict();
```

- Verify the signature before storing the nonce; otherwise attackers spam junk nonces to fill Redis.
- Nonce TTL ≥ the timestamp window, so memory stays bounded.
- Business layer: a `processed_events(event_id UNIQUE)` table — reprocessing the same event is a no-op. Webhook senders retry anyway, so idempotency is required even without attackers.

### Rotating secrets/keys without downtime

1. Create a new key `k2` in the secret manager/KMS; verifiers load both `k1` and `k2` (dynamic reload, no deploy).
2. The signer switches to `k2` and sends `kid=k2` in a header (or sends two signatures in parallel, as Stripe does).
3. Wait until everything signed with `k1` has expired (webhook retries, live tokens), then remove `k1`.

For data-encryption keys: with envelope encryption, rotating the KEK only re-encrypts DEKs; old ciphertext carries its `keyId`, so it still decrypts, and a background job re-encrypts gradually. If a secret leaks: rotate first, investigate later, and shorten the old-key acceptance period.

## Tips & follow-ups

- Follow-up: "What about clock skew between parties?" → use NTP and a window of a few minutes; return a clear error so the partner knows.
- Strong point: separate three layers — signature (integrity), timestamp + nonce (freshness), idempotency (business effect).
- Mention one secret per partner, so a leak at one doesn't affect others and each can be revoked individually.
- **Common misconception:** "A timestamp alone is enough" — within a 5-minute window the request can still be replayed many times.
