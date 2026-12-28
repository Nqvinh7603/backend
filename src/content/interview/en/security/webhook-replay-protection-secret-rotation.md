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

A signature only stops tampering; a captured request stays valid. Sign a timestamp and nonce too, make processing idempotent, and rotate secrets with a `kid`.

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

## 1. Sign a timestamp and nonce to block replayed webhooks

A webhook signed at 10:00 is sent again by an attacker at 11:00. No byte has changed, so the HMAC still matches. To stop this, the sender signs `timestamp + "." + nonce + "." + rawBody` and the receiver checks in order:

1. Timestamp off by more than 5 minutes: reject. The 11:00 copy ends here.
2. Wrong HMAC: reject.
3. Nonce already in Redis: reject, which stops copies sent within the 5 minutes.

Keep the nonce for 10 minutes, since the timestamp may be off by 5 in either direction. The nonce must be part of what is signed, or the attacker simply swaps in a new one.

## 2. A UNIQUE `event_id` prevents duplicates when the partner retries

The network is slow, no 200 comes back, and the partner signs again with a new timestamp and nonce, so the request passes all three checks. Store a UNIQUE `event_id` in `processed_events`, in the same transaction as the work. If the ID is already there, return 200 and don't redo it.

## 3. Rotating the webhook signing key from `k1` to `k2`

The receiver loads both keys first and picks one by the `kid` header; only then does the sender start signing with `k2`. Do it the other way round and every webhook signed with `k2` is rejected. When the logs show no more `kid=k1`, remove the old key. If `k1` has leaked, remove it at once and accept losing a few requests.

## Follow-up questions

- **Does an RSA signature stop replays?** No, every kind of signature only stops tampering.
- **Rotating a data-encryption key?** Store a `keyId` with the data and re-encrypt gradually in the background.
- **Trap:** Record the nonce before checking the signature and anyone can fill Redis with junk nonces, or use up a real request's nonce first.
