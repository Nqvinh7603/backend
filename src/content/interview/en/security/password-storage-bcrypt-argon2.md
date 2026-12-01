---
title: "How should you store passwords, and why not SHA-256 or encryption?"
level: junior
access: free
order: 130
subtopic: foundations
tags: [password, hashing, bcrypt, argon2]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [encoding-hashing-encryption-signing, aes-gcm-encrypt-pii-column]
quiz:
  question: "A system stores passwords as SHA-256 with a unique salt per user. What weakness remains?"
  options:
    - "SHA-256 is too fast, GPUs try billions of guesses per second"
    - "The salt reveals passwords when the DB is dumped"
    - "With the salt, SHA-256 can be reversed"
    - "None, a salt is enough to stop brute force"
  answer: 0
  why: "A salt stops rainbow tables but does not slow guessing down. You need a slow, memory-hard function like Argon2id or bcrypt; hashing is one-way, so there is no reversing it."
---

## Short answer

Use a **slow password hash** with a **salt** and **cost parameters**: **Argon2id** by default, **bcrypt** is still fine, **PBKDF2** when you need FIPS. **SHA-256/MD5** are too fast (GPUs try billions per second), and **encryption** is the wrong model because you never need to read the password back.

```mermaid
flowchart TD
  P["User's password"] --> H["Argon2id<br/>own salt, m, t, p"]
  H --> S["Store hash + salt<br/>in DB"]
  L["Next login"] --> V["matches: rehash, compare"]
  S --> V
  V -->|"old hash"| U["upgradeEncoding: rehash"]
```

**3 points to say:**

1. A **slow, memory-hard** algorithm: Argon2id (OWASP suggests m=19 MiB, t=2, p=1); bcrypt cost 10–12, **72-byte input limit**.
2. A **unique salt per password** (defeats rainbow tables); keep the **pepper** outside the DB.
3. **`DelegatingPasswordEncoder`** stores an `{id}` prefix so you can migrate algorithms gradually as users log in again.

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

## Follow-up questions

- **Must the salt be secret?** No; it just needs to be unique and random.
- **Any risk with slow hashes?** Logins cost CPU, so rate-limit the login endpoint so it doesn't become a DoS vector.
- **Beyond hashing?** Constant-time comparison (the encoder handles it), MFA, and breached-password checks against credential stuffing.
- **Trap:** "SHA-256 + salt is enough." The salt stops rainbow tables but doesn't slow brute force.
