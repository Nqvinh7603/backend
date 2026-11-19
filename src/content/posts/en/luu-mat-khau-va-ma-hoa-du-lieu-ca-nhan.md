---
title: "Storing passwords and encrypting personal data: salts, Argon2id, AES-GCM and blind indexes"
description: "Two data-protection case studies for backends: storing passwords (rainbow tables, salt, pepper, Argon2id/bcrypt, upgrading legacy hashes) and encrypting personal data (where to encrypt, AES-GCM with nonces and AAD, envelope encryption, binary versus Base64, searching with a blind index)."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-advanced
tags: [password-hashing, salt, aes-gcm, envelope-encryption, blind-index]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · **2. Storing passwords and encrypting personal data** · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

Your `users` table and your customer table will leak one day (a SQL injection, a backup left in a public bucket, a compromised internal account). This post helps you store passwords and encrypt personal data so that the attacker gets as little as possible when it happens, with the costs and the places where the slides are outdated or wrong. Read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first for the difference between hashes, HMACs and encryption.

:::summary
- Passwords: **hash** them with a slow, salted function (Argon2id > scrypt > bcrypt > PBKDF2); don't encrypt them, don't use SHA-256/MD5.
- Bcrypt is **not** obsolete (still Spring Security's default), but it only uses the first 72 bytes.
- Store algorithm-prefixed strings (`{bcrypt}...`) so you can upgrade users gradually at login.
- Personal data: AES-GCM in the application layer, a fresh nonce every time, AAD bound to the row id.
- The key lives in a KMS (envelope encryption), not in `application.yml`; store ciphertext as binary.
- Searching encrypted data: a blind index (HMAC), equality only, leaks which values repeat.
- #1 trap: reusing a nonce with AES-GCM loses both secrecy and integrity.

**Picture it:** a password goes through a meat grinder (nobody gets the steak back, you can only compare two batches of mince); personal data sits in a safe whose key is kept at the bank (the KMS).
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

## 1. Case study: storing passwords

**Key idea:** the system never needs to read a password back, only to check it. So use a slow, salted password-hashing function with a cost parameter, so that after a DB leak every guess is too expensive to be worth it (people reuse passwords elsewhere).

**The options, from worst to best:**

1. **Plaintext**: one leak and everything is gone.
2. **Encryption**: the key sits on the server, so a server breach leaks the key; reversibility is pure liability.
3. **Fast hash (MD5, SHA-256)**: the same password gives the same hash, so **rainbow tables** (precomputed hashes of common passwords) reverse them in bulk and reveal who shares a password. It's also fast: a million SHA-256 hashes take ~57 ms on one CPU thread; a GPU tries billions of passwords per second.
4. **Fast hash with a salt**: each row gets a **salt** (16 random bytes) stored next to the hash, and you hash `salt + password`. Rainbow tables become useless (they'd have to be rebuilt per salt) and users with the same password get different hashes, but it's still fast, so each account can be brute-forced (tried guess by guess).
5. **A slow, salted password-hashing function**: Argon2id, scrypt, bcrypt, PBKDF2. Deliberately slow with a tunable cost; Argon2id and scrypt are also memory-hard, which takes away the GPU/ASIC advantage.

A salt is like giving every lock its own key cut: nobody can prepare one bunch of keys that opens every door.

```mermaid
flowchart LR
    P[User password] --> K[Argon2id or bcrypt with a cost]
    S[Random 16-byte salt] --> K
    K --> R["Stored string: algorithm, params, salt, hash"]
    R --> DB[(users.password_hash)]
```

In Spring Security, use a `PasswordEncoder` instead of writing your own:

```java
@Bean
PasswordEncoder passwordEncoder() {
    // Encodes new passwords with bcrypt, stored as "{bcrypt}$2a$10$..."
    // and can still verify older hashes prefixed {pbkdf2}, {scrypt}, {argon2}...
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
```

The `{id}` prefix lets you upgrade algorithms gradually: after a successful login, if `passwordEncoder.upgradeEncoding(stored)` returns `true` (the stored hash is weaker than the configuration), re-hash the password you have in that request and save it. Spring Security does this automatically when your `UserDetailsService` also implements `UserDetailsPasswordService`. The whole login flow with `UserDetailsService` and `PasswordEncoder` in a working app is in [form login with Spring Security](/en/posts/spring-security-form-login).

::::deep[PBKDF2 with plain JDK and the measurements]
The Java code uses only JDK 21 and has been run; timings were measured on a development laptop and only show orders of magnitude. The JDK has PBKDF2 built in. The code below stores the algorithm, iteration count and salt alongside the hash, so changing parameters later involves no guesswork:

```java
static String hashPassword(char[] pw, int iterations) throws Exception {
    byte[] salt = new byte[16];
    RNG.nextBytes(salt);                                   // SecureRandom, one salt per row
    byte[] dk = pbkdf2(pw, salt, iterations);
    var b64 = Base64.getEncoder().withoutPadding();
    return "pbkdf2$" + iterations + "$" + b64.encodeToString(salt) + "$" + b64.encodeToString(dk);
}

static byte[] pbkdf2(char[] pw, byte[] salt, int iterations) throws Exception {
    var spec = new PBEKeySpec(pw, salt, iterations, 256);
    return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
}

static boolean checkPassword(char[] pw, String stored) throws Exception {
    String[] p = stored.split("\\$");
    var dec = Base64.getDecoder();
    byte[] dk = pbkdf2(pw, dec.decode(p[2]), Integer.parseInt(p[1]));
    return MessageDigest.isEqual(dk, dec.decode(p[3]));
}
```

Result: one PBKDF2-SHA256 run with 600,000 iterations took ~140 ms, so a single password guess costs as much as ~2.5 million SHA-256 hashes on the same machine. Hashing the same password twice gives two different strings thanks to the salt.
::::

:::pitfall["Bcrypt is legacy" is wrong, and scrypt doesn't make brute force "impossible"]{level=mid}
The slide calls bcrypt legacy and says scrypt makes brute force impossible; neither is true. OWASP's order (Password Storage Cheat Sheet):

- **Argon2id**: e.g. 19 MiB memory, 2 iterations, 1 lane.
- **scrypt**: N=2^17, r=8, p=1.
- **bcrypt**: cost 10 or more, for legacy systems. Still acceptable and the Spring Security default.
- **PBKDF2-HMAC-SHA256**: 600,000 iterations, when FIPS-140 (the US government crypto standard) is required.

A slow function only makes each guess more expensive: `123456` still falls on the first try. You also need login attempt limits, a breached-password check, a minimum length and MFA (multi-factor authentication).
:::

::::deep[Bcrypt: the 72-byte limit and the DoS risk]
:::pitfall[Bcrypt only uses the first 72 bytes, and slow hashing can be abused for DoS]{level=senior}
- **72 bytes**: two long passwords sharing the first 72 bytes count as the same one. Easy to hit with Vietnamese passphrases (accented characters take 2–3 bytes in UTF-8). Don't "fix" it by feeding a raw binary SHA-256 digest to bcrypt (a zero byte can terminate the string); if you must pre-hash, Base64-encode the digest first, or use Argon2id.
- **DoS** (taking a service down by piling on load): every check deliberately burns 100–300 ms of CPU, so the login endpoint is a cheap target. Cap password length (say 128 characters; for bcrypt count bytes, at most 72), rate-limit per IP and per account, and run verification in a bounded pool.
- **`@Size` counts characters, bcrypt counts bytes**: `@Size(max = 72)` still lets through 72 accented characters, which can be up to 216 bytes of UTF-8. With bcrypt, check `password.getBytes(UTF_8).length <= 72` (a custom validator), or use Argon2id. Recent Spring Security releases (the CVE-2025-22228 fix) make `BCryptPasswordEncoder` reject passwords over 72 bytes instead of silently truncating, so without an upfront check a long passphrase at sign-up becomes a 500.
:::
::::

:::tradeoff[Salt, pepper and the cost parameter]{level=senior}
- **Salt**: unique per row, stored openly. Bcrypt, scrypt and Argon2id generate it and embed it in their output string, so a separate `salt` column next to a bcrypt hash (as the slide illustrates) is redundant.
- **Pepper**: one shared secret kept **outside** the DB, in a KMS/HSM or secret manager, mixed in (usually with an HMAC before hashing): a leak of the DB alone is not brute-forceable. The cost: lose the pepper and everyone must reset their password; rotating it is awkward (you keep several versions).
- **Cost parameter**: one check takes ~100–500 ms on production hardware; re-measure when hardware changes. Too high and logins get slow and DoS-prone; too low and brute force is cheap.
:::

## 2. Case study: encrypting personal data

**Key idea:** encrypt the few sensitive columns in the application layer with AES-GCM, with the key held in a KMS. Then a leaked DB or backup only leaks ciphertext.

The customer table holds national ID numbers, phone numbers, addresses. Decree 13/2023 (Vietnam), GDPR (EU) and auditors require them to stay protected even if the DB or a backup leaks. Three questions: where to encrypt, how to store the ciphertext, how to search it.

### 2.1. Where to encrypt

**Key idea:** turn on disk encryption in the DB (cheap) **and** encrypt the handful of most sensitive columns in the application layer; disk encryption alone doesn't stop SQL injection.

```mermaid
flowchart TB
    C[Client] -->|TLS| S[Application server]
    S -->|TLS| D[(Database)]
    D --> B[Backups, replicas, snapshots]
```

:::tradeoff[Encrypt on the client, in the application server or in the database]{level=senior}
| Encrypt in | Gain | Lose |
| --- | --- | --- |
| **Client** (end-to-end) | server never sees plaintext, strongest protection; good for chat, private notes | server can't process, search or validate; losing the key on the user's device loses the data |
| **Application server** (the course's choice) | pick columns one by one, key lives outside the DB so a leaked DB or backup stays safe, less work for the DB | application code owns keys, nonces, search and migrations |
| **Database**: TDE (Transparent Data Encryption, the DB encrypts files as it writes to disk) in SQL Server/Oracle/MySQL Enterprise, RDS disk encryption | cheap, almost no effort; protects data **at rest on disk** (stolen disks, leaked snapshots) | anyone with SELECT still reads plaintext: no help against SQL injection or a DB account holder |
:::

### 2.2. AES-GCM, nonces and AAD

**Key idea:** use `AES/GCM/NoPadding` with a fresh 12-byte nonce for every encryption, and AAD bound to the row id and column name. GCM is authenticated encryption: tampered ciphertext fails to decrypt instead of turning into garbage.

- **Nonce** (number used once): stored openly next to the ciphertext, so encrypting the same value twice gives two different blobs.
- **AAD** (additional authenticated data): not encrypted but authenticated. Bind it to the row id to stop someone with UPDATE rights from copying one person's encrypted ID number into another person's row: without AAD the blob still decrypts, with AAD it's rejected.
- Stored blob = `nonce(12 bytes) || ciphertext || tag(16 bytes)`.

::::deep[AES-GCM code with the JDK and the results]
```java
// Stored blob = nonce(12 bytes) || ciphertext || tag(16 bytes)
static byte[] encrypt(SecretKey key, byte[] plain, byte[] aad) throws Exception {
    byte[] nonce = new byte[12];
    RNG.nextBytes(nonce);                                  // a fresh nonce for EVERY encryption
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
    c.updateAAD(aad);                                      // e.g. "customer:42:phone"
    byte[] ct = c.doFinal(plain);
    return ByteBuffer.allocate(12 + ct.length).put(nonce).put(ct).array();
}

static byte[] decrypt(SecretKey key, byte[] blob, byte[] aad) throws Exception {
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, blob, 0, 12));
    c.updateAAD(aad);
    return c.doFinal(blob, 12, blob.length - 12);         // bad tag -> AEADBadTagException
}
```

Results: a 10-character phone number becomes a 38-byte blob (12 nonce + 10 + 16 tag). Encrypting the same value twice gives two different blobs. Flipping one bit, or decrypting customer 42's blob with customer 43's AAD, both throw `AEADBadTagException`.
::::

:::pitfall[Reusing a nonce with AES-GCM loses both secrecy and integrity]{level=senior}
GCM requires that a (key, nonce) pair **never repeats**. Repeat it once and XOR-ing the two ciphertexts gives the XOR of the two plaintexts, and the attacker can recover the authentication key to forge data.

- Common causes: a fixed nonce in configuration, a counter nonce that resets on restart, nonces from `Random` instead of `SecureRandom`.
- Random 96-bit nonces are safe up to ~2^32 encryptions per key; beyond that you must rotate keys. Envelope encryption, below, handles it naturally because each record or batch gets its own data key.
:::

### 2.3. Key management: envelope encryption

**Key idea:** the master key (KEK) never leaves the KMS; the application encrypts data with a data key (DEK) and only stores the DEK wrapped by the KEK. The course stops at "use AES-256", but the harder question is **where the key lives**: a key in `application.yml` means a code leak is a key leak.

Think of a bank vault holding the key to each filing drawer: steal the cabinet without getting into the vault and you can't open a single drawer.

- A **KEK** (key encryption key) lives in a **KMS** (a key-keeping service: AWS KMS, GCP KMS, HashiCorp Vault Transit) or an **HSM** (a hardware device that holds keys) and never leaves it.
- The application generates a **DEK** (data encryption key) to encrypt data, asks the KMS to wrap the DEK with the KEK, and stores the wrapped DEK next to the data (or in a `data_keys` table).
- To read: have the KMS unwrap the DEK, cache it in memory for a few minutes so you don't call the KMS per row, then decrypt locally.

```mermaid
flowchart LR
    KMS[KMS holds the KEK] -->|unwrap DEK| APP[Application]
    APP -->|AES-GCM with DEK| ROW["Row: key_id, ciphertext"]
    DK[(data_keys table: wrapped DEKs)] --> APP
```

The benefits: rotating the KEK only re-wraps the DEKs (a few hundred bytes), not millions of rows; decryption rights are controlled and logged centrally in the KMS. Every ciphertext carries a `key_id` (or key version) so you know which key decrypts it.

::::deep[Crypto-shredding: erasing data in backups by deleting the key]
:::til[Deleting the data key is the practical way to "erase" data that sits in backups]{level=senior}
The right to erasure (GDPR, Decree 13/2023) is hard to honour because the data also lives in backups, replicas, snapshots and exports that nobody can edit one by one. If each customer (or small group) has its own DEK wrapped by the KMS, deleting that DEK turns every copy of the ciphertext, wherever it is, into undecryptable noise. The technique is called **crypto-shredding**. The cost: many DEKs to manage, and a cache so you don't hit the KMS for every row.
:::
::::

### 2.4. Storing ciphertext as binary or Base64

**Key idea:** store binary in the DB column (the course picks right); use Base64 only at boundaries that must be text.

- Base64 adds ~33% (the 38-byte blob becomes a 52-character string, verified), and indexes on bigger columns cost more.
- Use `bytea` (PostgreSQL), `VARBINARY`/`BLOB` (MySQL), mapped to `byte[]` in JPA; an `AttributeConverter<String, byte[]>` that calls the encryption code hides it from business code.
- Text **boundaries**: JSON, headers, URLs, config files. Base64url (no `+` or `/`) for URLs and JWTs.

### 2.5. Searching encrypted data: blind indexes

**Key idea:** random nonces mean `WHERE phone_enc = ?` never matches. A blind index is an extra column holding an HMAC (a keyed hash) of the normalized value, computed with a separate key (not the encryption key), queried by equality.

Normalize before the HMAC (trim, lowercase) so `" A@x.com"` and `"a@x.com"` give the same blind index.

```sql
CREATE TABLE customer (
    id          bigint PRIMARY KEY,
    email_enc   bytea NOT NULL,          -- AES-GCM, key_id inside the blob or in its own column
    email_bidx  char(32) NOT NULL        -- HMAC-SHA256 truncated to 16 bytes, hex
);
CREATE INDEX idx_customer_email_bidx ON customer (email_bidx);
-- Lookup: SELECT ... WHERE email_bidx = :bidx, then decrypt email_enc for display
```

::::deep[Computing a blind index with the JDK]
```java
static String blindIndex(byte[] indexKey, String value) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(indexKey, "HmacSHA256"));
    byte[] full = mac.doFinal(value.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    return HexFormat.of().formatHex(Arrays.copyOf(full, 16));   // truncated
}
// " A@x.com" and "a@x.com" give the same blind index (verified)
```
::::

:::tradeoff[A blind index buys searchability with a controlled amount of leakage]{level=senior}
- **Equality only**: no `LIKE`, no full-text, no ranges, no sorting.
- **Leakage**: anyone who can read the table sees which rows share a value and how often; for low-cardinality columns (gender, province) frequency analysis gives the values away, so never build a blind index on them.
- **Reducing the leak**: truncate the HMAC so collisions happen on purpose (each lookup returns a few candidate rows that you decrypt and filter).
- **Prefix or fuzzy search**: use tokenization (a separate service that maps tokens to values), or leave that column unencrypted and protect it with access control, masking on display and audit logs.
:::

## Exercises

### Exercise 1: Move legacy MD5 hashes to bcrypt without forcing password resets

A legacy system stores unsalted `md5(password)` for 2 million accounts. Propose a way to make it safe today, without waiting for users to log in.

::::deep[Solution to Exercise 1: wrap MD5 in bcrypt, then upgrade at login]
If you only re-hash on login, inactive accounts stay on MD5 forever. Do it in two steps:

1. **Run a job now**: for every row compute `bcrypt(md5_hex)`, store it with its own prefix such as `{bcrypt-md5}`, and delete the MD5 value. From now on, a leaked DB means cracking bcrypt.
2. **On login**: for a `{bcrypt-md5}` hash, check `bcrypt.matches(md5_hex(input), stored)`; if it matches, re-hash `input` with the current encoder and store it under the new prefix.

```java
boolean login(String input, User u) {
    String stored = u.passwordHash();
    if (stored.startsWith("{bcrypt-md5}")) {
        String legacy = stored.substring("{bcrypt-md5}".length());
        if (!bcrypt.matches(md5Hex(input), legacy)) return false;
        users.updatePasswordHash(u.id(), passwordEncoder.encode(input));   // upgrade right away
        return true;
    }
    boolean ok = passwordEncoder.matches(input, stored);
    if (ok && passwordEncoder.upgradeEncoding(stored)) {
        users.updatePasswordHash(u.id(), passwordEncoder.encode(input));
    }
    return ok;
}
```

With `DelegatingPasswordEncoder` you can register `{bcrypt-md5}` as a custom encoder and skip the special branch. This snippet is a sketch and wasn't run (it depends on Spring Security's encoders and a repository).
::::

### Exercise 2: Two bugs in an encryption snippet

Review: `Cipher c = Cipher.getInstance("AES"); c.init(ENCRYPT_MODE, key); return Base64.getEncoder().encodeToString(c.doFinal(pii));` where `key` is read from `application.yml`.

::::deep[Solution to Exercise 2: ECB, a key in config and Base64]
1. `"AES"` defaults to **ECB** (each block encrypted independently): equal values give equal ciphertext, so patterns leak. There's no authentication, so tampered ciphertext decrypts to garbage without any error. Switch to `AES/GCM/NoPadding` with a 12-byte nonce from `SecureRandom` stored with the ciphertext, plus AAD.
2. The key lives in a config file shipped with the code: use a KMS and envelope encryption, with a `key_id` on every ciphertext.
3. One more: storing Base64 in a text column costs 33% more; use `bytea`/`VARBINARY`.
::::

## Remember

- Can you explain why passwords need a slow, salted hash rather than encryption or SHA-256?
- Can you list OWASP's order and bcrypt's two weak spots (72 bytes, DoS)?
- Can you tell salt from pepper: where each is stored, and what losing it costs?
- Do you know why AES-GCM needs a never-repeating nonce and AAD?
- Can you sketch envelope encryption and say what a blind index gives and what it leaks?

## Interview questions

### Junior

:::interview[Why shouldn't passwords be stored with SHA-256?]{level=junior}
**SHA-256 is too fast and unsalted, so both brute force and rainbow tables are cheap.**

A GPU tries billions of passwords per second, and without a salt the same password gives the same hash, so they can be reversed in bulk. Use a slow, salted password-hashing function with a cost parameter: Argon2id, scrypt, bcrypt, or PBKDF2 when FIPS is required. In Spring, use `DelegatingPasswordEncoder`.
:::

:::interview[What is a salt, and does it need to be secret?]{level=junior}
**A salt is a random value unique to each password, and it doesn't need to be secret.**

It's mixed in before hashing so identical passwords give different hashes and rainbow tables become useless. It's stored right next to the hash (bcrypt and Argon2 embed it in their output string). A shared secret kept outside the DB is called a pepper.
:::

:::interview[Why hash passwords instead of encrypting them?]{level=junior}
**Because the system never needs to read a password back; it just hashes the input again and compares.**

Encryption means a decryption key exists somewhere on the server, so a server-plus-DB breach exposes every password. One-way hashing with a slow, salted function means that even with the DB in hand, an attacker must guess each password at a high cost.
:::

### Mid

:::interview[What do you watch out for when encrypting a national ID column with AES in Java?]{level=mid}
**`AES/GCM/NoPadding` with a fresh nonce and AAD every time, the key in a KMS, stored as binary.**

- Never plain `"AES"` (ECB).
- A 12-byte nonce from `SecureRandom` per encryption, stored with the ciphertext; never reuse a nonce under the same key.
- AAD bound to the primary key and column name. Store as `bytea`/`VARBINARY`.
- Keep the key out of config: envelope encryption with a KMS, and a `key_id` on every ciphertext for rotation.
- If you need to search, add a blind index.
:::

:::interview[Which password-hashing algorithm would you pick today? Is bcrypt obsolete?]{level=mid}
**Argon2id first; bcrypt isn't obsolete and is still Spring Security's default.**

Following OWASP: Argon2id (CPU- and memory-hard, which removes the GPU advantage), then scrypt, bcrypt with cost ≥ 10, and PBKDF2-HMAC-SHA256 with 600,000 iterations when FIPS is required. With bcrypt, mind the 72-byte limit. Tune parameters so a check takes ~100–500 ms on production hardware, and store algorithm-prefixed strings so you can upgrade gradually.
:::

### Senior

:::interview[Design storage and lookup for encrypted customer phone numbers.]{level=senior}
**AES-GCM in the application layer with envelope encryption, plus a blind index column for equality lookups.**

- Encrypt under a DEK wrapped by a KEK in the KMS, with the DEK cached briefly.
- A `phone_enc bytea` column holds key_id, nonce, ciphertext and tag; the AAD is the customer id plus the column name.
- `phone_bidx`: an HMAC-SHA256 under a separate index key over the normalized value (E.164, the international format like +84...), truncated and indexed. Equality search only; be explicit about the leakage (shared values, frequencies).
- Rotating the KEK only re-wraps DEKs; rotating the index key means recomputing the bidx column.
- Also enable disk encryption in the DB, mask numbers on display, and audit every decryption.
:::

:::interview[You inherit a system that stores unsalted MD5. What's your upgrade plan?]{level=senior}
**Don't wait for logins: wrap every hash in `bcrypt(md5)` now, then upgrade each user when they log in.**

- Wrapping job: `bcrypt(md5)` (or Argon2id) under a dedicated prefix, and delete the MD5 values.
- On login: verify through the legacy branch, then re-hash the real password with the current encoder.
- In parallel: force resets if there's any sign the DB has already leaked, block passwords found in breach lists, rate-limit logins, and require MFA for admin accounts.
- Measure hashing time on production hardware to choose the cost.
:::

:::interview[What happens if you reuse a nonce with AES-GCM, and how do you prevent it?]{level=senior}
**You lose both secrecy and integrity: the XOR of the plaintexts leaks and the attacker can forge ciphertexts.**

Same key and nonce for two messages: XOR-ing the two ciphertexts yields the XOR of the plaintexts, and the authentication key can be recovered. Prevention: random 96-bit nonces from `SecureRandom` with a cap of ~2^32 encryptions per key, or a persistently stored counter nonce. At high volume, use per-record or per-batch DEKs (envelope encryption), or AES-GCM-SIV, which tolerates nonce reuse.
:::

## Useful phrases for interviews

- "We never need to read a password back, so we hash it with a slow, salted function rather than encrypting it."
- "I'd pick Argon2id for a new system; bcrypt is still fine as long as we respect its 72-byte limit."
- "The stored hash carries its algorithm prefix, so we can upgrade users transparently at their next login."
- "Encrypting in the application layer means a leaked database or backup is just ciphertext."
- "We use AES-GCM with a fresh random nonce per value and bind the row id as additional authenticated data."
- "The master key never leaves the KMS; we only store wrapped data keys next to the data."
- "A blind index gives us exact-match lookups at the cost of revealing which rows share a value."
- "Deleting a customer's data key is how we honour erasure requests even for data sitting in backups."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
