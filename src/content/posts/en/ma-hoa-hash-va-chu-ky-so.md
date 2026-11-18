---
title: "Encoding, hashing, encryption and signatures: picking the right crypto tool as a backend engineer"
description: "Encoding, hashing, encryption, MACs and digital signatures: which question each one answers, HMAC versus signatures for APIs, symmetric versus asymmetric, what TLS does and doesn't protect, and secret management at the level a backend engineer needs."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [hashing, encryption, hmac, digital-signature, tls]
---

> **Backend security** series: **1. Encoding, hashing, encryption and signatures** · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

A surprising number of security holes start with a sentence that uses the wrong word: "passwords are encrypted with MD5", "the JWT is encrypted, so it's safe", "we store phone numbers in Base64". Each one confuses one tool with another, and the price is data that leaks while everyone believes it's protected. This first post of the security series lays the groundwork: the four families of tools (encoding, hashing, encryption, signing), which question each one answers, when to reach for an HMAC and when for a digital signature, and then TLS and secret management at the level a backend engineer needs. The two case studies that apply these tools (storing passwords, encrypting personal data) are in [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

No cryptography maths required. The Java code uses only JDK 21 (`javax.crypto`, `java.security`) and has been run.

## 1. Four questions, four tools

The simplest way to keep them apart is to ask: what am I trying to guarantee?

| Question | Tool | Key? | Reversible? |
| --- | --- | --- | --- |
| Can another system read this format? | Encoding (Base64, URL encoding, JSON, serialization) | No | Yes, by anyone |
| Has the data changed? (no attacker involved) | Hash (SHA-256, BLAKE2) | No | No |
| Has the data been tampered with **and** did it come from whoever holds the secret? | MAC (HMAC-SHA256/512) | Symmetric key | No |
| Same, but the verifier must not be able to forge signatures | Digital signature (Ed25519, ECDSA, RSA-PSS) | Key pair | No |
| Can outsiders read the content? | Encryption (AES-GCM, ChaCha20-Poly1305; RSA/ECDH for key exchange) | Yes | Yes, for the key holder |

### 1.1. Encoding: a format change that protects nothing

Encoding turns data into a format another system can consume, like a fruit that has three different names in three regions: the name changes, the fruit doesn't. Examples: Base64 to put bytes into JSON or a header, URL encoding to put special characters in a query string, serialization to turn an object into bytes and back. There's no key; anyone who knows the algorithm (that is, everyone) can reverse it.

:::pitfall[Base64 is not encryption: JWT payloads and Basic auth headers are readable by anyone]{level=junior}
Base64 only maps bytes to 64 printable characters, and anyone can undo it with one command (`base64 -d`). An `Authorization: Basic ...` header contains the raw `username:password`, and the payload of an ordinary JWT can be read on jwt.io. So never put sensitive data in a JWT payload because "it's encoded", and only accept Basic auth over TLS. A quick code-review check: `Base64.getEncoder()` being called on a password or a card number is a red flag.
:::

### 1.2. Hashing: a fixed-length fingerprint

A hash function maps input of any length to a fixed-length value (SHA-256 always produces 32 bytes, whether the input is one character or 1 MB; verified). A cryptographic hash needs three properties:

- **One-way** (preimage resistance): given a digest, you can't find an input.
- **Second-preimage resistance**: given one input, you can't find a different input with the same digest.
- **Collision resistance**: you can't find any two inputs with the same digest.

Collisions always exist mathematically (infinite inputs, finite outputs); what matters is that **nobody can find one** in practice. MD5 and SHA-1 have lost that property: MD5 collisions take seconds, and in 2017 the SHAttered team published two different PDF files with the same SHA-1.

A plain (unkeyed) hash only proves integrity when **there's no attacker**: a downloaded file matches a checksum published over a trusted channel, de-duplicating files by content, a hash index in a database, a cache key. If an attacker can modify the data, they can recompute the hash too, and that's when you need a MAC or a signature.

