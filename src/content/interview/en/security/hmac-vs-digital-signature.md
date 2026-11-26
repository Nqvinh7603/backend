---
title: "How does HMAC differ from a plain hash and a digital signature, and why sign requests despite HTTPS?"
level: mid
access: free
order: 140
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
---

## Short answer

Anyone can compute a plain hash, so it proves nothing about origin. HMAC mixes a shared secret into the hash: only parties holding the secret can create or verify it. A digital signature uses a private key to sign and a public key to verify — verifiers can't forge signatures, and you get non-repudiation. HTTPS only protects the link between two TLS endpoints; signing protects the message itself, across proxies, queues and logs.

## Deep dive

### Why not `sha256(secret + message)`?

SHA-256 uses the Merkle–Damgård construction, so it's vulnerable to a **length extension attack**: knowing `sha256(secret + m)` and the length, an attacker can compute the hash of `secret + m + padding + extra` without the secret. HMAC (`H((K ⊕ opad) ‖ H((K ⊕ ipad) ‖ m))`) is immune. Always compare with `MessageDigest.isEqual` (constant-time).

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
byte[] sig = mac.doFinal((timestamp + "." + body).getBytes(UTF_8));
boolean ok = MessageDigest.isEqual(sig, HexFormat.of().parseHex(headerSig));
```

### HMAC or digital signature?

| | HMAC | Digital signature (ECDSA/Ed25519/RSA) |
|---|---|---|
| Keys | One shared secret | Private/public pair |
| Who can verify | Only secret holders | Anyone with the public key |
| Non-repudiation | No | Yes |
| Speed | Very fast | Slower |
| Use for | 1-to-1 webhooks, internal HS256 | JWTs with many consumers (RS256/ES256 + JWKS), document signing, software releases |

### What TLS does and doesn't protect

It protects: confidentiality and integrity in transit, server authentication (and client with mTLS). It doesn't protect: data after TLS terminates at the load balancer/gateway, content in queues or logs, application-level replay, or leaked endpoints and secrets. For payments, an HMAC over body + timestamp proves the right partner sent exactly that content, even across many hops.

## Tips & follow-ups

- Follow-up: "Can you sign the parsed JSON?" → no; sign the raw body bytes, since re-serializing may reorder fields or change whitespace.
- Strong point: mention length extension and constant-time comparison — two details often missed.
- Mention mTLS as a complement for B2B: authentication at the connection layer, HMAC/signatures at the message layer.
- **Common misconception:** "With HTTPS you don't need signatures" — TLS terminates at proxies and doesn't stop replay.
