---
title: "Encoding, hashing, encryption and signatures: picking the right crypto tool as a backend engineer"
description: "A 2 million dong order was changed to 1 dong even though the request was signed. We fix it step by step, from Base64 through SHA-256 and HMAC to digital signatures and AES, to see what each one protects and when you need it."
date: 2026-11-18
area: security
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [hashing, encryption, hmac, digital-signature, tls]
---

> **Backend security** series: **1. Encoding, hashing, encryption and signatures** · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
Base64 only changes how data is written, and anyone can reverse it. SHA-256 tells you whether data changed; to know who sent it, use an HMAC when two sides share a secret and a digital signature when many parties verify. To hide the content, encrypt with AES-GCM, and remember that HTTPS only keeps things private one hop at a time.
:::

::::sheet
### Choosing encoding, hash, HMAC, signature or encryption
You choose the tool by what you need to guarantee. Encoding such as Base64 only changes the format, so anyone can decode it.

| Need | Tool |
| --- | --- |
| Other systems can read it | Encoding (Base64) |
| Not modified, no attacker | Hash (SHA-256) |
| Not modified and from the right sender | HMAC or digital signature |
| Outsiders can't read it | Encryption (AES-GCM) |

### SHA-256 hashes and HMAC
A hash is a fixed-length, one-way value, and whoever changes the data can recompute it. An **HMAC** also needs a key, so nobody can sign correctly without the secret.

```java
Mac mac = Mac.getInstance("HmacSHA512");
mac.init(new SecretKeySpec(key, "HmacSHA512"));
byte[] sig = mac.doFinal(data);
// constant-time comparison
MessageDigest.isEqual(expected, given);
```

### HMAC compared with digital signatures
A **digital signature** uses a key pair. Only the signer holds the private key, so the signer can't deny signing, and anyone with the public key can verify.

| | HMAC | Signature |
| --- | --- | --- |
| Keys | shared secret | key pair |
| Non-repudiation | no | yes |
| Fits | merchants, webhooks | JWKS, e-invoices |

### Symmetric AES and asymmetric RSA, ECC
They differ in key distribution and speed. AES-256 is no weaker than RSA-3072.

- AES is fast and encrypts data with one key
- RSA and ECC use a key pair, for key exchange and signing
- Always write `AES/GCM/NoPadding` in full
- `Cipher.getInstance("AES")` uses ECB, which reveals equal values

### TLS authenticates the server and encrypts the connection
TLS uses a certificate to authenticate the server, **ECDHE** to agree on a session key, and AES-GCM to encrypt. It only protects data one hop at a time.

```mermaid
flowchart TD
  A["ClientHello + ephemeral ECDHE key"] --> B["Server: certificate + signature"]
  B --> C["Client checks CA, hostname, expiry"]
  C --> D["Both derive the session key"]
  D --> E["Data encrypted with AES-GCM"]
```

### Remember
- MD5 and SHA-1 are broken, so use them only as checksums.
- A JWT payload is just Base64url, so anyone can read it.
- If a secret leaks into Git, rotate it before cleaning the history.
- Every ciphertext and token carries a `key_id` so keys can be rotated.
### Interview points
- Encoding vs hashing vs encryption? → Encoding changes the format, hashing is one-way, encryption hides content with a key.
- Why not `sha256(secret + message)`? → It is open to length extension, so use HMAC.
- Why sign payment requests over HTTPS? → They pass through the browser, so customers can edit them.
### Common mistakes
- Comparing signatures with `String.equals` leaks information through timing.
- Disabling certificate checks means you no longer know who you are talking to.
- Calling a signature "encrypting the hash with the private key" is wrong.
::::

A customer clicks pay, and the shop sends their browser to the payment gateway with `order=981&amount=2000000`. The string passes through the customer's machine, so the customer can edit it. The shop knows that and signs it by adding `sha256(secret + payload)`. Still, someone manages to pay 1 dong for a 2 million dong order.

To see where that signature fails, let's build it again from the start and fix one problem at a time.

## Base64 is not secure because anyone can decode it

Someone suggests turning the whole string into Base64 so it is harder to look at. The customer pastes it into a decoder, reads it, edits it and encodes it again. Base64 exists to carry binary data through places that only accept text, like an image inside JSON, and there is no key in it. The `Authorization: Basic` header and the body of a JWT are only Base64 as well, so anyone who gets them can read them.

## SHA-256 doesn't stop someone who edits data on purpose

The next step is adding `sha256(payload)`. A hash is a fixed-length value computed from the data. Change one letter and the hash is completely different, and you can't get the data back from it. But after editing `amount`, the customer can compute the hash again, because that takes no secret.

A hash alone only catches accidents, such as a damaged download, or helps you find two identical files. With MD5 and SHA-1, people can even produce two different contents with the same hash, so use those for checksums only.

## Use HMAC to prevent length extension attacks

The shop from the beginning got this far. `sha256(secret + payload)` sounds reasonable: without the secret you can't compute it.

The weakness is in how SHA-256 works. It processes data block by block, and the final result is also the state it would use to process the next block. Knowing the hash and the length of the secret (a few dozen guesses), you can go on and compute the hash of the old string plus some padding plus `&amount=1`. I tried it with a short Python script and a 16-byte secret, and the forged signature matched exactly without ever using the secret. The gateway takes the last `amount` in the string and charges 1 dong. This attack is called length extension.

HMAC was designed to stop exactly that, by hashing twice together with the key. It is built into Java, so you don't have to combine anything yourself:

