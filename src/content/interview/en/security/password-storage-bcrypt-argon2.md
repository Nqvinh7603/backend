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

Use a **slow password hash** with a **salt**: **Argon2id** by default, **bcrypt** is still fine. **SHA-256** is too fast; **encryption** is wrong too, since you never need to read a password back.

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

## 1. Why must it be slow?

Like a combination lock: if each try takes a millisecond a thief can try millions of codes; if each try takes seconds, guessing is nearly hopeless. A GPU computes SHA-256 billions of times a second, while Argon2id is slow and memory-hungry.

## 2. What are salt and pepper?

| | What | Stops |
|---|---|---|
| Salt | random string per user, stored next to the hash | precomputed tables (rainbow tables), two users with the same password sharing a hash |
| Pepper | a shared secret kept outside the DB | a leaked DB without the pepper is hard to crack |

## 3. How do you write it in Spring Security?

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String stored = encoder.encode(raw);       // "{bcrypt}$2a$10$..."
encoder.matches(raw, stored);              // the {id} prefix names the algorithm
```

## Follow-up questions

- **Upgrading from stored MD5?** When the user logs in correctly, rehash with Argon2id and overwrite.
- **What's bcrypt's limit?** It only uses the first 72 bytes of the password.
- **Which parameters?** OWASP: Argon2id at least 19 MiB, 2 iterations, 1 thread; bcrypt cost 10 or more. Raise them as hardware gets faster.
- **Trap:** "Salted SHA-256 is enough." A salt doesn't slow guessing; you need a slow function.
