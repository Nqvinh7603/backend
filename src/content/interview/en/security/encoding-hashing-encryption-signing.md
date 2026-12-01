---
title: "How do encoding, hashing, encryption and signing differ? Is a JWT payload secret?"
level: junior
access: free
order: 120
subtopic: foundations
tags: [cryptography, jwt, hashing]
posts: [ma-hoa-hash-va-chu-ky-so, xac-thuc-session-cookie-va-jwt, spring-security-rest-jwt-resource-server]
related: [hmac-vs-digital-signature, password-storage-bcrypt-argon2, resource-server-jwt-validation-checklist]
quiz:
  question: "A server issues a JWT (HS256) with the user's national ID number in the payload. Who can read that number?"
  options:
    - "Anyone holding the token, since the payload is just Base64URL"
    - "Only the server with the secret, since the token is signed"
    - "Nobody, since HS256 encrypts the payload"
    - "Only clients holding the server's public key"
  answer: 0
  why: "A JWS is signed, not encrypted: the signature prevents tampering, but the payload is readable after Base64URL decoding. Signing and encrypting are different jobs, so keep sensitive data out of the payload."
---

## Short answer

**Encoding** only changes format, **hashing** is one-way, **encryption** needs a key to **read** (secrecy), **signing** needs a key to **create** (tamper-proof, proves origin). A normal JWT is only signed, so **anyone can read the payload**.

```mermaid
flowchart TD
  Q{"What do you need?"} -->|"change format"| E["Encoding: Base64"]
  Q -->|"compare, one-way"| H["Hashing: SHA-256"]
  Q -->|"keep secret"| C["Encryption: AES-GCM"]
  Q -->|"tamper-proof, origin"| S["Signing: HMAC, ECDSA"]
```

**3 points to say:**

1. **Encoding** decodes for anyone and protects nothing; a **plain hash** has no key, so it **proves no origin** (modify, then recompute the hash).
2. **Encryption** protects secrecy (AEAD adds integrity); **signing** (HMAC, RSA/ECDSA) protects integrity + origin.
3. A JWT (**JWS**) is only signed + **Base64URL**: never put sensitive data in the payload.

## 1. How do the four differ?

| Technique | Reversible? | Needs a key? | Protects |
|---|---|---|---|
| Encoding | Yes, no key | No | Nothing |
| Hashing (SHA-256) | No | No | Integrity (if the hash is protected) |
| Encryption (AES-GCM, RSA-OAEP) | Yes, with a key | Yes | Confidentiality (+ integrity with AEAD) |
| Signing (HMAC, ECDSA) | Not applicable | Yes | Integrity + origin |

## 2. Is a JWT payload secret?

A JWT is `header.payload.signature`, each part Base64URL. The signature guarantees **no claim can be changed undetected**, but it **doesn't hide the content**: paste it into jwt.io and it's readable.

```text
eyJzdWIiOiJ1XzQyIn0  →  {"sub":"u_42"}   // just Base64URL
```

- Don't put emails, phone numbers, national ids or balances in the payload; use a hard-to-guess internal id as `sub`.
- Tokens end up in logs, history and proxies: treat the payload as **public data**.
- To hide content: **JWE**, or opaque tokens + introspection.

## 3. Is symmetric or asymmetric crypto safer?

Neither is inherently "safer": AES-256 and RSA-3072/ECDSA P-256 are both strong enough. The difference is **key distribution**:

- **Symmetric**: fast, but both sides must share the secret.
- **Asymmetric**: the public key can be published.
- **TLS** combines them: asymmetric key exchange, symmetric data encryption.

## Follow-up questions

- **Is a hash "one-way encryption"?** Better not to call it that; a hash has no key and can't be decrypted.
- **Does a plain hash prove origin?** No: an attacker modifies the data and recomputes the hash; you need HMAC or a signature.
- **The biggest real-world risk?** Key management (KMS, rotation), not algorithm strength.
- **Trap:** "JWTs are encrypted, so they can hold sensitive data." Base64 isn't encryption.
