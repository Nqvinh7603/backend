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
### Comparing ways to store passwords
The system only checks passwords and never reads them back, so hash them with a slow function and a **salt**.

| Approach | Problem |
| --- | --- |
| Plain text or encryption | Leaking the server and key leaks everything |
| SHA-256, MD5 | Rainbow tables; GPUs try billions per second |
| Salted SHA-256 | Still fast, so accounts can be brute-forced |
| Argon2id, bcrypt | Slow on purpose, tunable cost |

### Hashing passwords with Argon2id or bcrypt
OWASP prefers Argon2id, then scrypt, bcrypt and PBKDF2. Each password gets a random salt stored in the hash string. One check should take 100 to 500 ms.

```mermaid
flowchart TD
  P["User password"] --> K["Argon2id or bcrypt with cost"]
  S["Random 16-byte salt"] --> K
  K --> R["Stored string: algorithm, params, salt, hash"]
  R --> DB[("users.password_hash")]
```

### Changing the hash with DelegatingPasswordEncoder
Each hash has a prefix such as `{bcrypt}...`, so old hashes still work. Rehash the password the new way when a user logs in correctly.

```java
@Bean
PasswordEncoder passwordEncoder() {
  // new: "{bcrypt}$2a$10$..."
  // still checks {pbkdf2}, {scrypt}, {argon2}
  return PasswordEncoderFactories
      .createDelegatingPasswordEncoder();
}
```

### Encrypting personal data with AES-GCM
Columns such as national ID and phone are encrypted in the application. If the ciphertext is changed, decryption fails.

- Use a new 12-byte **nonce** for every encryption
- The AAD holds the row id, so ciphertext copied to another row won't decrypt
- The stored value is nonce, ciphertext and a 16-byte tag
- Store binary (`bytea`); Base64 adds about 33%

### Managing keys with envelope encryption
A data key (**DEK**) encrypts the data, and a master key (**KEK**) in the KMS wraps the DEK. Changing the KEK only means wrapping the DEKs again.

```mermaid
flowchart TD
  KMS["KMS holds the KEK"] -->|"unwrap DEK"| APP["App, caches DEK for minutes"]
  DK[("data_keys: wrapped DEKs")] --> APP
  APP -->|"AES-GCM with DEK"| ROW["Row: key_id, ciphertext"]
```

### Searching an encrypted column with a blind index
Random nonces mean `WHERE phone_enc = ?` never matches. Add a column with an HMAC of the normalised value, using a separate key. It supports only equality and shows which rows share a value.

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
- Bcrypt is still fine, but uses only the first 72 bytes.
- The pepper lives in a KMS, not in the database.
- Never keep keys in `application.yml`.
- Don't build a blind index on columns with few values, like gender.
### Interview points
- Why not SHA-256 for passwords? → It is too fast; GPUs try billions per second.
- Must the salt be secret? → No, it only makes hashes different.
- What if an AES-GCM nonce repeats? → It leaks the XOR of plaintexts and allows forgery.
### Common mistakes
- Using a fixed nonce, or one from `Random` instead of `SecureRandom`.
- Believing disk encryption (TDE) stops SQL injection.
- Limiting bcrypt with `@Size(max = 72)`, which counts characters, not bytes.
::::

Someone forgets a backup file in a public bucket. It contains the `users` table with 2 million rows, and passwords stored as `md5(password)`. Whoever finds it needs one afternoon to turn 60% of them back into text. The national ID column is not encrypted, so it can be read straight away.

A table has many ways to get out: a backup, a developer's laptop, an SQL injection bug. So we have to store it in a way that whoever gets the table still can't read the passwords and national IDs.

## Hashing passwords with bcrypt or Argon2id instead of MD5

MD5 is very fast to compute, so people have already hashed billions of common passwords into a reverse lookup table, called a rainbow table. Mixing in a random string for each user (a salt) makes that table useless. But a GPU can still try billions of passwords per second against each account, and moving from MD5 to SHA-256 doesn't change much.

