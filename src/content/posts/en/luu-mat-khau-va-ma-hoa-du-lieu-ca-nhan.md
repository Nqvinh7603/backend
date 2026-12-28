---
title: "Storing passwords and encrypting personal data: salts, Argon2id, AES-GCM and blind indexes"
description: "A forgotten backup leaked 2 million MD5 password hashes and a column of national ID numbers. Why passwords need a slow hash, how to move off old ones, and how to encrypt personal data with AES-GCM and still find a customer by phone number."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [password-hashing, salt, aes-gcm, envelope-encryption, blind-index]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · **2. Storing passwords and encrypting personal data** · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
Hash passwords with bcrypt or Argon2id, because all you ever need to know is right or wrong. National ID and phone numbers have to be read back, so encrypt them with AES-GCM inside the application, with a new nonce each time and the key in a KMS. To search an encrypted column, add an HMAC column and accept that it only finds exact values.
:::

::::sheet
### Storing passwords: worst to best
The system never needs to read a password back, only check it. So **hash** it with a slow function and a **salt**; don't encrypt it.

| Approach | Problem |
| --- | --- |
| Plaintext, encryption | Leak the server, leak everything |
| SHA-256, MD5 | Rainbow tables, GPUs try billions per second |
| Salted SHA-256 | Still fast, brute-forced per account |
| Argon2id, bcrypt | Deliberately slow, tunable cost |

### Slow password hashing
OWASP's order: **Argon2id** > scrypt > bcrypt > PBKDF2. Each record gets a random salt stored with algorithm and parameters; one check takes ~100–500 ms.

```mermaid
flowchart TD
  P["User password"] --> K["Argon2id or bcrypt with cost"]
  S["Random 16-byte salt"] --> K
  K --> R["Stored string: algorithm, params, salt, hash"]
  R --> DB[("users.password_hash")]
```

### Upgrading hashes gradually
Store an **algorithm prefix** (`{bcrypt}...`) so you can switch algorithms without forcing resets: rehash when the user logs in successfully.

```java
@Bean
PasswordEncoder passwordEncoder() {
  // new: "{bcrypt}$2a$10$..."
  // still checks {pbkdf2}, {scrypt}, {argon2}
  return PasswordEncoderFactories
      .createDelegatingPasswordEncoder();
}
```

### AES-GCM for personal data
Encrypt a few sensitive columns (ID number, phone) at the **application layer** with AES-GCM: tampered ciphertext fails to decrypt instead of returning garbage.

- A fresh 12-byte **nonce** for every encryption
- **AAD** bound to the row id: blocks copying blobs across rows
- Blob = nonce + ciphertext + 16-byte tag
- Store binary (`bytea`); Base64 adds ~33%

### Envelope encryption
The master key (**KEK**) never leaves the KMS; data is encrypted with a data key (**DEK**), and only the KEK-wrapped DEK is stored. Rotating the KEK re-encrypts just the DEKs.

```mermaid
flowchart TD
  KMS["KMS holds the KEK"] -->|"unwrap DEK"| APP["App, caches DEK for minutes"]
  DK[("data_keys: wrapped DEKs")] --> APP
  APP -->|"AES-GCM with DEK"| ROW["Row: key_id, ciphertext"]
```

### Searching with a blind index
Random nonces mean `WHERE phone_enc = ?` never matches. Add a column with an **HMAC** of the normalised value under a separate key; equality only, and duplicates leak.

```sql
CREATE TABLE customer (
  id         bigint PRIMARY KEY,
  email_enc  bytea NOT NULL,   -- AES-GCM
  email_bidx char(32) NOT NULL -- HMAC cut to 16 bytes
);
CREATE INDEX idx_email_bidx
  ON customer (email_bidx);
-- WHERE email_bidx = :bidx, then decrypt
```

