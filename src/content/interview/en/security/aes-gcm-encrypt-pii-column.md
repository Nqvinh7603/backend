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

Encrypt with `AES/GCM/NoPadding` and a fresh 12-byte nonce every time. The key lives in KMS or Vault, never in code or `application.yml`.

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

## 1. Encrypting the national ID before it reaches the DB

Before the `INSERT`, the national ID goes through the code below, and the DB column only ever receives an array of bytes.

```java
byte[] nonce = new byte[12]; random.nextBytes(nonce);       // SecureRandom, fresh each time
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
c.updateAAD(("user:" + id + ":national_id").getBytes());    // bound to this row and column
byte[] stored = concat(nonce, c.doFinal(plain));             // store the nonce with the ciphertext
```

The nonce doesn't have to be secret, but it must never be reused with the same key. If two rows share key and nonce, XORing the ciphertexts gives exactly the XOR of the two IDs, and an attacker can forge tags as well.

## 2. GCM detects tampering, AAD ties the ciphertext to its row

GCM adds a 16-byte tag, so changing a single bit of the ciphertext makes decryption fail. ECB has no tag, and the same data always gives the same ciphertext.

AAD is not encrypted but is covered by the tag. Here it holds the id and the column name, so if someone copies user 7's ciphertext into user 8's row, decryption fails too.

## 3. Envelope encryption and a `keyId` for key rotation

The key that encrypts the column is called the data key. It is itself encrypted by a master key held in KMS, which is known as envelope encryption. Each record stores a `keyId`: after a rotation new data uses the new key, while old rows can still be read with the old key and are re-encrypted gradually.

## Follow-up questions

- **Searching an encrypted column?** Add a column with an HMAC of the value for equality lookups.
- **JPA integration?** An `AttributeConverter` encrypts on write and decrypts on read. It doesn't know the row's id, so if the AAD needs the id, encrypt in the service.
- **Trap:** With a fixed nonce, encryption and decryption still work, so tests won't catch it, yet the data leaks however well you guard the key.