:::pitfall[MD5 and SHA-1 are not "strong checksums"]{level=mid}
Some material files MD5 and SHA-1 under "strong checksum". They're only fit for checksums **without an adversary** (detecting a corrupted copy, partition keys, ETags). Anywhere someone is deliberately forging things (signatures, certificates, package integrity, passwords) use SHA-256 or SHA-3/BLAKE2. Git is slowly moving to SHA-256 for exactly this reason. And for passwords even SHA-256 is the wrong tool (see [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

### 1.3. Encryption: secrecy, reversible for whoever holds the key

Encryption turns plaintext into ciphertext using an algorithm and a key; only someone with the decryption key gets the plaintext back. Two families:

- **Symmetric** (AES, ChaCha20): the same key encrypts and decrypts. Very fast (CPUs have AES-NI instructions, several GB/s), used for bulk data.
- **Asymmetric** (RSA, elliptic-curve schemes): the public and private keys differ. Hundreds to thousands of times slower, used for key exchange and signatures, not for encrypting large data.

:::tradeoff[Symmetric vs asymmetric: the difference is key distribution, not "which is more secure"]{level=mid}
The course slide says symmetric is "faster but less secure" and asymmetric "more secure but slower". The speed half is right; the security half isn't: AES-256 is not weaker than RSA-3072, and strength depends on key size and correct use. The real difference is **key distribution**: symmetric needs both parties to hold the same secret (exchanged over a safe channel, one key per pair of parties), while asymmetric lets you publish the encryption or verification key. That's why real systems are **hybrid**: TLS uses ECDHE (asymmetric) to agree on a session key and then encrypts the data with AES-GCM or ChaCha20-Poly1305 (symmetric). Pick symmetric when the same party encrypts and decrypts (column encryption in your DB); asymmetric when sender and receiver can't share a secret.
:::

For symmetric encryption, "use AES-256" is only half the answer; the other half is the **mode**. Use AES-GCM (or ChaCha20-Poly1305): it's authenticated encryption (AEAD), hiding the content and detecting tampering. ECB leaks patterns (identical blocks give identical ciphertext), and CBC without a MAC is open to padding-oracle attacks. `Cipher.getInstance("AES")` in Java defaults to `AES/ECB/PKCS5Padding`, so always spell out `AES/GCM/NoPadding`.

### 1.4. MACs and digital signatures: integrity plus authenticity

The course's case study: a merchant integrates a payment gateway. It must create a payment request (with no sensitive data in it) and guarantee (1) **integrity**: the request isn't modified on the way, and (2) **authenticity**: it really came from the merchant. The request passes through the customer's browser, where anyone can edit the URL, so trusting HTTPS alone isn't enough.

Encryption isn't needed (nothing is secret), and a plain hash isn't enough (whoever edits `amount` just recomputes it). The answer is a **keyed hash**: HMAC. Merchant and gateway share a secret; the request carries `HMAC-SHA512(payload, secret)`. Without the secret, nobody can produce a valid signature for a modified payload. The details of signing a VNPay-style URL are in the [payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay).

```java
static String hmacHex(byte[] key, String data) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA512");
    mac.init(new SecretKeySpec(key, "HmacSHA512"));
    return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
}

static boolean verifyHmac(byte[] key, String data, String sigHex) throws Exception {
    byte[] expected = HexFormat.of().parseHex(hmacHex(key, data));
    byte[] given;
    try { given = HexFormat.of().parseHex(sigHex); } catch (IllegalArgumentException e) { return false; }
    return MessageDigest.isEqual(expected, given);   // constant-time comparison
}
// original payload -> true, payload with a modified amount -> false (verified)
```

:::pitfall[Rolling your own `sha256(secret + message)` instead of HMAC]{level=senior}
With SHA-256 and SHA-512 (Merkle–Damgård construction), knowing `sha256(secret || message)` and the secret's length is enough to compute `sha256(secret || message || padding || extra)` without knowing the secret: a length-extension attack. The attacker appends `&amount=1` to the request and computes a valid "signature" themselves. HMAC was designed (two keyed hash passes) to prevent exactly this. Rule: don't invent ways to combine keys and hashes; use `Mac.getInstance("HmacSHA256")`. And compare signatures with `MessageDigest.isEqual`, not `String.equals` (which stops at the first differing byte and leaks information through response time).
:::

