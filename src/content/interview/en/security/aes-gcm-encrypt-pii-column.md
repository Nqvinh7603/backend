---
title: "What do you watch out for when encrypting a PII column such as a national ID with AES in Java?"
level: mid
access: pro
order: 150
subtopic: foundations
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
---

## Short answer

Encrypt the PII column with **`AES/GCM/NoPadding`**, a **fresh 12-byte nonce** every time, and **AAD** bound to table, column and row ID. The key lives in **KMS/Vault** (envelope encryption), never in code or `application.yml`.

```mermaid
flowchart TD
  P["National ID plaintext"] --> C["AES-GCM encrypt"]
  N["Fresh 12-byte nonce"] --> C
  A["AAD: table, column, ID"] --> C
  K["Data key from KMS"] --> C
  C --> S["keyId + nonce +<br/>ciphertext + tag"]
```

**3 points to say:**

1. **`AES/GCM/NoPadding`** is AEAD: confidentiality plus tamper protection. Never `Cipher.getInstance("AES")`, because the default is **ECB**.
2. A **fresh random 12-byte nonce** each time, stored next to the ciphertext; **reusing a nonce** breaks GCM. **AAD** stops ciphertext being copied to another row.
3. The key sits in **KMS/Vault** with **envelope encryption**; store a **keyId** with the data so keys can rotate.

## 1. What does the encryption code look like?

```java
byte[] nonce = new byte[12]; secureRandom.nextBytes(nonce);
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(Cipher.ENCRYPT_MODE, dataKey, new GCMParameterSpec(128, nonce));
c.updateAAD(("customer.national_id:" + customerId).getBytes(UTF_8));
byte[] ct = c.doFinal(plain.getBytes(UTF_8));
// store: version(1B) | keyId | nonce(12B) | ct+tag  in a BYTEA/VARBINARY column
```

## 2. Why GCM and AAD?

- **ECB** encrypts identical blocks identically: data patterns leak. **CBC** lacks integrity and invites padding-oracle attacks.
- **AAD** stops someone copying user A's ciphertext into user B's row: decryption fails because the AAD differs.

## 3. How are keys managed?

- **Envelope encryption**: the KMS holds the master key (KEK); the app uses a data key (DEK) encrypted by the KEK, cached in memory with a TTL.
- **Store the `keyId`/version** in the ciphertext to allow rotation.
- **Restrict who can call KMS decrypt** and audit every decryption.

## 4. How dangerous is nonce reuse in GCM?

Same key + same nonce for two messages → XORing the ciphertexts gives the XOR of the plaintexts, and an attacker can **recover the GHASH authentication key** and forge ciphertexts. Avoid it: random 96-bit nonces with a cap of about **2³² encryptions per key** (then rotate), or use **AES-GCM-SIV**, which tolerates nonce reuse.

## 5. What about JPA and the database?

- Store it **as binary** (or Base64) in a long enough column.
- An encrypted column **can't be indexed, `LIKE`d or sorted**; use a **blind index** if you need lookups.
- Integrate with an `AttributeConverter`, but keep plaintext out of **logs, `toString` and caches**.

## Follow-up questions

- **Why not the database's TDE?** TDE only protects disks/backups; anyone who can query still reads plaintext. App-level encryption also defends against DBAs and SQL injection.
- **Anything better than encrypting?** Data minimization: what you don't store needs no encryption; or tokenization.
- **Where's the real risk?** Key management and wherever plaintext leaks (logs, errors, caches).
- **With AES-GCM in place, how do you look a customer up by phone number?** Add a **blind index** column: HMAC-SHA256 with a separate index key over the normalised value, indexed, equality search only.
- **Trap:** "Once it's encrypted, we're done." The algorithm is rarely the weak point; keys and plaintext leaks are.

::::deep[Blind indexes: searching an encrypted column]
```sql
ALTER TABLE customer
  ADD COLUMN phone_enc  BYTEA NOT NULL,   -- keyId | nonce | ciphertext | tag
  ADD COLUMN phone_bidx BYTEA NOT NULL;   -- HMAC-SHA256(indexKey, "+84901234567"), truncated to 16 bytes
CREATE INDEX idx_customer_phone_bidx ON customer (phone_bidx);
```

- **Normalise** before hashing (E.164 `+84901234567`): `0901 234 567` and `+84 901234567` must give the same index.
- **Keep the index key separate from the encryption key**, also in KMS. **Never plain SHA-256**: the phone number space is about 10⁹, brute-forced in seconds.
- Query: compute `bidx` from the input → `WHERE phone_bidx = ?` → decrypt the matching rows to confirm (truncation can collide).
- **Leakage**: reveals that two rows share a value and the frequency distribution; no prefix or range search.
- Rotating the index key means recomputing the whole column (run two columns side by side during the switch). AES-SIV (deterministic encryption) leaks equality just the same but uses one ciphertext for both reading and searching; a blind index separates the two and rotates more flexibly.
::::
