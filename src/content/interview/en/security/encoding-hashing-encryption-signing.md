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
  wrong:
    - "The secret is only needed to create and check the signature. Reading the payload takes a Base64URL decode and no key."
    - "HS256 is HMAC-SHA256, a signing algorithm that encrypts nothing. An encrypted token is a JWE."
    - "HS256 is symmetric, so there is no public key, and reading the payload needs no key anyway."
---

## Short answer

**Encoding** just changes format, **hashing** is one-way, **encryption** needs a key to **read**, **signing** needs a key to **create** a tamper-proof signature. JWTs are usually only signed, so **anyone can read the payload**.

```mermaid
flowchart TD
  Q{"What do you need?"} -->|"change format"| E["Encoding: Base64"]
  Q -->|"compare, one-way"| H["Hashing: SHA-256"]
  Q -->|"keep secret"| C["Encryption: AES-GCM"]
  Q -->|"tamper-proof, origin"| S["Signing: HMAC, ECDSA"]
```

**3 points to say:**

1. Base64 is not security.
2. A plain hash doesn't prove origin.
3. Keep sensitive data out of JWTs.

## 1. How do the four differ?

Like sending a letter: encoding is writing it in another alphabet (anyone can translate), hashing is the letter's fingerprint, encryption is locking it in a box, signing is a wax seal proving it's genuine.

| Technique | Needs a key? | Protects |
|---|---|---|
| Encoding (Base64) | no | nothing |
| Hashing (SHA-256) | no | detects accidental change |
| Encryption (AES) | yes, to read | secrecy |
| Signing (HMAC, RSA) | yes, to create | tampering, proof of origin |

## 2. Is a JWT payload secret?

No. A signed JWT (JWS) only Base64URL-encodes the payload; anyone holding the token can decode and read the ID number or email. The signature prevents changes, it doesn't hide anything.

## Follow-up questions

- **Symmetric or asymmetric: which is safer?** Both are safe with the right algorithm; asymmetric suits many verifiers.
- **What about passwords?** A slow salted hash like bcrypt or Argon2, never plain SHA-256.
- **Trap:** "A signed JWT keeps its data secret." Signing only stops tampering; to hide data you encrypt (JWE).
