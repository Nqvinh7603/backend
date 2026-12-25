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

A **plain hash** can be computed by anyone, so it proves no origin. **HMAC** needs a **shared secret**; a **digital signature** is made with a **private key** and anyone can verify it with the public key.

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

## 1. Why not `sha256(secret + message)`?

It's open to a **length extension attack**: knowing the hash, you can append data and still get a valid hash without the secret. HMAC is designed to prevent this.

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
boolean ok = MessageDigest.isEqual(mac.doFinal(rawBody), received);   // constant-time compare
```

## 2. HMAC or a digital signature?

HMAC is like a password two people share; a digital signature is a handwritten signature: only you can make it, anyone can check it.

| | HMAC | Digital signature (RS256, ES256) |
|---|---|---|
| Keys | one shared secret | private signs, public verifies |
| Non-repudiation | no | yes |
| Fits | 1–1 webhooks | many verifiers (JWKS) |

## 3. Why sign when you already have HTTPS?

TLS only protects the transport and ends at the proxy; signing protects the message itself, with a timestamp against replays.

## Follow-up questions

- **Sign which data?** The raw body bytes, not re-serialized JSON.
- **Why constant-time comparison?** Comparing byte by byte and stopping early leaks timing, letting attackers guess the signature.
- **Trap:** "With HTTPS you don't need to sign webhooks." HTTPS doesn't prove the sender or stop replays.