```java
static boolean verifyHmac(byte[] key, String data, String sigHex) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA512");                // never hand-roll sha256(secret + message)
    mac.init(new SecretKeySpec(key, "HmacSHA512"));
    byte[] expected = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    byte[] given;
    try { given = HexFormat.of().parseHex(sigHex); } catch (IllegalArgumentException e) { return false; }
    return MessageDigest.isEqual(expected, given);          // constant time, not String.equals
}
// original payload -> true; payload with a changed amount -> false

KeyPair kp = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();   // JDK 15+
Signature signer = Signature.getInstance("Ed25519");
signer.initSign(kp.getPrivate());
signer.update(payload.getBytes(StandardCharsets.UTF_8));
byte[] sig = signer.sign();                                  // 64 bytes; anyone with the public key can verify
```

The top half is the HMAC. Notice that the comparison uses `MessageDigest.isEqual`. `String.equals` stops at the first wrong character, so by measuring response times someone can find the signature one character at a time.

An HMAC doesn't stop someone from sending an old request again unchanged. For that you also sign a timestamp and a one-time code, see [the post on web attacks](https://steelreed.com/en/posts/tan-cong-web-va-owasp-top-10/).

## Use digital signatures when many services verify one token

An HMAC uses a shared secret, so whoever can check it can also sign. Between a shop and a gateway, or for one partner's webhook, that is fine. An access token checked by 30 internal services is different: if one service leaks the secret, someone can issue fake tokens for the whole system.

A digital signature splits this into two keys. The issuer keeps the private key for signing, and anyone who wants to check takes the public key, as in the bottom half of the code with Ed25519. Because only one side can sign, that side can't deny having signed, which is why e-invoices use it. In exchange, you have to distribute and rotate keys. When two sides trust each other and want something simple, I still choose HMAC.

## Encrypting content with AES-GCM, and the limits of HTTPS

HMACs and signatures don't hide the content, so anyone can read `amount`. For this order that doesn't matter. A national ID in the database does have to be hidden, and that is when you need encryption. Use AES and write `AES/GCM/NoPadding` in full, because with plain `"AES"` Java uses ECB, which reveals values that are equal. RSA and ECC are much slower, and people use them for exchanging keys and for signing. [Part 2](https://steelreed.com/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan/) covers this in detail.

If there is HTTPS, why does the shop still have to sign? HTTPS keeps each hop private, from the shop to the browser and then from the browser to the gateway. In between is the customer's machine, where the data has been decrypted and the customer can edit it. Also, never turn off certificate checks "to make it work": the connection is still encrypted, but you no longer know who you are talking to. For an internal CA, add it to the truststore.

Next time you have a different job, start from what you need to guarantee:

```mermaid
flowchart LR
  Q{"What must you guarantee?"} -->|"other systems can read it"| E["Encoding"]
  Q -->|"unchanged, no adversary"| H["Hash"]
  Q -->|"sent by the secret holder"| M["HMAC"]
  Q -->|"many verifiers, non-repudiation"| S["Digital signature"]
  Q -->|"outsiders can't read it"| C["Encryption"]
```

## Exercises

### Exercise 1: Choose a crypto tool for six jobs

For each job choose encoding, hash, HMAC, digital signature, encryption or a password hash: (a) storing passwords; (b) sending an image in JSON; (c) checking that a webhook really came from a partner; (d) storing a national ID that sometimes has to be shown again; (e) an access token checked by 30 internal services; (f) finding duplicate uploads.

::::deep[Solution to Exercise 1]
- (a) Argon2id or bcrypt: slow, salted, not reversible.
- (b) Base64, because only the format has to change.
- (c) HMAC with a separate secret for each partner, plus a timestamp against replays.
- (d) AES-GCM in the application with the key in a KMS. Add a blind index if you need to search by number.
- (e) A digital signature (ES256 or EdDSA) with the public key published through JWKS. The 30 services can check tokens, and none of them can forge one.
- (f) SHA-256 of the file's content.
::::

### Exercise 2: Review code that signs requests with SHA-256

The AI writes `String sig = sha256Hex(secret + query); if (sig.equals(request.getParameter("sig"))) accept();` with the note "the request is signed, so it can't be forged". Find two bugs and list the tests you need.

::::deep[Solution to Exercise 2]
`sha256(secret + query)` is open to length extension: you can append parameters and still compute a valid signature. Switch to `HmacSHA256`.

`equals` stops at the first wrong character. Turn the hex signature back into bytes and compare with `MessageDigest.isEqual`.

Tests: the original payload is accepted, a payload with a changed `amount` is rejected, a signature with a wrong last byte is rejected, and a broken hex string returns `false` instead of causing a 500.
::::

## Useful phrases for interviews

- "Base64 is an encoding, not encryption; anyone can reverse it."
- "A plain hash only protects integrity when there's no attacker; once someone can tamper with the data, I need an HMAC or a signature."
- "We sign the payload with HMAC-SHA512 and compare signatures in constant time."
- "Symmetric versus asymmetric isn't about strength, it's about key distribution; in practice we use both, the way TLS does."
- "If there's one issuer and many verifiers, I'd go for signatures and publish the public keys through JWKS."
- "TLS protects the hop, not the payload end to end, so anything that passes through the browser still needs to be signed."
- "Disabling certificate validation keeps the encryption but throws away the authentication, which is the whole point."
- "Every signature and ciphertext carries a key id, so we can rotate keys without downtime."