### Remember
- Bcrypt isn't obsolete, but it uses only the first 72 bytes.
- The pepper lives in a KMS, not in the DB.
- Keys never live in `application.yml`.
- No blind index for low-cardinality columns (gender, province).
### Interview points
- Why not SHA-256 for passwords? → Too fast; GPUs try billions per second.
- Must the salt be secret? → No; it just makes every hash different.
- Reusing an AES-GCM nonce? → Leaks plaintext XOR and allows forgery.
### Common mistakes
- A fixed nonce, or one from `Random` instead of `SecureRandom`.
- Believing disk encryption (TDE) stops SQL injection.
- Capping bcrypt input with `@Size(max = 72)`: counts characters, not bytes.
::::

Someone forgets a backup file in a public bucket. It contains the `users` table with 2 million rows, and passwords stored as `md5(password)`. Whoever finds it needs one afternoon to turn 60% of them back into text. The national ID column needs no work at all, it is stored as it is.

A table has many ways to get out: a backup, a developer's laptop, an SQL injection bug. Our job is to make sure that on that day, the person holding it can't read much.

## MD5 fails because it is fast

People have already hashed billions of common passwords into a reverse lookup table, called a rainbow table. Mixing in a random string for each user (a salt) makes that table useless. But a GPU can still try billions of passwords per second against each account, and moving from MD5 to SHA-256 doesn't change much.

So the function has to be slow on purpose. bcrypt and Argon2id let you tune each check to take about 100 to 500 ms. A person logging in doesn't notice; someone working through the whole table certainly does. Both create the salt themselves and store it inside the result, so you don't need an extra column.

For a new project, follow OWASP and try Argon2id first. If you already run bcrypt there is no hurry to change, only remember that it uses at most the first 72 bytes, and recent versions of `BCryptPasswordEncoder` refuse anything longer. An accented Vietnamese letter takes 2 to 3 bytes, so counting characters with `@Size(max = 72)` isn't enough; check `password.getBytes(UTF_8).length`.

A slow hash costs your own server CPU as well, so the login page needs a limit on attempts. And no way of hashing will save the password `123456`.

The code below has two halves. The top one is all the password handling you need in Spring Security. The bottom one is for the national ID later on.

```java
@Bean
PasswordEncoder passwordEncoder() {      // new hashes use bcrypt: "{bcrypt}$2a$10$..."
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();  // still verifies {pbkdf2}, {argon2}...
}

static byte[] encrypt(SecretKey dek, byte[] plain, byte[] aad) throws Exception {
    byte[] nonce = new byte[12];
    RNG.nextBytes(nonce);                                  // SecureRandom, fresh EVERY time
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");    // plain "AES" is ECB: leaks patterns, no integrity
    c.init(Cipher.ENCRYPT_MODE, dek, new GCMParameterSpec(128, nonce));
    c.updateAAD(aad);                                      // "customer:42:phone"
    byte[] ct = c.doFinal(plain);
    return ByteBuffer.allocate(12 + ct.length).put(nonce).put(ct).array();
}
// 10-char phone -> 38-byte blob (12 nonce + 10 + 16 tag); wrong AAD -> AEADBadTagException
```

`DelegatingPasswordEncoder` writes the algorithm's name at the front of the string, `{bcrypt}...`, so it knows how to check older hashes too. When someone logs in correctly, you have their real password in hand for a moment. If `upgradeEncoding(stored)` returns `true`, hash it again the new way and save it, and nobody has to reset anything.

## The national ID has to be read back

A hash can't be undone, so personal data has to be encrypted instead. The first thing to decide is at which level.

Turn on disk encryption in the database (TDE) in any case. It is cheap and covers you when a disk or snapshot is lost. But anyone who can run a `SELECT` still sees plain text, and so does an SQL injection, and so does a file exported with a dump command. That is why I encrypt the few most sensitive columns in the application, before they are written.

```mermaid
flowchart LR
  P["Password"] --> H["Slow hash + salt"] --> DB[("password_hash")]
  D["National ID, phone"] --> G["AES-GCM with a DEK"] --> DB2[("ciphertext + key_id")]
  K["KMS holds the KEK"] -->|"wraps the DEK"| G
```

