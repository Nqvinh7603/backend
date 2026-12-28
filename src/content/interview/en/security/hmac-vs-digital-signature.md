---
title: "How does HMAC differ from a plain hash and a digital signature, and why sign requests despite HTTPS?"
level: mid
access: pro
order: 140
subtopic: foundations
tier: extended
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
quiz:
  question: "A webhook sends `sha256(secret + body)` so the receiver can verify it. What is the problem and what should be used?"
  options:
    - "No problem, SHA-256 is strong so prefixing a secret is safe"
    - "Homemade schemes fall to length extension; use standard HMAC, compare in constant time"
    - "Switch to MD5 to be faster with large bodies"
    - "HTTPS alone is enough, so the signature can go"
  answer: 1
  why: "`sha256(secret + message)` is open to a length extension attack: knowing the hash lets you append data without the secret. HMAC is immune; HTTPS only protects the transport, not the message itself."
  wrong:
    - "SHA-256 resists collisions, but anyone who knows the hash can continue it to cover a body with extra data appended."
    - "MD5 has the same length extension flaw and its collision resistance is broken. Speed is not the problem here."
    - "HTTPS only protects the channel and does not say who sent the request. Anyone who knows the webhook URL can POST to it."
---

## Short answer

Anyone can compute a plain hash, so it doesn't prove who sent the message. HMAC needs a secret shared by both sides. A digital signature is made with a private key, and anyone with the public key can verify it.

```mermaid
flowchart TD
  M["Message"] --> H["Hash: anyone computes"]
  M --> HM["HMAC: shared secret"]
  M --> SG["Signature: private key"]
  HM -->|"who can verify"| B1["Only secret holders"]
  SG -->|"who can verify"| B2["Anyone with public key"]
```

**3 points to say:**

1. Never roll your own `sha256(secret + body)`.
2. Compare signatures in constant time.
3. HTTPS doesn't replace message signing.

## 1. `sha256(secret + body)` falls to a length extension attack

A payment webhook arrives with the body `order=7&amount=500000` and a header holding `sha256(secret + body)`. SHA-256 lets you carry on hashing from an existing hash. So whoever gets hold of this pair can append `&amount=900000` and compute a valid hash, needing only to guess the secret's length.

HMAC mixes the secret into two rounds of hashing, so nobody can carry on from the result. Java ships with it:

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
boolean ok = MessageDigest.isEqual(mac.doFinal(rawBody), received);   // constant-time compare
```

## 2. HMAC for two parties, a digital signature for many verifiers

For a payment gateway sending webhooks to one shop, choose HMAC: one secret configured at both ends is all it takes. The downside is that the shop can produce the same signature itself, so in a dispute nobody can prove who signed.

When many services verify the same JWT, choose a digital signature such as RS256 or ES256. Only the token issuer holds the private key, and the services fetch the public key through JWKS.

## 3. HTTPS ends at the proxy, the signature travels with the message

TLS usually stops at the proxy, and beyond that it no longer protects the body. It also doesn't say who sent the request, since anyone who knows the webhook URL can POST to it. The signature is part of the request, so your handler can still check it. Sign a timestamp too and reject requests that are too old, to stop replays.

## Follow-up questions

- **Sign which data?** The raw body bytes, not re-serialized JSON.
- **Why constant-time comparison?** Comparing byte by byte and stopping early leaks timing, letting attackers guess the signature.
- **Trap:** Drop webhook signing because you have HTTPS, and anyone who knows the URL can send a fake "paid" notification.
