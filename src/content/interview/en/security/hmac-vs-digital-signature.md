---
title: "How does HMAC differ from a plain hash and a digital signature, and why sign requests despite HTTPS?"
level: mid
access: free
order: 140
subtopic: foundations
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
---

## Short answer

A **plain hash** can be computed by anyone, so it **doesn't prove origin**. **HMAC** mixes a **shared secret** into the hash: only holders of the secret can create and verify it. A **digital signature** uses a **private key to sign and a public key to verify**: verifiers can't forge it, and it gives **non-repudiation**. **HTTPS only protects the transport** between the two TLS endpoints; signing protects **the message itself**, through every proxy, queue and log.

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

## Summary

- A plain hash doesn't prove origin.
- HMAC: a shared secret; signatures: private/public, non-repudiation.
- Don't roll your own `sha256(secret + m)`; compare in constant time.
- TLS protects the transport; signatures protect the message.

## Follow-up questions

- **Can you sign parsed JSON?** No; sign the **raw body bytes**, since re-serializing can change field order and whitespace.
- **Can mTLS replace signatures?** They complement each other: mTLS authenticates the connection, HMAC/signatures the message.
- **Preventing replay?** Put a timestamp (and event id) inside the signed part and reject old messages.
- **Trap:** "With HTTPS there's no need to sign." TLS ends at the proxy and doesn't stop replay.
