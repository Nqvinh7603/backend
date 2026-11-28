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

Encrypt at the application layer with **AES-GCM** and envelope encryption, and add a **blind index** column: an **HMAC-SHA256 with a separate index key** over the normalized value, indexed, for **equality lookups**. Ciphertext can't be searched because each encryption uses a different nonce; a blind index is **deterministic** yet **irreversible without the key**. It only supports equality, not prefixes or ranges.

## 1. What does the schema look like?

```sql
ALTER TABLE customer
  ADD COLUMN phone_enc  BYTEA NOT NULL,   -- keyId | nonce | ciphertext | tag
  ADD COLUMN phone_bidx BYTEA NOT NULL;   -- HMAC-SHA256(indexKey, "+84901234567"), truncated to 16 bytes
CREATE INDEX idx_customer_phone_bidx ON customer (phone_bidx);
```

## 2. What must be done right?

- **Normalize** before computing: E.164 (`+84901234567`), no spaces; `0901 234 567` and `+84 901234567` must yield the same index.
- **A separate index key** from the encryption key, also in the KMS.
- **Never plain SHA-256**: the phone-number space is only about **10⁹**, brute-forced in seconds.
- **AAD** for the ciphertext includes the customer id and column name.
- **Querying**: compute `bidx` from the input → `WHERE phone_bidx = ?` → decrypt matching rows to confirm (truncation can collide).

## 3. What does a blind index leak?

- That **two rows share a value**, and the **frequency distribution**.
- **Truncation** (e.g. 32–64 bits) creates deliberate collisions to reduce leakage, at the cost of filtering after decryption.
- Searching by the last 4 digits: add a separate blind index for that part and accept more leakage.

## 4. How is it operated?

- **Rotating the KEK**: just re-encrypt the DEKs. **Rotating the index key**: recompute the whole `bidx` column (run two columns in parallel during the switch).
- **Complements**: disk/backup encryption, masked display (`090****567`), auditing every decryption, restricting KMS decrypt permissions.

## Summary

- AES-GCM for the value, a keyed HMAC for the blind index.
- Normalize values before indexing.
- Equality search only; it leaks equality and frequency.
- Never plain SHA-256 on small value spaces.

## Follow-up questions

- **Why not deterministic encryption (AES-SIV)?** Possible, but it leaks equality just the same and one ciphertext serves both reading and searching; a blind index separates the two and rotates more flexibly.
- **What's the threat model?** Always state whom you defend against (leaked backups, DBAs, SQL injection) and what leakage you accept.
- **Alternatives?** Tokenization through a separate vault service, or storing only a hash if you never need to read it back.
- **Trap:** "Hashing phone numbers with SHA-256 anonymizes them." The value space is tiny; reversal takes seconds.
