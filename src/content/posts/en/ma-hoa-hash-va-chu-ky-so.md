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

Many security holes start with a sentence that uses the wrong word: "passwords are encrypted with MD5", "the JWT is encrypted, so it's safe", "we store phone numbers in Base64". After this post you'll pick the right tool, know how far TLS reaches, and know how to keep secrets. The two case studies that apply these tools (storing passwords, encrypting personal data) are in [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan); the code uses only JDK 21 and has been run.

:::summary
- Encoding (Base64) only changes the format and anyone can reverse it: it protects nothing.
- A plain hash proves integrity only when **there's no attacker**; MD5 and SHA-1 are broken.
- A MAC (HMAC) is a keyed hash: integrity + origin with a shared secret. A signature: one signer, many verifiers, non-repudiation.
- Symmetric vs asymmetric differ in **key distribution** and speed, not strength. TLS uses both.
- AES needs an AEAD mode: `AES/GCM/NoPadding`, never `Cipher.getInstance("AES")` (that's ECB).
- TLS protects each hop, not the hop through the browser; disabling certificate checks disables TLS.
- #1 trap: rolling your own `sha256(secret + message)` instead of HMAC (length extension) and comparing signatures with `String.equals`.

**Picture it:** encoding is a fruit's regional name, a hash is a fingerprint, a MAC is a stamp two parties share, a signature is a handwritten signature anyone can check, encryption is a safe.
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

| Question | Tool | Key? | Reversible? |
| --- | --- | --- | --- |
| Can another system read this format? | Encoding (Base64, URL encoding, JSON, serialization) | No | Yes, by anyone |
| Has the data changed? (no attacker involved) | Hash (SHA-256, BLAKE2) | No | No |
| Has the data been tampered with **and** did it come from whoever holds the secret? | MAC (HMAC-SHA256/512) | Symmetric key | No |
| Same, but the verifier must not be able to forge signatures | Digital signature (Ed25519, ECDSA, RSA-PSS) | Key pair | No |
| Can outsiders read the content? | Encryption (AES-GCM, ChaCha20-Poly1305; RSA/ECDH for key exchange) | Yes | Yes, for the key holder |

### 1.1. Encoding: a format change that protects nothing

**Key idea:** encoding turns data into a format another system can consume, with no key. Anyone who knows the algorithm (that is, everyone) can reverse it.

Like a fruit with three names in three regions: the name changes, the fruit doesn't. Examples: Base64 to put bytes into JSON or a header, URL encoding for special characters in a query string, serialization to turn an object into bytes and back.

:::pitfall[Base64 is not encryption: JWT payloads and Basic auth headers are readable by anyone]{level=junior}
Base64 is undone with one command (`base64 -d`). An `Authorization: Basic ...` header contains the raw `username:password`; an ordinary JWT payload can be read on jwt.io. So never put sensitive data in a JWT payload because "it's encoded", and only accept Basic auth over TLS. In code review, `Base64.getEncoder()` called on a password or a card number is a red flag.
:::

### 1.2. Hashing: a fixed-length fingerprint

**Key idea:** a hash maps any input to a fixed-length value, one way. An unkeyed hash only catches accidents; whoever can modify the data can recompute the hash.

SHA-256 always produces 32 bytes, whether the input is one character or 1 MB (verified). Plain hashes fit: a file checksum published over a trusted channel, de-duplicating by content, a hash index in a database, a cache key.

::::deep[The three properties of a cryptographic hash and why MD5 and SHA-1 fail]
- **One-way** (preimage resistance): given a digest, you can't find an input.
- **Second-preimage resistance**: given one input, you can't find a different input with the same digest.
- **Collision resistance**: you can't find any two inputs with the same digest.

Collisions always exist mathematically (infinite inputs, finite outputs); what matters is that **nobody can find one** in practice. MD5 and SHA-1 have lost that property: MD5 collisions take seconds, and in 2017 the SHAttered team published two different PDF files with the same SHA-1.
::::

:::pitfall[MD5 and SHA-1 are not "strong checksums"]{level=mid}
Some material files MD5 and SHA-1 under "strong checksum". They're only fit for checksums **without an adversary** (a corrupted copy, partition keys, ETags). Anywhere someone deliberately forges things (signatures, certificates, packages, passwords) use SHA-256 or SHA-3/BLAKE2; Git is slowly moving to SHA-256 for this reason. For passwords even SHA-256 is the wrong tool (see [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

### 1.3. Encryption: secrecy, reversible for whoever holds the key

**Key idea:** encryption turns plaintext into ciphertext with a key; only the holder of the decryption key reads it back. Symmetric is for the data, asymmetric is for exchanging keys and signing.

- **Symmetric** (AES, ChaCha20): one key encrypts and decrypts. Very fast (CPUs have AES-NI instructions, several GB/s).
- **Asymmetric** (RSA, elliptic-curve schemes): public and private keys differ. Hundreds to thousands of times slower, not used for bulk data.

:::tradeoff[Symmetric vs asymmetric: the difference is key distribution, not "which is more secure"]{level=mid}
The course slide says symmetric is "faster but less secure". The speed half is right, the security half isn't: AES-256 is not weaker than RSA-3072; strength depends on key size and correct use. The real difference is **key distribution**: symmetric needs both parties to hold the secret (exchanged over a safe channel, one key per pair), while asymmetric lets you publish the encryption or verification key.

That's why real systems are **hybrid**: TLS uses ECDHE (asymmetric) to agree on a session key, then encrypts the data with AES-GCM or ChaCha20-Poly1305. Same party encrypts and decrypts (a DB column): symmetric. Sender and receiver can't share a secret: asymmetric.
:::

"Use AES-256" is only half the answer; the other half is the **mode**. Use AES-GCM or ChaCha20-Poly1305: authenticated encryption (AEAD), which hides the content and detects tampering. ECB leaks patterns (identical blocks give identical ciphertext), and CBC without a MAC is open to padding oracles. `Cipher.getInstance("AES")` defaults to `AES/ECB/PKCS5Padding`, so always spell out `AES/GCM/NoPadding`.

### 1.4. MACs and digital signatures: integrity plus authenticity

**Key idea:** to prove "not modified and from the right sender", use a keyed hash (HMAC) when both sides share a secret, or a digital signature when one party signs and many verify.

The course's case study: a merchant sends a payment request (nothing secret in it) to a gateway and needs **integrity** and **authenticity**. The request passes through the customer's browser (the URL is editable), so HTTPS isn't enough. Encryption is overkill and a plain hash falls short (whoever edits `amount` recomputes the hash).

The answer is **HMAC**: merchant and gateway share a secret, and the request carries `HMAC-SHA512(payload, secret)`. Without the secret, nobody can produce a valid signature for a modified payload. Signing a VNPay-style URL is covered in the [payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay).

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
SHA-256 and SHA-512 use the Merkle–Damgård construction: knowing `sha256(secret || message)` and the secret's length is enough to compute `sha256(secret || message || padding || extra)` without the secret. That's a length-extension attack: the attacker appends `&amount=1` and computes a valid "signature" themselves. HMAC (two keyed hash passes) was designed to prevent exactly this, so use `Mac.getInstance("HmacSHA256")` and don't invent your own.

Compare signatures with `MessageDigest.isEqual`, not `String.equals`: the latter stops at the first differing byte and leaks information through response time.
:::

A **digital signature** uses a key pair: the signer holds the private key, anyone with the public key can verify, but only the signer can produce a signature. The flow: hash the data, sign it with the private key, send the signature along; the receiver recomputes the hash and verifies with the public key.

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
| Keys | Both sides share one secret | Only the signer holds the private key; the public key can go to any number of verifiers |
| Non-repudiation | No: the receiver can also produce a signature "from" the sender | Yes |
| Speed, size | Fast, short signatures, simple code | Slower, longer (RSA-2048: 256 bytes, Ed25519: 64 bytes) |
| Operational cost | One secret per partner, distributed and rotated safely | Managing the public key's lifecycle |
| Fits | One-to-one integrations: merchant and payment gateway, webhooks | An identity provider's JWKS, signed e-invoices |

One issuer, many verifiers: signatures. Two parties who trust each other and want speed: HMAC.
:::

::::deep[Signing is not "encrypting the hash", and the corrected comparison table]
:::pitfall[Signing is not "encrypting the hash with the private key"]{level=mid}
Many diagrams (the course slide included) describe a signature as "encrypt the hash with the private key, decrypt with the public key". That only holds for textbook RSA: ECDSA and Ed25519 involve no "encryption" at all, and real RSA uses different padding for signing (PSS) and encryption (OAEP). Use the verbs "sign" and "verify", and the `Signature` API rather than `Cipher` with a private key.

Likewise, "SHA-256 is used for digital signatures" means SHA-256 is the hash **inside** a scheme such as RSA-PSS-SHA256 or ECDSA-P256-SHA256; on its own it signs nothing.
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
::::

## 2. TLS on one page

**Key idea:** TLS uses signatures and certificates to know who's on the other end, ECDHE to agree on a session key, then AES-GCM to encrypt. It only protects **each connection hop**.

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

TLS doesn't cover: data after the load balancer (TLS usually terminates there, and the next hop may be plain HTTP), data passing through the user's browser (they can edit it), data sitting in logs. That's why a payment request still needs an HMAC over HTTPS: not because HTTPS is "unsafe", but because it doesn't cover the hop through the client. Man-in-the-middle attacks, mTLS between backends and replay protection are in [part 3](/en/posts/tan-cong-web-va-owasp-top-10).

:::pitfall[Disabling certificate validation "to make it work" disables TLS]{level=mid}
When an internal API with a self-signed certificate throws `PKIXPathBuildingFailedException`, the quick Stack Overflow fix is a `TrustManager` that accepts every certificate or a `HostnameVerifier` that always returns `true`. The connection is still encrypted, but the client no longer knows who's on the other end, so anyone in the middle (public Wi-Fi, a compromised proxy) can impersonate the server.

The proper fix: put the internal CA in an application-specific truststore (Spring Boot 3.1+ has SSL bundles: `spring.ssl.bundle.pem.<name>.truststore.certificate`) and keep host name verification on. Add a test or static-analysis rule that keeps empty `X509TrustManager`s out.
:::

::::deep[The four steps of a TLS 1.3 handshake and Java 21's crypto support]
1. The client sends a `ClientHello` with the algorithms it supports and an ephemeral ECDHE key share.
2. The server returns its own ECDHE share, its **certificate** (the server's public key, signed by a CA) and a signature proving it holds the matching private key.
3. The client validates the certificate chain up to a root CA it trusts, checks the host name and the validity dates; both sides derive the same session key from ECDHE.
4. Data flows encrypted with AES-GCM or ChaCha20-Poly1305 under the session key. TLS 1.3 does all of this in one round trip.

:::til[Java 21 ships Ed25519, ChaCha20-Poly1305 and TLS 1.3]{level=mid}
JDK 11 added TLS 1.3 and ChaCha20-Poly1305, JDK 15 added Ed25519/Ed448 signatures (`Signature.getInstance("Ed25519")`), JDK 17 added `HexFormat`: most backend crypto needs require no extra library. What's missing is Argon2id, bcrypt and scrypt: take them from Spring Security Crypto (`Argon2PasswordEncoder` uses Bouncy Castle) rather than implementing them. The general rule: never implement algorithms, only choose and compose vetted building blocks.
:::
::::

## 3. Secrets: keys, DB passwords, API keys

**Key idea:** if secrets leak into Git, everything above is pointless. Load secrets from outside the code, rotate them without downtime, and let each service see only its own.

- **Never commit secrets**, not even to a private repo. Turn on secret scanning (gitleaks, GitHub secret scanning) in pre-commit hooks and CI. If one slips in, treat it as leaked: **rotate** first, clean Git history second.
- **Load from the environment or a secret manager**: environment variables per [12-factor](/en/posts/twelve-factor-app) are the minimum; better is Vault, AWS Secrets Manager or Kubernetes Secrets (with etcd encryption on), loaded via Spring Cloud Vault or `spring.config.import`.
- **Rotate without downtime**: accept the old and new key side by side for a while (for example, verify a webhook HMAC against both secrets); every ciphertext or token carries a `key_id`.
- **Least privilege**: one identity per service, each reading only its own secrets; the KMS logs every decryption.
- **Mask logs**: never log the `Authorization` header, cookies, secrets or personal data; mask in the logback layout rather than at every call site.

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

- Explain why Base64 and a plain hash don't protect data against an attacker.
- Know when to pick an HMAC and when a digital signature, and why HMAC gives no non-repudiation.
- Explain why `sha256(secret + message)` is wrong and why signature comparison must be constant-time.
- Know which hops TLS covers and why a payment request still needs signing over HTTPS.
- Describe how to rotate a secret without downtime using a `key_id`.

## Interview questions

### Junior

:::interview[How do encoding, hashing and encryption differ?]{level=junior}
**Encoding changes the format, hashing makes a one-way fingerprint, encryption keeps things secret with a key.**

Encoding has no key and anyone can reverse it (Base64, URL encoding), so it has no security value. Hashing produces a fixed-length value, used for integrity checks, hash indexes, dedup. Encryption needs a key and is reversible for whoever holds it. To prove origin you add a MAC or a digital signature.
:::

:::interview[Does Base64 protect data? Is a JWT payload secret?]{level=junior}
**No, anyone can read both.**

Base64 is an encoding with no key, decoded with one command. An ordinary JWT payload (a JWS) is only Base64url-encoded; the signature prevents tampering, not reading. Don't put sensitive data in the payload; if it must be hidden, encrypt it (JWE) or use an opaque reference token.
:::

### Mid

:::interview[How is an HMAC different from a plain hash, and why not use `sha256(secret + message)`?]{level=mid}
**An HMAC is a keyed hash, so it also proves origin; concatenating the secret and the message yourself is open to length extension.**

With a plain hash, whoever modifies the data simply recomputes it. With `sha256(secret || message)` on SHA-2, one valid signature lets an attacker compute a signature for an extended message without the secret. HMAC's two-pass construction avoids that. Compare signatures in constant time.
:::

:::interview[When do you use an HMAC and when a digital signature?]{level=mid}
**HMAC when two parties trust each other and share a secret; a signature when one party issues and many verify.**

HMAC is fast and simple, a good fit for signing payment gateway requests or webhooks; but the receiver can also produce signatures, so there's no non-repudiation, and each partner needs its own secret. With a signature only the issuer holds the private key and the public key is published via JWKS, as with identity provider tokens or TLS certificates.
:::

:::interview[Is symmetric or asymmetric encryption more secure?]{level=mid}
**Neither family is inherently "more secure"; strength depends on key size and correct use (AES-256 is on par with or stronger than RSA-3072).**

The differences are key distribution and speed: symmetric is fast but both sides must share a secret; asymmetric is slow but half the key can be public. In practice it's hybrid: TLS agrees on a session key with ECDHE and then encrypts the data with AES-GCM.
:::

### Senior

:::interview[Why does a payment request still need an HMAC when we already use HTTPS?]{level=senior}
**Because HTTPS protects each hop, while the request passes through the customer's browser, where the user can edit the URL.**

The request goes from the backend, through the browser, and only then to the gateway; TLS also terminates at load balancers and proxies. An HMAC over the payload gives end-to-end integrity and origin regardless of the path. It doesn't stop replays: that needs a unique transaction reference, an expiry and a state machine on the receiving side.
:::

:::interview[What does TLS protect, and what doesn't it?]{level=senior}
**TLS gives confidentiality and integrity on one hop and authenticates the server through a certificate; it doesn't cover data after the termination point, in the browser, or at rest.**

It also authenticates the client with mTLS. The termination point is the load balancer or proxy, and then come the logs. It's worthless if the client disables certificate or host name validation: the connection is still encrypted, just with whoever sits in the middle. For end-to-end integrity, sign the payload (HMAC, digital signature).
:::

:::interview[How do you design rotation of a webhook signing secret or an encryption key without downtime?]{level=senior}
**Put a `key_id` on every signature, token and ciphertext, and run a transition period that accepts both the old and the new key.**

- The verifier accepts both keys, the signer switches to the new one, you wait until data signed with the old key expires (or re-encrypt it), then remove the old key.
- Secrets live in a secret manager or KMS and can be loaded dynamically or reloaded; each service reads only its own.
- If a secret leaks, rotate first and investigate second.
- For large encrypted datasets, envelope encryption means rotating the KEK only re-encrypts the DEKs.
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
