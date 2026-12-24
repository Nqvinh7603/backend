---
title: "How do you prevent replay on webhooks/partner APIs and rotate signing secrets without downtime?"
level: senior
access: max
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
  wrong:
    - "HMAC depends only on the secret and the content: an identical resend still matches, and nothing counts uses."
    - "TLS only prevents replay inside one connection. Whoever has the request opens a new connection and sends it again."
    - "RSA only changes verification to a public key. A captured request resent as is still carries a correct signature."
---

## Short answer

**A signature alone doesn't stop replays**: a captured valid request stays valid. **Sign the timestamp and a nonce too**, add **idempotency by event ID**, and rotate secrets with a **`kid`**.

```mermaid
flowchart TD
  R["Webhook arrives"] --> T{"Timestamp within 5 minutes?"}
  T -->|"yes"| S{"HMAC valid for kid key?"}
  S -->|"yes"| N{"SETNX nonce is new?"}
  N -->|"yes"| P["Process, event_id UNIQUE"]
  T -->|"no"| X["Reject"]
```

**3 points to say:**

1. Reject requests older than 5 minutes.
2. Verify the signature before recording the nonce.
3. One secret per partner.

## 1. How do you check an incoming request?

Like a dated cheque: the signature proves it's genuine, but you check the date so nobody cashes an old cheque again.

- Verify the signature over `timestamp + "." + rawBody`.
- Timestamp off by more than 5 minutes: reject.
- Nonce already seen in Redis (TTL ≥ the window): reject.
- Event ID already in `processed_events`: return 200, don't redo it.

## 2. How do you rotate the secret with no downtime?

- Load both the old key `k1` and the new key `k2`, chosen by the `kid` header.
- The sender switches to signing with `k2`.
- Wait until no `k1`-signed requests remain, then remove the old key.

## 3. Why is idempotency still required?

The sender retries when it doesn't get a 200 in time; the same event can legitimately arrive several times, so processing must be safe to repeat with the same result.

## Follow-up questions

- **Does an RSA signature stop replays?** No, every kind of signature only stops tampering.
- **Rotating a data-encryption key?** Store a `keyId` with the data and re-encrypt gradually in the background.
- **Trap:** "Signed with HMAC, so nobody can replay it." A captured request still carries a valid signature.
