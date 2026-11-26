---
title: "How do you store customer phone numbers encrypted yet still searchable?"
level: senior
access: pro
order: 210
tags: [encryption, blind-index, pii, kms]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [aes-gcm-encrypt-pii-column, webhook-replay-protection-secret-rotation]
---

## Short answer

Encrypt at the application layer with AES-GCM and envelope encryption, and add a blind-index column: an HMAC-SHA256 under a separate index key over the normalized value, indexed for equality lookups. Ciphertext can't be searched because every encryption uses a different nonce; the blind index is deterministic but irreversible without the key. It supports equality only — no prefix or range search.

## Deep dive

### Schema

```sql
ALTER TABLE customer
  ADD COLUMN phone_enc  BYTEA NOT NULL,   -- keyId | nonce | ciphertext | tag
  ADD COLUMN phone_bidx BYTEA NOT NULL;   -- HMAC-SHA256(indexKey, "+84901234567"), truncated to 16 bytes
CREATE INDEX idx_customer_phone_bidx ON customer (phone_bidx);
```

- **Normalize** before computing: E.164 (`+84901234567`), strip spaces — `0901 234 567` and `+84 901234567` must produce the same index.
- **Keep the index key separate from the encryption key**, also in the KMS. Don't use plain SHA-256: the phone-number space is only about 10⁹, brute-forced in seconds.
- The ciphertext's AAD includes the customer ID and column name.
- Query: compute `bidx` from the input → `WHERE phone_bidx = ?` → decrypt matching rows to confirm (truncation can collide).

### Leakage to state openly

A blind index reveals that two rows share a value and the frequency distribution. Truncating the index (e.g. 32–64 bits) creates deliberate collisions to reduce leakage, at the cost of filtering after decryption. If you need search by the last 4 digits, create a separate blind index for that part and accept the larger leak.

### Operations

- Rotating the KEK: just re-encrypt DEKs. Rotating the index key: recompute the whole `bidx` column (you can run two columns side by side during migration).
- Extras: DB disk/backup encryption, masking on display (`090****567`), auditing every decryption, restricting who can call KMS decrypt.

## Tips & follow-ups

- Follow-up: "Why not deterministic encryption (AES-SIV)?" → possible, but it leaks equality just the same and one ciphertext serves both reading and searching; a blind index separates the two and makes key rotation more flexible.
- Strong point: always state the threat model — whom you defend against (backup leaks, DBAs, SQL injection) and what leakage you accept.
- Mention alternatives: tokenization via a separate vault service, or storing only a keyed hash if you never need to read the value back.
- **Common misconception:** "Hashing phone numbers with SHA-256 anonymizes them" — the value space is tiny and reversible in seconds.
