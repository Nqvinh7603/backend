---
title: "How do encoding, hashing, encryption and signing differ? Is a JWT payload secret?"
level: junior
access: free
order: 20
tags: [cryptography, jwt, hashing]
posts: [ma-hoa-hash-va-chu-ky-so, xac-thuc-session-cookie-va-jwt, spring-security-rest-jwt-resource-server]
related: [hmac-vs-digital-signature, password-storage-bcrypt-argon2, resource-server-jwt-validation-checklist]
---

## Short answer

Encoding (Base64, URL encoding) only changes the format; anyone can decode it, so it gives no security. Hashing is one-way and is used for integrity checks or comparison. Encryption is two-way and readable only with the key — it protects confidentiality. Signing (HMAC, RSA/ECDSA) proves the data wasn't modified and who produced it. A regular JWT (JWS) is only signed and Base64URL-encoded, so anyone can read the payload.

## Deep dive

| | Reversible? | Needs a key? | Protects |
|---|---|---|---|
| Encoding | Yes, no key | No | Nothing |
| Hashing (SHA-256) | No | No | Integrity (if the hash itself is protected) |
| Encryption (AES-GCM, RSA-OAEP) | Yes, with key | Yes | Confidentiality (+ integrity with AEAD) |
| Signing (HMAC, ECDSA) | N/A | Yes | Integrity + origin |

### JWT

A JWT is `header.payload.signature`, each part Base64URL. The signature guarantees nobody can change claims undetected, but it hides nothing: paste it into jwt.io and you can read it. Therefore:

- Don't put email, phone numbers, national IDs or balances in the payload; use an opaque internal ID as `sub`.
- Tokens end up in logs, browser history and proxies — treat the payload as public.
- If the content must be hidden, use JWE, or opaque tokens plus introspection.

### Is symmetric or asymmetric more secure?

Neither is inherently "more secure": AES-256 and RSA-3072/ECDSA P-256 are both strong enough. The difference is key distribution: symmetric is fast but both sides must share a secret; asymmetric lets you publish the public key. TLS combines both: asymmetric key exchange, symmetric bulk encryption.

## Tips & follow-ups

- Follow-up: "Is a hash one-way encryption?" → better not to call it that; a hash has no key and cannot be decrypted.
- Strong point: a bare hash doesn't prove origin — an attacker modifies the data and recomputes the hash; you need HMAC or a signature.
- Mention that the real-world risk is mostly key management (KMS, rotation), not algorithm strength.
- **Common misconception:** "JWTs are encrypted, so they're safe for sensitive data" — Base64 is not encryption.
