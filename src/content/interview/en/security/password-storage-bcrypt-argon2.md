---
title: "How should you store passwords, and why not SHA-256 or encryption?"
level: junior
access: pro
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
  why: "A salt stops rainbow tables but does not slow guessing down. You need a slow function like bcrypt, or better a memory-hard one like Argon2id; hashing is one-way, so there is no reversing it."
  wrong:
    - "A salt is not a secret; it is stored next to the hash by design. Knowing it does not reveal the password."
    - "A hash is one-way with or without a salt. An attacker can only guess and compare."
    - "A salt only defeats precomputed tables and cracking many users at once. Each password is still guessed at full speed."
---

## Short answer

Use a slow, salted password hash: Argon2id first, and bcrypt is still fine. SHA-256 is so fast that guessing is cheap. Encryption can be reversed, and the system never needs to read a password back.

```mermaid
flowchart TD
  P["User's password"] --> H["Argon2id<br/>own salt, m, t, p"]
  H --> S["Store hash + salt<br/>in DB"]
  L["Next login"] --> V["matches: rehash, compare"]
  S --> V
  V -->|"old hash"| U["upgradeEncoding: rehash"]
```

**3 points to say:**

1. A separate salt per password.
2. A slow function makes guessing expensive.
3. `DelegatingPasswordEncoder` lets you switch algorithms gradually.

## 1. SHA-256 lets an attacker try every 8-letter password

Suppose the `users` table leaks. A password of 8 lowercase letters has 26⁸ possibilities, about 209 billion. A GPU computes SHA-256 billions of times a second; even at 1 billion, all of them are tried in 209 seconds.

If each hash took 0.1 seconds, trying them one after another would need more than 660 years. Argon2id also demands a lot of RAM per computation, which makes it hard for a GPU to run thousands of guesses in parallel.

## 2. The salt sits next to the hash, the pepper outside the DB

A salt is a random string for each password. Because of it, two users who both chose `123456` have different hashes, and precomputed tables (rainbow tables) are useless. The salt doesn't need to be secret.

A pepper is one shared secret kept in a secret manager. Someone who only got the DB lacks the pepper and can't test guesses. The salt is mandatory and the library handles it; the pepper is an extra layer that comes with key management.

## 3. Switching algorithms gradually with `DelegatingPasswordEncoder`

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String stored = encoder.encode(raw);       // "{bcrypt}$2a$10$..."
encoder.matches(raw, stored);              // the {id} prefix names the algorithm
```

This factory hashes with bcrypt by default. For Argon2id, build your own `DelegatingPasswordEncoder` with Argon2 as the main encoder. Old `{bcrypt}` hashes still log in, and `upgradeEncoding` tells you which ones to rehash.

## Follow-up questions

- **Upgrading from stored MD5?** When the user logs in correctly, rehash with Argon2id and overwrite.
- **What's bcrypt's limit?** It only uses the first 72 bytes of the password.
- **Which parameters?** OWASP: Argon2id at least 19 MiB, 2 iterations, 1 thread; bcrypt cost 10 or more. Raise them as hardware gets faster.
- **Trap:** Adding a salt to SHA-256 and stopping there. Whoever has the DB has the salt too, and still tries billions of guesses a second against each user.