A **digital signature** solves the same problem with a key pair: the signer uses the private key, anyone with the public key can verify, but nobody other than the signer can produce a signature. The flow: hash the data, sign the hash with the private key, send the data with the signature; the receiver recomputes the hash and checks the signature with the public key.

```java
KeyPair kp = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
Signature signer = Signature.getInstance("Ed25519");
signer.initSign(kp.getPrivate());
signer.update(payload.getBytes(StandardCharsets.UTF_8));
byte[] sig = signer.sign();                       // 64 bytes

Signature verifier = Signature.getInstance("Ed25519");
verifier.initVerify(kp.getPublic());
verifier.update(payload.getBytes(StandardCharsets.UTF_8));
boolean ok = verifier.verify(sig);                // true (verified)
```

:::tradeoff[HMAC or a digital signature between two parties]{level=senior}
**HMAC**: fast, short signatures, simple code; but both sides hold the same secret, so the receiver can also produce a signature "from" the sender (no non-repudiation), and every partner needs its own secret that has to be distributed and rotated safely. A good fit for one-to-one integrations like a merchant and a payment gateway, or webhooks. **Digital signature**: only the signer holds the private key, and the public key can go to any number of verifiers (an identity provider's JWKS, signed e-invoices), giving non-repudiation; the cost is slower operations, longer signatures (RSA-2048 is 256 bytes, Ed25519 is 64) and managing the public key's lifecycle. One issuer, many verifiers: signatures. Two parties who trust each other and want speed: HMAC.
:::

:::pitfall[Signing is not "encrypting the hash with the private key"]{level=mid}
Many diagrams (the course slide included) describe a signature as "encrypt the hash with the private key, decrypt with the public key". That's only true for textbook RSA and it misleads: ECDSA and Ed25519 involve no "encryption" at all, and real RSA uses different padding for signing (PSS) and for encryption (OAEP). Use the verbs "sign" and "verify", and the `Signature` API rather than `Cipher` with a private key. Likewise, "SHA-256 is used for digital signatures" means SHA-256 is the hash **inside** a signature scheme such as RSA-PSS-SHA256 or ECDSA-P256-SHA256; on its own it signs nothing.
:::

### 1.5. The comparison table, corrected

The slide has an encryption-versus-hashing table. This version keeps the main idea and fixes a few cells:

| | Encryption | Hash | MAC | Digital signature |
| --- | --- | --- | --- | --- |
| Purpose | Confidentiality | Integrity (no adversary) | Integrity + origin | Integrity + origin + non-repudiation |
| Reversible | Yes, with the key | No | No | No |
| Key | Symmetric or key pair | None | Shared secret | Key pair |
| Output length | Plaintext + nonce + tag | Fixed | Fixed | Fixed per algorithm |
| Cost | Symmetric very cheap, asymmetric expensive | Cheap | Cheap | More expensive than HMAC |
| Examples | National ID column, backup files, TLS | Hash index, dedup, checksum | Signing gateway requests, webhooks, JWT HS256 | JWT RS256/ES256, TLS certificates, package signing |

"Passwords" are deliberately missing from the table: storing passwords needs its own family of functions, see [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

## 2. TLS on one page

TLS is what turns HTTP into HTTPS, and it uses all four tools above:

1. The client sends a `ClientHello` with the algorithms it supports and an ephemeral ECDHE key share.
2. The server returns its own ECDHE share, its **certificate** (the server's public key, signed by a CA) and a signature proving it holds the matching private key.
3. The client validates the certificate chain up to a root CA it trusts, checks the host name and the validity dates; both sides derive the same session key from ECDHE.
4. Data flows encrypted with AES-GCM or ChaCha20-Poly1305 under the session key. TLS 1.3 does all of this in one round trip.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: ClientHello, client ephemeral ECDHE share
    S->>C: ServerHello, server ECDHE share, certificate, signature
    Note over C: Validate CA chain, host name, dates, then derive session key
    C->>S: Finished
    C->>S: Application data encrypted with AES-GCM
```

TLS guarantees confidentiality and integrity **per connection hop**. It doesn't cover data after it reaches the load balancer (TLS usually terminates there, and the next hop may be plain HTTP), data that passes through the user's browser (they can edit it), or data sitting in logs. That's why a payment request still needs an HMAC even over HTTPS: not because HTTPS is "unsafe", but because it doesn't cover the hop through the client. Man-in-the-middle attacks, mTLS between backends and replay protection are in [part 3](/en/posts/tan-cong-web-va-owasp-top-10).

:::pitfall[Disabling certificate validation "to make it work" disables TLS]{level=mid}
When an internal API uses a self-signed certificate and you hit `PKIXPathBuildingFailedException`, the quick Stack Overflow fix is a `TrustManager` that accepts every certificate, or a `HostnameVerifier` that always returns `true`. The connection is still encrypted, but the client no longer knows who's on the other end, so anyone in the middle (public Wi-Fi, a compromised proxy) can impersonate the server. The proper fix: put the internal CA in an application-specific truststore (Spring Boot 3.1+ has SSL bundles: `spring.ssl.bundle.pem.<name>.truststore.certificate`) and keep host name verification on. Add a test or a static-analysis rule that keeps empty `X509TrustManager`s out of the codebase.
:::

:::til[Java 21 ships Ed25519, ChaCha20-Poly1305 and TLS 1.3]{level=mid}
JDK 11 added TLS 1.3 and ChaCha20-Poly1305, JDK 15 added Ed25519/Ed448 signatures (`Signature.getInstance("Ed25519")`), and JDK 17 added `HexFormat`, so most backend crypto needs can be met without extra libraries. What's missing is Argon2id, bcrypt and scrypt: take them from Spring Security Crypto (`Argon2PasswordEncoder` uses Bouncy Castle) rather than implementing them yourself. The general rule still holds: never implement algorithms, only choose and compose vetted building blocks.
:::

## 3. Secrets: keys, DB passwords, API keys

Everything above collapses if the secrets live in Git. A few principles:

- **Never commit secrets**, not even to a private repo. Turn on secret scanning (gitleaks, GitHub secret scanning) in pre-commit hooks and CI. If one slips in, treat it as leaked: **rotate** first, clean Git history second.
- **Load them from the environment or a secret manager**: environment variables per [12-factor](/en/posts/twelve-factor-app) are the minimum; better is Vault, AWS Secrets Manager or Kubernetes Secrets (with etcd encryption turned on), loaded at startup via Spring Cloud Vault or `spring.config.import`.
- **Rotate regularly**, and design for rotation without downtime: accept the old and the new key side by side for a while (for example, verify a webhook HMAC against both secrets), and make every ciphertext or token carry a `key_id`.
- **Least privilege**: one identity per service, each reading only its own secrets; the KMS logs every decryption.
- **Mask logs**: never log the `Authorization` header, cookies, secrets or personal data; mask in the logback layout rather than relying on every call site to remember.

## Exercises

### Exercise 1: Pick the tool

For each scenario choose encoding, hash, MAC, digital signature, encryption or a password-hashing function, and justify briefly: (a) storing user passwords; (b) sending an image file inside JSON; (c) checking that a webhook really came from a partner; (d) storing a national ID number and occasionally showing it back to its owner; (e) an identity provider issuing tokens that 30 services verify; (f) detecting duplicate image uploads; (g) putting an order code in a URL.

**Solution**: (a) Argon2id/bcrypt: one-way, slow, salted. (b) Base64, it's just a format. (c) HMAC with a secret specific to that partner, constant-time comparison, plus a timestamp against replays. (d) AES-GCM at the application layer with envelope encryption and AAD bound to the customer; if you need to search by ID number, add a blind index. (e) A digital signature (RS256/ES256/EdDSA): the 30 services only need the public key via JWKS, and none of them can forge a token. With HS256 all 30 services hold the secret and any of them could mint tokens. (f) SHA-256 of the content (no meaningful adversary; even if someone tries to craft collisions, SHA-256 holds). (g) URL encoding; if you don't want to reveal sequential order numbers, use a random code rather than "encrypting the ID".

## Interview questions

### Junior

:::interview[How do encoding, hashing and encryption differ?]{level=junior}
Encoding changes the format so another system can read it: no key, anyone can reverse it (Base64, URL encoding), no security value. Hashing maps input to a fixed-length value, one-way, used for integrity checks, hash indexes, dedup. Encryption provides secrecy: it needs a key and is reversible for whoever holds it. To prove origin you add a MAC or a digital signature.
:::

:::interview[Does Base64 protect data? Is a JWT payload secret?]{level=junior}
No. Base64 is an encoding with no key; anyone can decode it with one command. The payload of an ordinary JWT (a JWS) is only Base64url-encoded, so anyone holding the token can read it; the signature prevents tampering, not reading. Don't put sensitive data in the payload; if it must be hidden, encrypt it (JWE) or use an opaque reference token.
:::

### Mid

:::interview[How is an HMAC different from a plain hash, and why not use `sha256(secret + message)`?]{level=mid}
An HMAC is a keyed hash: only whoever holds the secret can produce the right value, so it proves both integrity and origin; with a plain hash, whoever modifies the data simply recomputes it. Concatenating `sha256(secret || message)` is vulnerable to length extension with SHA-2: one valid signature lets an attacker compute a signature for an extended message without the secret. HMAC's two-pass construction avoids that. Compare signatures in constant time.
:::

:::interview[When do you use an HMAC and when a digital signature?]{level=mid}
HMAC when two parties trust each other and share a secret: fast and simple, like signing payment gateway requests or webhooks; but the receiver can also produce signatures, so there's no non-repudiation, and each partner needs its own secret. A digital signature when one party issues and many verify: only the issuer holds the private key and the public key is published via JWKS, as with identity provider tokens or TLS certificates.
:::

:::interview[Is symmetric or asymmetric encryption more secure?]{level=mid}
Neither family is inherently "more secure"; strength depends on key size and correct use (AES-256 is on par with or stronger than RSA-3072). The differences are key distribution and speed: symmetric is fast but both sides must share a secret; asymmetric is slow but half the key can be public. In practice it's hybrid: TLS agrees on a session key with ECDHE and then encrypts the data with AES-GCM.
:::

### Senior

:::interview[Why does a payment request still need an HMAC when we already use HTTPS?]{level=senior}
HTTPS protects each connection hop, but the payment request goes from the backend, through the customer's browser (where the user can edit the URL), and only then to the gateway. TLS doesn't cover the hop through the client, and it also terminates at load balancers and proxies. An HMAC over the payload gives end-to-end integrity and origin regardless of the path. It doesn't stop replays: that needs a unique transaction reference, an expiry and a state machine on the receiving side.
:::

:::interview[What does TLS protect, and what doesn't it?]{level=senior}
TLS gives confidentiality and integrity on one connection hop, and authenticates the server through a CA-signed certificate (plus the client with mTLS). It doesn't protect data after the TLS termination point (load balancer, proxy, logs), data that passes through the user's browser, or data at rest. And it's worthless if the client disables certificate or host name validation: the connection is still encrypted, just with whoever sits in the middle. For end-to-end integrity, sign the payload (HMAC, digital signature).
:::

:::interview[How do you design rotation of a webhook signing secret or an encryption key without downtime?]{level=senior}
Every signature, token or ciphertext carries a `key_id` or key version. During the transition, the verifier accepts both the old and the new key, the signer switches to the new one, you wait until data signed with the old key has expired (or re-encrypt it), then remove the old key. Secrets live in a secret manager or KMS and can be loaded dynamically or reloaded; each service reads only its own; if a secret leaks, rotate first and investigate second. For large encrypted datasets, envelope encryption means rotating the KEK only re-encrypts the DEKs.
:::

## Useful phrases for interviews

- "Base64 is an encoding, not encryption; anyone can reverse it."
- "A plain hash only protects integrity when there's no attacker; once someone can tamper with the data, I need an HMAC or a signature."
- "We sign the payload with HMAC-SHA512 and compare signatures in constant time."
- "Symmetric versus asymmetric isn't about strength, it's about key distribution; in practice we use both, the way TLS does."
- "If there's one issuer and many verifiers, I'd go for signatures and publish the public keys through JWKS."
- "TLS protects the hop, not the payload end to end, so anything that passes through the browser still needs to be signed."
- "Disabling certificate validation keeps the encryption but throws away the authentication, which is the whole point."
- "Every signature and ciphertext carries a key id, so we can rotate keys without downtime."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