The `encrypt` method above uses AES-GCM. Write `AES/GCM/NoPadding` in full, because with only `"AES"` Java uses ECB, and two people with the same value get the same ciphertext. The 12-byte nonce has to be new for every encryption. Repeat it with the same key and people can work out the content and forge data. The AAD, for example `customer:42:phone`, ties the ciphertext to customer 42's row. If someone copies it to another row, decryption fails.

## Keep the key away from the data

A key in `application.yml` follows the code into Git. Let a KMS hold the master key (KEK), which never leaves it. The data is encrypted with a different key (DEK), and the database only contains the DEK wrapped by the KEK. This is called envelope encryption.

With two levels, changing the master key only means wrapping the DEKs again, without touching millions of rows. If each customer has their own DEK, then when they ask you to delete their data, destroying the DEK makes the copies in every backup unreadable too. Store a `key_id` next to each ciphertext so you know later which key it used.

## Finding a customer by phone number

Once that is done, customer support asks: a caller gives us a phone number, how do we find them? The nonce is different each time, so the same number encrypts to different bytes, and `WHERE phone_enc = ?` never matches.

Add a `phone_bidx` column with an HMAC of the normalised number, made with its own key, index it and search on that. It is called a blind index. It only finds exact values, with no `LIKE` and no sorting. It also shows which rows share a value, so don't build one for a column with few values, such as gender or province.

## Exercises

### Exercise 1: Move old MD5 hashes to bcrypt today

2 million accounts store an unsalted `md5(password)`. The AI suggests "rehash with bcrypt when the user logs in". Is that enough? If not, what can you do today?

::::deep[Solution to Exercise 1]
It isn't enough. People who never log in again stay on MD5 forever.

Run a job today: for each row compute `bcrypt(md5_hex)`, store it with the prefix `{bcrypt-md5}`, and delete the MD5. From then on, a leaked database means someone has to break bcrypt.

When a user logs in and their hash is `{bcrypt-md5}`, check `bcrypt.matches(md5Hex(input), legacy)`, and if it matches, hash `input` again with the current encoder. You can register `{bcrypt-md5}` as a custom encoder in `DelegatingPasswordEncoder` and avoid an extra `if` in the login code.
::::

### Exercise 2: Review some "secure AES-256" code

The AI writes: `Cipher c = Cipher.getInstance("AES"); c.init(ENCRYPT_MODE, key); return Base64.getEncoder().encodeToString(c.doFinal(pii));`, with `key` read from `application.yml`. Find three problems, and think of a test that catches the worst one.

::::deep[Solution to Exercise 2]
The worst is plain `"AES"`, which means ECB. Equal values give equal ciphertexts, and nothing reliably notices when a ciphertext has been changed. Switch to `AES/GCM/NoPadding` with a 12-byte nonce and AAD.

The key is in a config file and travels with the code. Move it to a KMS with envelope encryption, and let the ciphertext carry a `key_id`.

Storing Base64 in a text column takes about 33% more space. Use `bytea` or `VARBINARY`.

Test: encrypting the same value twice has to give two different results, and decrypting with another row's AAD has to throw `AEADBadTagException`.
::::

## Useful phrases for interviews

- "We never need to read a password back, so we hash it with a slow, salted function rather than encrypting it."
- "I'd pick Argon2id for a new system; bcrypt is still fine as long as we respect its 72-byte limit."
- "The stored hash carries its algorithm prefix, so we can upgrade users transparently at their next login."
- "Encrypting in the application layer means a leaked database or backup is just ciphertext."
- "We use AES-GCM with a fresh random nonce per value and bind the row id as additional authenticated data."
- "The master key never leaves the KMS; we only store wrapped data keys next to the data."
- "A blind index gives us exact-match lookups at the cost of revealing which rows share a value."
- "Deleting a customer's data key is how we honour erasure requests even for data sitting in backups."
