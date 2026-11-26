---
title: "How should you store passwords, and why not SHA-256 or encryption?"
level: junior
access: free
order: 30
tags: [password, hashing, bcrypt, argon2]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [encoding-hashing-encryption-signing, aes-gcm-encrypt-pii-column]
---

## Short answer

Use a slow password-hashing function with a salt and a cost parameter: Argon2id is today's default, bcrypt is still acceptable, PBKDF2 when FIPS is required. Not SHA-256/MD5, because they're too fast — a GPU tries billions per second. Not encryption, because the system never needs to read the password back, and the decryption key always lives somewhere on the server.

## Deep dive

### Salt and pepper

- **Salt**: a random per-password value, not secret, stored next to the hash (bcrypt/Argon2 embed it in the output string). Same password gives different hashes → rainbow tables are useless and the attacker must brute-force each user.
- **Pepper**: a shared secret kept outside the DB (KMS/vault), an extra layer if only the DB leaks.

### Choosing the algorithm

| Algorithm | Notes |
|---|---|
| Argon2id | Memory-hard, resists GPU/ASIC; e.g. m=19 MiB, t=2, p=1 (OWASP) |
| bcrypt | Cost 10–12, not obsolete; 72-byte input limit |
| scrypt | Memory-hard, less common in Java |
| PBKDF2-HMAC-SHA256 | Needs ≥ 600,000 iterations; use when FIPS is mandatory |

Tune the cost so one verification takes roughly 100–500 ms on production hardware.

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String hash = encoder.encode(raw);          // "{bcrypt}$2a$10$..."
boolean ok = encoder.matches(raw, hash);
if (ok && encoder.upgradeEncoding(hash)) { /* rehash with the new algorithm */ }
```

`DelegatingPasswordEncoder` stores an `{id}` prefix, so you can switch algorithms without breaking existing data.

### Upgrading a system storing unsalted MD5

Don't wait for users to log in: wrap the old hashes right away, `argon2(md5(password))`, for the whole table and record the hash type. On the next successful login, rehash directly to `argon2(password)`. Then consider forcing a reset for dormant accounts.

## Tips & follow-ups

- Follow-up: "Does the salt need to be secret?" → no; it only needs to be unique and random.
- Strong point: slow hashing makes login CPU-heavy → rate-limit the login endpoint so it doesn't become a DoS vector.
- Mention constant-time comparison (the encoder handles it) and defending against credential stuffing with MFA and breached-password checks.
- **Common misconception:** "SHA-256 plus a salt is enough" — a salt stops rainbow tables but doesn't slow brute force.