So the function has to be slow on purpose. bcrypt and Argon2id let you tune each check to take about 100 to 500 ms. A person logging in doesn't notice the delay, while an attacker can only try very few passwords per second. Both create the salt themselves and store it inside the result, so you don't need an extra column.

For a new project, follow OWASP and try Argon2id first. If you already run bcrypt there is no hurry to change, only remember that it uses at most the first 72 bytes, and recent versions of `BCryptPasswordEncoder` refuse anything longer. An accented Vietnamese letter takes 2 to 3 bytes, so counting characters with `@Size(max = 72)` isn't enough; check `password.getBytes(UTF_8).length`.

A slow hash costs your own server CPU as well, so the login page needs a limit on attempts. And no way of hashing will save the password `123456`.

The code below has two halves. The top one is all the password handling you need in Spring Security. The bottom one encrypts the national ID and is used in the next section.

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

## Encrypting national IDs with AES-GCM in the application

A hash can't be undone. A national ID has to be read back, so it is encrypted instead. The first thing to decide is at which level.

Turn on disk encryption in the database (TDE) in any case. It is cheap and covers you when a disk or snapshot is lost. But anyone who can run a `SELECT` still sees plain text, and so does an SQL injection, and so does a file exported with a dump command. That is why I encrypt the few most sensitive columns in the application, before they are written.

```mermaid
flowchart LR
  P["Password"] --> H["Slow hash + salt"] --> DB[("password_hash")]
  D["National ID, phone"] --> G["AES-GCM with a DEK"] --> DB2[("ciphertext + key_id")]
  K["KMS holds the KEK"] -->|"wraps the DEK"| G
```

The `encrypt` method above uses AES-GCM. Write `AES/GCM/NoPadding` in full, because with only `"AES"` Java uses ECB, and two people with the same value get the same ciphertext. The 12-byte nonce has to be new for every encryption. Repeat it with the same key and people can work out the content and forge data. The AAD, for example `customer:42:phone`, ties the ciphertext to customer 42's row. If someone copies it to another row, decryption fails.

## Managing encryption keys with a KMS and envelope encryption

A key in `application.yml` follows the code into Git. Let a KMS hold the master key (KEK), which never leaves it. The data is encrypted with a different key (DEK), and the database only contains the DEK wrapped by the KEK. This is called envelope encryption.

With two levels, changing the master key only means wrapping the DEKs again, without touching millions of rows. If each customer has their own DEK, then when they ask you to delete their data, destroying the DEK makes the copies in every backup unreadable too. For that to work, keep the wrapped DEKs out of those backups, because anyone who has a wrapped DEK and can use the KEK can still decrypt. Store a `key_id` next to each ciphertext so you know later which key it used.

## Searching encrypted phone numbers with a blind index

Once that is done, customer support asks: a caller gives us a phone number, how do we find them? The nonce is different each time, so the same number encrypts to different bytes, and `WHERE phone_enc = ?` never matches.

Add a `phone_bidx` column with an HMAC of the normalised number, made with its own key, index it and search on that. It is called a blind index. It only finds exact values, with no `LIKE` and no sorting. It also shows which rows share a value, so don't build one for a column with few values, such as gender or province.

## Exercises

### Exercise 1: Move old MD5 hashes to bcrypt

2 million accounts store an unsalted `md5(password)`. The AI suggests "rehash with bcrypt when the user logs in". Is that enough? If not, what can you do today?

::::deep[Solution to Exercise 1]
It isn't enough. People who never log in again stay on MD5 forever.

Run a job today: for each row compute `bcrypt(md5_hex)`, store it with the prefix `{bcrypt-md5}`, and delete the MD5. From then on, a leaked database means someone has to break bcrypt.

When a user logs in and their hash is `{bcrypt-md5}`, check `bcrypt.matches(md5Hex(input), legacy)`, and if it matches, hash `input` again with the current encoder. You can register `{bcrypt-md5}` as a custom encoder in `DelegatingPasswordEncoder` and avoid an extra `if` in the login code.
::::

### Exercise 2: Find the problems in some AES-256 code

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
