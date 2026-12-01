---
title: "How does HMAC differ from a plain hash and a digital signature, and why sign requests despite HTTPS?"
level: mid
access: free
order: 140
subtopic: foundations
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
---

## Short answer

A **plain hash** can be computed by anyone, so it proves no origin; **HMAC** needs a **shared secret**; a **digital signature** signs with a **private key** and verifies with the public key. **HTTPS** only protects the **transport**; signing protects **the message itself**.

```mermaid
flowchart TD
  M["Message"] --> H["Hash: anyone computes"]
  M --> HM["HMAC: shared secret"]
  M --> SG["Signature: private key"]
  HM -->|"who can verify"| B1["Only secret holders"]
  SG -->|"who can verify"| B2["Anyone with public key"]
```

**3 points to say:**

1. Don't roll your own **`sha256(secret + message)`**; use standard **HMAC** and a **constant-time** comparison.
2. **Digital signatures** give **non-repudiation** and suit many consumers (RS256/ES256 + JWKS); **HMAC** is very fast and fits 1–1 webhooks.
3. **TLS terminates at the proxy** and does not stop replay; sign the **raw body bytes**, with a timestamp inside the signed part.

## 1. Why not `sha256(secret + message)`?

SHA-256 uses the Merkle–Damgård construction, so it's open to a **length extension attack**: knowing `sha256(secret + m)` and the length, an attacker can compute the hash of `secret + m + padding + anything` **without the secret**. HMAC is immune. Always compare in **constant time**:

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
byte[] sig = mac.doFinal((timestamp + "." + body).getBytes(UTF_8));
boolean ok = MessageDigest.isEqual(sig, HexFormat.of().parseHex(headerSig));   // never equals
```

## 2. HMAC or a digital signature?

| Criterion | HMAC | Digital signature (ECDSA/Ed25519/RSA) |
|---|---|---|
| Keys | One shared secret | A private/public key pair |
| Who can verify | Only secret holders | Anyone with the public key |
| Non-repudiation | No | Yes |
| Speed | Very fast | Slower |
| Used for | 1-to-1 webhooks, internal HS256 | Multi-consumer JWTs (RS256/ES256 + JWKS), document signing, software releases |

## 3. Why sign when you already have HTTPS?

- **TLS protects**: confidentiality and integrity in transit, server authentication (and client, with mTLS).
- **TLS doesn't protect**: data after TLS ends at the LB/gateway, content sitting in queues or logs, application-level **replay**, leaked secrets.

For payments, an HMAC over body + timestamp proves **the right partner sent exactly this content**, even across many hops.

## Follow-up questions

- **Can you sign parsed JSON?** No; sign the **raw body bytes**, since re-serializing can change field order and whitespace.
- **Can mTLS replace signatures?** They complement each other: mTLS authenticates the connection, HMAC/signatures the message.
- **Preventing replay?** Put a timestamp (and event id) inside the signed part and reject old messages.
- **Trap:** "With HTTPS there's no need to sign." TLS ends at the proxy and doesn't stop replay.
