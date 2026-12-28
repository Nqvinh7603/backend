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

Encoding only changes how data is written, hashing is one-way, encryption needs a key to read the data back, and signing needs a key to create the signature. A JWT is usually only signed, so anyone holding it can read the payload.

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

## 1. Decoding a JWT payload takes no key

Take the middle part of a JWT, run it through a Base64 decoder, and the national ID number appears:

```java
String payload = "eyJzdWIiOiI0MiIsImNjY2QiOiIwMDEwOTkwMTIzNDUifQ";
new String(Base64.getUrlDecoder().decode(payload));
// {"sub":"42","cccd":"001099012345"}
```

The code uses no secret, because Base64URL is an encoding. The usual kind of JWT is a JWS: the server signs the header and payload so that changes are detected, and the content stays in the open. To hide the content use a JWE, or more simply, put only the user ID in the token.

## 2. A hash detects changes, a signature tells who made it

The SHA-256 of a file tells you whether the download was corrupted. Someone who alters the file can compute a new hash too, since SHA-256 takes no key.

HMAC and digital signatures add a key to that step. With HMAC both sides hold the same secret. With RSA or ECDSA the issuer signs with a private key, and anyone with the public key can verify.

## 3. AES-GCM is for data you must read back

A bank account number that accounting has to see again is encrypted with AES-GCM, with the key kept outside the DB. A password never needs to be read back, so it gets a slow hash.

## Follow-up questions

- **Symmetric or asymmetric: which is safer?** Both are safe with the right algorithm. Asymmetric is convenient when many parties need to verify.
- **What about passwords?** bcrypt or Argon2, with a salt. Plain SHA-256 is so fast that guessing is easy.
- **Trap:** Seeing a signature on the JWT and feeling free to put emails and ID numbers in the payload. Once the token lands in a log, so does that data.
