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

Someone forgets a backup file in a public bucket. It contains the `users` table with 2 million rows and passwords stored as `md5(password)`, and whoever finds it needs one afternoon to turn 60% of them back into text. The national ID column is not encrypted, so it can be read straight away. We have to store data so that whoever gets the table still can't read passwords and national IDs.

## Hashing passwords with bcrypt or Argon2id instead of MD5

**Hash passwords with a deliberately slow function such as bcrypt or Argon2id, so an attacker can try only very few per second.**

| Storage | What someone with the table can do |
| --- | --- |
| MD5 | Look values up in a rainbow table of billions of pre-hashed common passwords |
| MD5 or SHA-256 with a salt, a random string per user | The rainbow table is useless, but a GPU still tries billions per second against each account |
| bcrypt, Argon2id | Each try takes about 100 to 500 ms, which you can tune. The salt is stored inside the result |

In the code below, the top half is the password handling in Spring Security, and the bottom half encrypts the national ID for the next section:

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

- New projects should try Argon2id first, following OWASP. If you already run bcrypt there is no hurry to change.
- bcrypt uses only the first 72 bytes, and recent versions of `BCryptPasswordEncoder` refuse anything longer. An accented Vietnamese letter takes 2 to 3 bytes, so check `password.getBytes(UTF_8).length` instead of `@Size(max = 72)`.
- A slow hash costs your own CPU too, so limit login attempts. No hashing will save the password `123456`.

`DelegatingPasswordEncoder` puts the algorithm's name at the front, `{bcrypt}...`, so it can still check old hashes. When someone logs in correctly and `upgradeEncoding(stored)` returns `true`, hash the password again the new way and save it.

## Encrypting national IDs with AES-GCM in the application

**A national ID has to be read back, so encrypt it instead of hashing it, and do it in the application before writing.**

Disk encryption in the database (TDE) is cheap and worth turning on, but it only covers a lost disk or snapshot. A `SELECT`, an SQL injection or a dump file still shows plain text. So encrypt the few most sensitive columns in the application.

```mermaid
flowchart LR
  P["Password"] --> H["Slow hash + salt"] --> DB[("password_hash")]
  D["National ID, phone"] --> G["AES-GCM with a DEK"] --> DB2[("ciphertext + key_id")]
  K["KMS holds the KEK"] -->|"wraps the DEK"| G
```

Three things must be right in `encrypt`:

- Write `AES/GCM/NoPadding` in full. With only `"AES"` Java uses ECB, and equal values give the same ciphertext.
- The nonce, a random 12-byte string, has to be new for every encryption. Repeat it with the same key and people can work out the content and forge data.
- The AAD, for example `customer:42:phone`, ties the ciphertext to customer 42's row. Copied to another row, it fails to decrypt.

## Managing encryption keys with a KMS and envelope encryption

**A key in `application.yml` follows the code into Git. Let a KMS hold the master key and store only wrapped data keys.**

The master key (KEK) never leaves the KMS. Data is encrypted with another key (DEK), and the database only holds the DEK wrapped by the KEK. This is called envelope encryption.

- Changing the master key only means wrapping the DEKs again, without touching millions of rows.
- With one DEK per customer, destroying it when they ask for deletion makes the copies in backups unreadable too. Keep wrapped DEKs out of those backups, because anyone who has one and can use the KEK can still decrypt.
- Store a `key_id` next to each ciphertext so you know which key it used.

## Searching encrypted phone numbers with a blind index

**To search an encrypted value, store an extra column with its HMAC and index that. The column is called a blind index.**

The nonce is different each time, so the same number encrypts to different bytes and `WHERE phone_enc = ?` never matches. A `phone_bidx` column holds an HMAC of the normalised number, made with its own key.

- It only finds exact values, with no `LIKE` and no sorting.
- It shows which rows share a value, so don't use it for a column with few values, such as gender or province.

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
