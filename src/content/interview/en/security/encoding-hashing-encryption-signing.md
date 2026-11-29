---
title: "How do encoding, hashing, encryption and signing differ? Is a JWT payload secret?"
level: junior
access: free
order: 120
subtopic: foundations
tags: [cryptography, jwt, hashing]
posts: [ma-hoa-hash-va-chu-ky-so, xac-thuc-session-cookie-va-jwt, spring-security-rest-jwt-resource-server]
related: [hmac-vs-digital-signature, password-storage-bcrypt-argon2, resource-server-jwt-validation-checklist]
---

## Short answer

**Encoding** (Base64, URL encoding) only **changes the format**; anyone can decode it and it protects nothing. **Hashing** is **one-way**, used for integrity checks or comparisons. **Encryption** is two-way and **needs a key to read**: it protects confidentiality. **Signing** (HMAC, RSA/ECDSA) proves data **wasn't modified and who produced it**. A regular JWT (JWS) is only signed and Base64URL-encoded, so **anyone can read the payload**.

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

## Summary

- Encoding: format change, no security.
- Hashing: one-way, no key.
- Encryption: keyed, keeps secrets; signing: keyed, proves origin.
- JWTs (JWS) are readable: no sensitive data inside.

## Follow-up questions

- **Is a hash "one-way encryption"?** Better not to call it that; a hash has no key and can't be decrypted.
- **Does a plain hash prove origin?** No: an attacker modifies the data and recomputes the hash; you need HMAC or a signature.
- **The biggest real-world risk?** Key management (KMS, rotation), not algorithm strength.
- **Trap:** "JWTs are encrypted, so they can hold sensitive data." Base64 isn't encryption.
