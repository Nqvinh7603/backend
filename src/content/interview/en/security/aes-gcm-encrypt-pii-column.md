---
title: "What do you watch out for when encrypting a PII column such as a national ID with AES in Java?"
level: mid
access: pro
order: 150
subtopic: foundations
tier: extended
tags: [encryption, aes-gcm, pii, kms]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [webhook-replay-protection-secret-rotation, password-storage-bcrypt-argon2]
quiz:
  question: "A PII column is encrypted with AES-GCM, but one fixed nonce is used for every row for convenience. What is the consequence?"
  options:
    - "Nothing, since the key is still kept secret in KMS"
    - "It is only slower, since GCM recomputes the tag each time"
    - "Nonce reuse breaks GCM: plaintext info leaks and tags can be forged"
    - "Data can no longer be decrypted, since GCM requires distinct nonces"
  answer: 2
  why: "GCM is built on CTR: same key and nonce give the same keystream and also leak the authentication key. Generate a fresh random 12-byte nonce every time and store it next to the ciphertext; guarding the key well cannot make up for this."
  wrong:
    - "A well-kept key does not help: same key and nonce give the same keystream, so XORing two ciphertexts gives the XOR of the plaintexts."
    - "GCM computes a tag on every encryption, fixed nonce or not. What is lost here is security, not speed."
    - "Decryption still works, because nothing in the algorithm checks that nonces differ. That is why the mistake goes unnoticed."
---

## Short answer

Encrypt the personal-data column with **`AES/GCM/NoPadding`**, a **fresh 12-byte nonce** every time, and keep the key in **KMS/Vault**, not in code or `application.yml`.

```mermaid
flowchart TD
  P["National ID plaintext"] --> C["AES-GCM encrypt"]
  N["Fresh 12-byte nonce"] --> C
  A["AAD: table, column, ID"] --> C
  K["Data key from KMS"] --> C
  C --> S["keyId + nonce +<br/>ciphertext + tag"]
```

**3 points to say:**

1. Never `Cipher.getInstance("AES")`: it defaults to ECB.
2. Repeating a nonce breaks GCM.
3. Store a keyId so you can rotate keys.

## 1. What does the encryption code look like?

Like a safe where every locking needs a new extra code (the nonce); the extra code is written outside, anyone may see it, only the main key stays hidden.

```java
byte[] nonce = new byte[12]; random.nextBytes(nonce);       // fresh each time
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
c.updateAAD(("user:" + id + ":phone").getBytes());          // bound to this row and column
byte[] stored = concat(nonce, c.doFinal(plain));             // store the nonce with the ciphertext
```

## 2. Why GCM and AAD?

- **GCM** both hides the content and detects tampering.
- **AAD** (extra data, authenticated but not encrypted): copy the ciphertext to another row and decryption fails.

## 3. How do you manage keys?

**Envelope encryption**: data keys are encrypted by a master key in KMS; each record stores a `keyId` so you know which key, and rotate gradually without re-encrypting everything at once.

## Follow-up questions

- **Searching an encrypted column?** Add a column with an HMAC of the value for equality lookups.
- **JPA integration?** An `AttributeConverter` encrypts on write and decrypts on read.
- **Trap:** "A fixed nonce is fine if you guard the key." Same key and nonce leaks the data; guarding the key can't fix it.
