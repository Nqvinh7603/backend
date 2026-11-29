---
title: "How should you store passwords, and why not SHA-256 or encryption?"
level: junior
access: free
order: 130
subtopic: foundations
tags: [password, hashing, bcrypt, argon2]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [encoding-hashing-encryption-signing, aes-gcm-encrypt-pii-column]
---

## Short answer

Use a **slow password-hashing function** with a **salt** and a **cost parameter**: **Argon2id** is today's default, **bcrypt** is still acceptable, **PBKDF2** when FIPS is required. Not **SHA-256/MD5**, which are far too fast: GPUs try **billions per second**. Not **encryption**, because the system never needs to read the password back, and the decryption key always lives somewhere on the server.

## 1. What are salt and pepper?

- **Salt**: a random value unique to each password, **not secret**, stored with the hash (bcrypt/Argon2 embed it in the output string). Identical passwords hash differently → rainbow tables are useless and each user must be brute-forced separately.
- **Pepper**: a shared secret **not stored in the DB** (kept in a KMS/vault), adding a layer if only the DB leaks.

## 2. Which algorithm?

| Algorithm | Notes |
|---|---|
| Argon2id | Memory-hard, resists GPUs/ASICs; OWASP suggests m=19 MiB, t=2, p=1 |
| bcrypt | Cost 10–12, not obsolete; 72-byte input limit |
| scrypt | Memory-hard, less common in Java |
| PBKDF2-HMAC-SHA256 | Needs ≥ 600,000 iterations; use when FIPS is mandatory |

Tune the cost so one verification takes about **100–500 ms** on production hardware.

## 3. How does it look in Spring Security?

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String hash = encoder.encode(raw);          // "{bcrypt}$2a$10$..."
boolean ok = encoder.matches(raw, hash);
if (ok && encoder.upgradeEncoding(hash)) { /* rehash with the new algorithm */ }
```

`DelegatingPasswordEncoder` stores an `{id}` prefix, so you can **change algorithms without breaking old data**.

## 4. Upgrading a system storing unsalted MD5?

1. **Wrap every old hash now**: `argon2(md5(password))` for the whole table, marking the hash type. Don't wait for logins.
2. On successful login, rehash directly to `argon2(password)`.
3. Consider forcing password resets for inactive accounts.

## Summary

- Argon2id by default; bcrypt is fine; PBKDF2 for FIPS.
- SHA-256/MD5 are too fast; encryption is the wrong model.
- A unique salt per password; a pepper outside the DB.
- `DelegatingPasswordEncoder` to migrate algorithms gradually.

## Follow-up questions

- **Must the salt be secret?** No; it just needs to be unique and random.
- **Any risk with slow hashes?** Logins cost CPU, so rate-limit the login endpoint so it doesn't become a DoS vector.
- **Beyond hashing?** Constant-time comparison (the encoder handles it), MFA, and breached-password checks against credential stuffing.
- **Trap:** "SHA-256 + salt is enough." The salt stops rainbow tables but doesn't slow brute force.
