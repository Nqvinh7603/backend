---
title: "What do you watch out for when encrypting a PII column such as a national ID with AES in Java?"
level: mid
access: pro
order: 150
tags: [encryption, aes-gcm, pii, kms]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [searchable-encrypted-pii-blind-index, webhook-replay-protection-secret-rotation, password-storage-bcrypt-argon2]
---

## Short answer

Use `AES/GCM/NoPadding` (AEAD: confidentiality plus tamper detection), a fresh random 12-byte nonce for every encryption stored next to the ciphertext, and AAD binding the ciphertext to its context (table, column, row ID). The key never lives in code or `application.yml` but in a KMS/Vault with envelope encryption. Never use `Cipher.getInstance("AES")`, because it defaults to ECB.

## Deep dive

```java
byte[] nonce = new byte[12]; secureRandom.nextBytes(nonce);
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(Cipher.ENCRYPT_MODE, dataKey, new GCMParameterSpec(128, nonce));
c.updateAAD(("customer.national_id:" + customerId).getBytes(UTF_8));
byte[] ct = c.doFinal(plain.getBytes(UTF_8));
// store: version(1B) | keyId | nonce(12B) | ct+tag  in a BYTEA/VARBINARY column
```

### Things to watch

- **ECB** encrypts identical blocks identically → leaks data patterns. CBC lacks integrity and invites padding-oracle attacks.
- **AAD** stops copying a ciphertext from user A's row into user B's row — decryption fails because the AAD differs.
- **Envelope encryption**: the KMS holds the master key (KEK); the app uses a data key (DEK) encrypted by the KEK, cached in memory with a TTL. Store `keyId`/version inside the ciphertext to enable rotation.
- **Store as binary** (or Base64) with enough length; an encrypted column can't be indexed, `LIKE`-searched or sorted — you need a blind index for lookups.
- Integrate with JPA via an `AttributeConverter`, but keep plaintext and ciphertext out of logs, `toString` and caches.

### Nonce reuse in GCM

Same key + same nonce for two messages → XOR of the ciphertexts reveals XOR of the plaintexts, and the attacker can recover the GHASH authentication key and forge ciphertexts. Avoid it: random 96-bit nonces with a limit of about 2³² encryptions per key (then rotate), or AES-GCM-SIV, which tolerates nonce reuse.

## Tips & follow-ups

- Follow-up: "Why not the database's TDE?" → TDE only protects disks/backups; anyone who can query still reads plaintext. App-level encryption also covers DBAs and SQL injection.
- Strong point: mention data minimization — data you don't store needs no encryption; consider tokenization.
- Mention restricting who can call KMS decrypt and audit-logging every decryption.
- **Common misconception:** "Once it's encrypted, we're done" — the real risk is key management and where plaintext leaks (logs, errors, caches).
