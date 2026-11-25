---
title: "Encoding, hashing, encryption and signatures: picking the right crypto tool as a backend engineer"
description: "Which question encoding, hashing, encryption, MACs and digital signatures each answer, HMAC or signatures for APIs, symmetric vs asymmetric, what TLS protects, and managing secrets for a backend."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [hashing, encryption, hmac, digital-signature, tls]
---

> **Backend security** series: **1. Encoding, hashing, encryption and signatures** · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

Many security holes start with a sentence that uses the wrong word: "passwords are encrypted with MD5", "the JWT is encrypted, so it's safe", "we store phone numbers in Base64". This post helps you pick the right tool, know how far TLS reaches, and keep secrets safe. The code uses only JDK 21 and has been run.

:::summary
- Encoding (Base64) only changes the format, and anyone can reverse it.
- A plain hash proves integrity only when **there's no attacker**; MD5 and SHA-1 are broken.
- HMAC: integrity + origin with a shared secret. A signature: one signer, many verifiers, non-repudiation.
- Symmetric vs asymmetric differ in **key distribution**, not strength; TLS uses both.
- AES needs AEAD: `AES/GCM/NoPadding`, never `Cipher.getInstance("AES")` (that's ECB).
- TLS protects each hop; disabling certificate checks disables TLS.
- #1 trap: rolling your own `sha256(secret + message)` instead of HMAC and comparing signatures with `String.equals`.

**Picture it:** encoding is a fruit's regional name, a hash is a fingerprint, a MAC is a shared stamp, a signature is a handwritten signature anyone can check, encryption is a safe.
:::

::::sheet
### Four questions, four tools
Ask "what do I need to guarantee?": each answer maps to one tool. **Encoding** such as Base64 only changes the format; anyone can reverse it.

| Need | Tool |
| --- | --- |
| Other systems can read it | Encoding (Base64) |
| Not modified, no attacker | Hash (SHA-256) |
| Not modified + right sender | MAC or digital signature |
| Outsiders can't read it | Encryption (AES-GCM) |

### Hash and HMAC
A **hash** is a fixed-length, one-way fingerprint; whoever can change the data can recompute it. An **HMAC** is a keyed hash: without the secret you can't produce a valid tag.

```java
Mac mac = Mac.getInstance("HmacSHA512");
mac.init(new SecretKeySpec(key, "HmacSHA512"));
byte[] sig = mac.doFinal(data);
// constant-time comparison
MessageDigest.isEqual(expected, given);
```

### HMAC or a digital signature
A **digital signature** uses a key pair: only the signer holds the private key, anyone with the public key can verify, so it gives non-repudiation.

| | HMAC | Signature |
| --- | --- | --- |
| Keys | shared secret | key pair |
| Non-repudiation | no | yes |
| Fits | merchants, webhooks | JWKS, e-invoices |

### Symmetric vs asymmetric encryption
They differ in **key distribution** and speed, not security. AES-256 is no weaker than RSA-3072.

- Symmetric (AES): one key, very fast, for data
- Asymmetric (RSA, ECC): key pair, for key exchange and signing
- Always an AEAD mode: `AES/GCM/NoPadding`
- `Cipher.getInstance("AES")` gives ECB and leaks patterns

### TLS and secrets
TLS uses certificates to know who's on the other end, **ECDHE** to agree a session key, then AES-GCM to encrypt. It only protects **each hop**.

```mermaid
flowchart TD
  A["ClientHello + ephemeral ECDHE key"] --> B["Server: certificate + signature"]
  B --> C["Client checks CA, hostname, expiry"]
  C --> D["Both derive the session key"]
  D --> E["Data encrypted with AES-GCM"]
```

### Remember
- MD5 and SHA-1 are broken; use only with no attacker.
- A JWT payload is just Base64url; anyone can read it.
- Secret leaked into Git: rotate first, clean history later.
- Tag every ciphertext and token with a `key_id` for rotation.
### Interview points
- Encoding vs hashing vs encryption? → Format change, one-way fingerprint, secrecy with a key.
- Why not `sha256(secret + message)`? → Length extension; use HMAC.
- Why sign payment requests over HTTPS? → They pass through the browser; customers can edit them.
### Common mistakes
- Comparing signatures with `String.equals`, leaking information through timing.
- Disabling certificate checks "to make it work": that disables TLS.
- Calling a signature "encrypting the hash with the private key".
::::

## 1. Four questions, four tools

**Key idea:** ask "what am I trying to guarantee?"; each answer maps to one tool.

| Want to know | Tool | Key | Reversible |
| --- | --- | --- | --- |
| Can another system read it | Encoding (Base64, URL encoding, JSON, serialization) | No | By anyone |
| Has it changed (no adversary) | Hash (SHA-256, BLAKE2) | No | No |
| Tampered with? **And** from the secret holder? | MAC (HMAC-SHA256/512) | Symmetric key | No |
| Same, but the verifier can't forge signatures | Digital signature (Ed25519, ECDSA, RSA-PSS) | Key pair | No |
| Can outsiders read it | Encryption (AES-GCM, ChaCha20-Poly1305; RSA/ECDH for key exchange) | Yes | For the key holder |

### 1.1. Encoding: a format change that protects nothing

**Key idea:** encoding has no key; anyone who knows the algorithm (that is, everyone) can reverse it.

:::pitfall[Base64 is not encryption: JWT payloads and Basic auth headers are readable by anyone]{level=junior}
`base64 -d` undoes it in one command. `Authorization: Basic ...` holds the raw `username:password`; a JWT payload can be read on jwt.io. Never put sensitive data in a JWT payload, and only accept Basic auth over TLS.
:::

### 1.2. Hashing: a fixed-length fingerprint

**Key idea:** a hash is one-way and fixed-length (SHA-256 is always 32 bytes); whoever can modify the data can recompute the hash.

Plain hashes fit: a checksum published over a trusted channel, de-duplicating by content, a hash index, a cache key.

:::pitfall[MD5 and SHA-1 are not "strong checksums"]{level=mid}
Only fit for checksums **without an adversary** (a corrupted copy, partition keys, ETags). Wherever someone forges things, use SHA-256 or SHA-3/BLAKE2. For passwords even SHA-256 is the wrong tool ([part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

::::deep[Encoding, the three properties of a cryptographic hash and why MD5 and SHA-1 fail]
- Encoding is like a fruit with three names in three regions: the name changes, the fruit doesn't. Examples: Base64 to put bytes into JSON or a header, URL encoding for special characters in a query string, serialization to turn an object into bytes and back.
- In code review, `Base64.getEncoder()` called on a password or a card number is a red flag. The JWT mistake is believing "it's encoded" means safe; an **ordinary** JWT payload is readable.
- SHA-256 produces 32 bytes whether the input is one character or 1 MB (verified). An unkeyed hash only catches accidents.
- **One-way** (preimage resistance): given a digest, you can't find an input.
- **Second-preimage resistance**: given one input, you can't find a different input with the same digest.
- **Collision resistance**: you can't find any two inputs with the same digest.

Collisions always exist mathematically (infinite inputs, finite outputs); what matters is that **nobody can find one** in practice. MD5 and SHA-1 have lost that property: MD5 collisions take seconds, and in 2017 the SHAttered team published two different PDF files with the same SHA-1.

Some material files MD5 and SHA-1 under "strong checksum". Forged things include signatures, certificates, packages and passwords; Git is slowly moving to SHA-256 for this reason.
::::

### 1.3. Encryption: secrecy, reversible for whoever holds the key

**Key idea:** symmetric is for the data, asymmetric is for exchanging keys and signing.

| | Symmetric (AES, ChaCha20) | Asymmetric (RSA, elliptic-curve schemes) |
| --- | --- | --- |
| Keys | One key encrypts and decrypts | Public and private keys |
| Speed | Several GB/s (AES-NI) | Hundreds to thousands of times slower |

:::tradeoff[Symmetric vs asymmetric: the difference is key distribution, not "which is more secure"]{level=mid}
AES-256 is not weaker than RSA-3072. The real difference is **key distribution**: symmetric needs both parties to hold the secret; asymmetric lets you publish the encryption or verification key. So TLS is **hybrid**: ECDHE agrees on a session key, AES-GCM encrypts the data.
:::

Beyond the algorithm there's the **mode**: use AEAD (AES-GCM, ChaCha20-Poly1305), which hides the content and detects tampering. `Cipher.getInstance("AES")` defaults to `AES/ECB/PKCS5Padding`, so always spell out `AES/GCM/NoPadding`.

::::deep[Symmetric, asymmetric and cipher modes]
- Encryption turns plaintext into ciphertext with a key; only the holder of the decryption key reads it back. Asymmetric isn't used for bulk data.
- You often hear symmetric is "faster but less secure": the speed half is right, the security half isn't; strength depends on key size and correct use. Symmetric: the secret goes over a safe channel, one key per pair.
- TLS may encrypt with AES-GCM or ChaCha20-Poly1305. Same party encrypts and decrypts (a DB column): symmetric. Sender and receiver can't share a secret: asymmetric.
- "Use AES-256" is only half the answer. ECB leaks patterns (identical blocks give identical ciphertext), and CBC without a MAC is open to padding oracles.
::::

### 1.4. MACs and digital signatures: integrity plus authenticity

**Key idea:** both sides share a secret: HMAC; one signer, many verifiers: a digital signature.

Case study: a merchant's payment request passes through the customer's browser (the URL is editable), so HTTPS isn't enough; a plain hash falls short too, since whoever edits `amount` recomputes it. The answer: the request carries `HMAC-SHA512(payload, secret)` ([payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay)).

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
Knowing `sha256(secret || message)` and the secret's length is enough to compute `sha256(secret || message || padding || extra)` without the secret (length extension): the attacker appends `&amount=1`. Use `Mac.getInstance("HmacSHA256")`.

Compare signatures with `MessageDigest.isEqual`, not `String.equals` (it leaks through response time).
:::

**Digital signature**: the signer holds the private key, anyone with the public key can verify.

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
| | HMAC | Digital signature |
| --- | --- | --- |
| Keys | Shared secret | Key pair, public key shared freely |
| Non-repudiation | No | Yes |
| Fits | Merchant and payment gateway, webhooks | An identity provider's JWKS, signed e-invoices |

One issuer, many verifiers: signatures. Two parties who trust each other and want speed: HMAC.
:::

::::deep[HMAC, length extension, signing is not "encrypting the hash", and the corrected comparison table]
- A payment request holds nothing secret but needs **integrity** and **authenticity**; encryption is overkill. Without the secret, nobody can produce a valid signature for a modified payload. Signing a VNPay-style URL is covered in the [payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay).
- SHA-256 and SHA-512 use the Merkle–Damgård construction, hence length extension; HMAC (two keyed hash passes) was designed to prevent exactly this, so don't invent your own. `String.equals` stops at the first differing byte.
- Full HMAC vs signature comparison:

| | HMAC | Digital signature |
| --- | --- | --- |
| Keys | Both sides share one secret | Only the signer holds the private key; the public key can go to any number of verifiers |
| Non-repudiation | No: the receiver can also produce a signature "from" the sender | Yes |
| Speed, size | Fast, short signatures, simple code | Slower, longer (RSA-2048: 256 bytes, Ed25519: 64 bytes) |
| Operational cost | One secret per partner, distributed and rotated safely | Managing the public key's lifecycle |
| Fits | One-to-one integrations: merchant and payment gateway, webhooks | An identity provider's JWKS, signed e-invoices |

- The signature flow: hash the data, sign it with the private key, send the signature along; the receiver recomputes the hash and verifies with the public key. Only the signer can produce a signature.

:::pitfall[Signing is not "encrypting the hash with the private key"]{level=mid}
Many diagrams describe a signature as "encrypt the hash with the private key, decrypt with the public key". That only holds for textbook RSA: ECDSA and Ed25519 involve no "encryption" at all, and real RSA uses different padding for signing (PSS) and encryption (OAEP). Use the verbs "sign" and "verify", and the `Signature` API rather than `Cipher` with a private key.

Likewise, "SHA-256 is used for digital signatures" means SHA-256 is the hash **inside** a scheme such as RSA-PSS-SHA256 or ECDSA-P256-SHA256; on its own it signs nothing.
:::

### 1.5. The comparison table, corrected

The usual encryption-versus-hashing table has a few wrong cells. This version keeps the main idea and fixes them:

| | Encryption | Hash | MAC | Digital signature |
| --- | --- | --- | --- | --- |
| Purpose | Confidentiality | Integrity (no adversary) | Integrity + origin | Integrity + origin + non-repudiation |
| Reversible | Yes, with the key | No | No | No |
| Key | Symmetric or key pair | None | Shared secret | Key pair |
| Output length | Plaintext + nonce + tag | Fixed | Fixed | Fixed per algorithm |
| Cost | Symmetric very cheap, asymmetric expensive | Cheap | Cheap | More expensive than HMAC |
| Examples | National ID column, backup files, TLS | Hash index, dedup, checksum | Signing gateway requests, webhooks, JWT HS256 | JWT RS256/ES256, TLS certificates, package signing |

"Passwords" are deliberately missing from the table: storing passwords needs its own family of functions, see [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).
::::

## 2. TLS on one page

**Key idea:** certificates tell you who's on the other end, ECDHE agrees on a session key, AES-GCM encrypts; it only protects **each hop**.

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

TLS doesn't cover: the hop after the load balancer, data passing through the user's browser, data in logs. So a payment request still needs an HMAC over HTTPS ([part 3](/en/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Disabling certificate validation "to make it work" disables TLS]{level=mid}
When a self-signed certificate throws `PKIXPathBuildingFailedException`, the quick fix is a `TrustManager` that accepts everything or a `HostnameVerifier` that always returns `true`: still encrypted, but anyone in the middle can impersonate the server.

The proper fix: the internal CA in an app-specific truststore (Spring Boot 3.1+: `spring.ssl.bundle.pem.<name>.truststore.certificate`), host name verification kept on, a rule that blocks empty `X509TrustManager`s.
:::

::::deep[What TLS doesn't cover, the four steps of a TLS 1.3 handshake and Java 21's crypto support]
- TLS usually terminates at the load balancer, and the next hop may be plain HTTP; users can edit data passing through their browser. Not because HTTPS is "unsafe", but because it doesn't cover the hop through the client. Man-in-the-middle attacks, mTLS between backends and replay protection are in [part 3](/en/posts/tan-cong-web-va-owasp-top-10).
- The quick "Stack Overflow" fix leaves the client not knowing who's on the other end: public Wi-Fi or a compromised proxy can impersonate the server. The rule can be a test or a static-analysis rule; Spring Boot 3.1+ calls these SSL bundles.

1. The client sends a `ClientHello` with the algorithms it supports and an ephemeral ECDHE key share.
2. The server returns its own ECDHE share, its **certificate** (the server's public key, signed by a CA) and a signature proving it holds the matching private key.
3. The client validates the certificate chain up to a root CA it trusts, checks the host name and the validity dates; both sides derive the same session key from ECDHE.
4. Data flows encrypted with AES-GCM or ChaCha20-Poly1305 under the session key. TLS 1.3 does all of this in one round trip.

:::til[Java 21 ships Ed25519, ChaCha20-Poly1305 and TLS 1.3]{level=mid}
JDK 11 added TLS 1.3 and ChaCha20-Poly1305, JDK 15 added Ed25519/Ed448 signatures (`Signature.getInstance("Ed25519")`), JDK 17 added `HexFormat`: most backend crypto needs require no extra library. What's missing is Argon2id, bcrypt and scrypt: take them from Spring Security Crypto (`Argon2PasswordEncoder` uses Bouncy Castle) rather than implementing them. The general rule: never implement algorithms, only choose and compose vetted building blocks.
:::
::::

## 3. Secrets: keys, DB passwords, API keys

**Key idea:** load secrets from outside the code, rotate them without downtime, and let each service see only its own.

| Practice | How |
| --- | --- |
| **Never commit secrets** | Scan with gitleaks, GitHub secret scanning in pre-commit and CI; if one slips in, **rotate** first, clean history second |
| **Load from outside** | Environment variables ([12-factor](/en/posts/twelve-factor-app)) at minimum; better: Vault, AWS Secrets Manager, Kubernetes Secrets |
| **Rotate without downtime** | Accept old and new keys side by side for a while; every ciphertext or token carries a `key_id` |
| **Least privilege** | One identity per service, reading only its own secrets |
| **Mask logs** | Never log the `Authorization` header, cookies, secrets or personal data |

::::deep[Secret management details]
- Not even to a private repo; a committed secret counts as leaked.
- Turn on etcd encryption for Kubernetes Secrets; load them into Spring via Spring Cloud Vault or `spring.config.import`.
- Rotation example: verify a webhook HMAC against both secrets.
- The KMS logs every decryption.
- Mask in the logback layout rather than at every call site.
- If secrets leak into Git, everything above is pointless.
::::

## Exercises

### Exercise 1: Pick the tool

For each scenario choose encoding, hash, MAC, digital signature, encryption or a password-hashing function, and justify briefly: (a) storing user passwords; (b) sending an image file inside JSON; (c) checking that a webhook really came from a partner; (d) storing a national ID number and occasionally showing it back to its owner; (e) an identity provider issuing tokens that 30 services verify; (f) detecting duplicate image uploads; (g) putting an order code in a URL.

::::deep[Solution to Exercise 1]
- (a) Argon2id/bcrypt: one-way, slow, salted.
- (b) Base64, it's just a format.
- (c) HMAC with a secret specific to that partner, constant-time comparison, plus a timestamp against replays.
- (d) AES-GCM at the application layer with envelope encryption and AAD bound to the customer; if you need to search by ID number, add a blind index.
- (e) A digital signature (RS256/ES256/EdDSA): the 30 services only need the public key via JWKS, and none of them can forge a token. With HS256 all 30 services hold the secret and any of them could mint tokens.
- (f) SHA-256 of the content (no meaningful adversary; even if someone tries to craft collisions, SHA-256 holds).
- (g) URL encoding; if you don't want to reveal sequential order numbers, use a random code rather than "encrypting the ID".
::::

## Remember

- [ ] Explain why Base64 and a plain hash don't protect data against an attacker.
- [ ] Know when to pick an HMAC and when a digital signature, and why HMAC gives no non-repudiation.
- [ ] Always spell out `AES/GCM/NoPadding`, never fall back to ECB.
- [ ] Explain why `sha256(secret + message)` is wrong and why signature comparison must be constant-time.
- [ ] Know which hops TLS covers and why a payment request still needs signing over HTTPS.
- [ ] Describe how to rotate a secret without downtime using a `key_id`.

## Useful phrases for interviews

- "Base64 is an encoding, not encryption; anyone can reverse it."
- "A plain hash only protects integrity when there's no attacker; once someone can tamper with the data, I need an HMAC or a signature."
- "We sign the payload with HMAC-SHA512 and compare signatures in constant time."
- "Symmetric versus asymmetric isn't about strength, it's about key distribution; in practice we use both, the way TLS does."
- "If there's one issuer and many verifiers, I'd go for signatures and publish the public keys through JWKS."
- "TLS protects the hop, not the payload end to end, so anything that passes through the browser still needs to be signed."
- "Disabling certificate validation keeps the encryption but throws away the authentication, which is the whole point."
- "Every signature and ciphertext carries a key id, so we can rotate keys without downtime."
