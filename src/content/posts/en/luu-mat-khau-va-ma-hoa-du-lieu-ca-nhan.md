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

Your `users` table and your customer table will leak one day: a SQL injection, a backup left in a public bucket, a compromised internal account. The question this post asks is: when that happens, what does the attacker actually get? It works through the course's two case studies, **storing passwords** and **encrypting personal data**, in the same shape each time: the problem, the options, the choice and why, what it costs, and where the slides are outdated or wrong.

Read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first for the difference between hashes, HMACs and encryption. The Java code uses only JDK 21 and has been run; timings were measured on a development laptop and are only meant to show orders of magnitude.

## 1. Case study: storing passwords

**The problem**: the `users` table will leak someday (SQL injection, a backup forgotten on S3, an insider). The goal is that, when it does, the attacker still can't recover passwords, or that it costs them too much to be worth it, because people reuse passwords elsewhere.

**The options, from worst to best:**

1. **Plaintext**: one leak and everything is gone.
2. **Encryption**: the key sits on the same server, so a server breach leaks the key. Besides, the system never needs to read a password back, only to check it, so reversibility is pure liability.
3. **Fast hash (MD5, SHA-256)**: not reversible, but two problems. First, the same password gives the same hash, so attackers use **rainbow tables** (precomputed hashes of common passwords) to reverse them in bulk, and a glance at the table shows who shares a password. Second, it's fast: the test machine ran a million SHA-256 hashes in about 57 ms on one CPU thread; a GPU tries billions of passwords per second.
4. **Fast hash with a salt**: each row gets a random **salt** (16 bytes) stored next to the hash, and you hash `salt + password`. Rainbow tables become useless (they'd have to be rebuilt per salt) and two users with the same password get different hashes. But it's still fast, so each account can still be brute-forced.
5. **A slow, salted password-hashing function**: Argon2id, scrypt, bcrypt, PBKDF2. Deliberately slow with a tunable cost parameter; Argon2id and scrypt are also memory-hard, which takes away the GPU/ASIC advantage.

```mermaid
flowchart LR
    P[User password] --> K[Argon2id or bcrypt with a cost]
    S[Random 16-byte salt] --> K
    K --> R["Stored string: algorithm, params, salt, hash"]
    R --> DB[(users.password_hash)]
```

Plain JDK has PBKDF2 built in. The code below stores the algorithm, iteration count and salt alongside the hash, so changing parameters later involves no guesswork:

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

Result: one PBKDF2-SHA256 run with 600,000 iterations took about 140 ms, so a single password guess costs as much as roughly 2.5 million SHA-256 hashes on the same machine; hashing the same password twice gives two different strings thanks to the salt.

In Spring Security you don't write this yourself; you use a `PasswordEncoder`:

```java
@Bean
PasswordEncoder passwordEncoder() {
    // Encodes new passwords with bcrypt, stored as "{bcrypt}$2a$10$..."
    // and can still verify older hashes prefixed {pbkdf2}, {scrypt}, {argon2}...
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
```

The `{id}` prefix lets you upgrade algorithms gradually: after a successful login, `passwordEncoder.upgradeEncoding(stored)` returns `true` if the stored hash is weaker than the current configuration, and you re-hash the password (which you have in plaintext in that request) and save it. Spring Security does this automatically when your `UserDetailsService` also implements `UserDetailsPasswordService`.

:::pitfall["Bcrypt is legacy" is wrong, and scrypt doesn't make brute force "impossible"]{level=mid}
The slide calls bcrypt legacy and says scrypt makes brute force impossible. Neither is true. OWASP's current recommendation (Password Storage Cheat Sheet), in order: **Argon2id** (e.g. 19 MiB memory, 2 iterations, 1 lane), **scrypt** (N=2^17, r=8, p=1), **bcrypt** (cost 10 or more) for legacy systems, **PBKDF2-HMAC-SHA256** (600,000 iterations) when FIPS-140 is required. Bcrypt is still an acceptable choice and the Spring Security default. And a slow function only makes each guess more expensive: `123456` still falls on the first try. You also need login attempt limits, a breached-password check, a minimum length and MFA.
:::

:::pitfall[Bcrypt only uses the first 72 bytes, and slow hashing can be abused for DoS]{level=senior}
Bcrypt truncates passwords at 72 bytes: two long passwords sharing the first 72 bytes count as the same one (easy to hit with Vietnamese passphrases, where accented characters take 2–3 bytes in UTF-8). Don't "fix" it by SHA-256-ing first and feeding the raw binary digest to bcrypt (a zero byte can terminate the string in some implementations); if you must pre-hash, Base64-encode the digest first, or use Argon2id. Separately, every check deliberately burns 100–300 ms of CPU, so the login endpoint is a cheap DoS target: cap password length (say 128 characters), rate-limit per IP and per account, and run verification in a bounded pool rather than letting every request grab CPU.
:::

:::tradeoff[Salt, pepper and the cost parameter]{level=senior}
A **salt** is random per row and stored openly next to the hash: it defeats rainbow tables and hides who shares a password. Bcrypt, scrypt and Argon2id generate the salt and embed it in their output string, so a separate `salt` column next to a bcrypt hash (as the slide illustrates) is redundant. A **pepper** is one shared secret kept **outside** the database, in a KMS/HSM or secret manager, mixed in (usually with an HMAC before hashing): a leak of the DB alone is then not brute-forceable. The cost: lose the pepper and everyone must reset their password, and rotating it is awkward (you keep several versions). The **cost parameter**: pick it so one check takes about 100–500 ms on production hardware, and re-measure when hardware changes; too high and logins get slow and DoS-prone, too low and brute force is cheap.
:::

## 2. Case study: encrypting personal data

**The problem**: the customer table holds national ID numbers, phone numbers, addresses. Data protection law (Decree 13/2023 in Vietnam, GDPR in the EU) and auditors require sensitive data to stay protected even if the DB or a backup leaks. The course asks three questions: where to encrypt, how to store the ciphertext, and how to search encrypted data.

### 2.1. Where to encrypt

```mermaid
flowchart TB
    C[Client] -->|TLS| S[Application server]
    S -->|TLS| D[(Database)]
    D --> B[Backups, replicas, snapshots]
```

:::tradeoff[Encrypt on the client, in the application server or in the database]{level=senior}
**Client** (end-to-end): the server never sees plaintext, which is the strongest protection; but the server can't process, search or validate the data, and losing the key on the user's device loses the data. Good for chat or private notes. **Application server** (the course's choice): flexible, you pick which columns to encrypt, the key lives outside the DB so a leaked DB or backup stays safe, and the DB does less work; but your application code now owns keys, nonces, search and migrations. **Database**: TDE (Transparent Data Encryption) in SQL Server/Oracle/MySQL Enterprise, or RDS disk encryption, only protects data **at rest on disk** (stolen disks, leaked snapshots); anyone with SELECT still reads plaintext, so it doesn't help against SQL injection or a DB account holder. In practice: turn on disk encryption in the DB (cheap, almost no effort) **and** encrypt the handful of most sensitive columns at the application layer.
:::

### 2.2. AES-GCM, nonces and AAD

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

Results: a 10-character phone number becomes a 38-byte blob (12 nonce + 10 + 16 tag); encrypting the same value twice gives two different blobs; flipping one bit, or decrypting customer 42's blob with customer 43's AAD, both throw `AEADBadTagException`.

AAD (additional authenticated data) isn't encrypted but is authenticated. Binding the AAD to the primary key and column name blocks an attack few people think of: someone with UPDATE rights copies one person's encrypted ID number into another person's row. Without AAD it decrypts just fine; with AAD it's rejected.

:::pitfall[Reusing a nonce with AES-GCM loses both secrecy and integrity]{level=senior}
GCM requires that a (key, nonce) pair **never repeats**. Repeat it once and an attacker can XOR the two ciphertexts to get the XOR of the two plaintexts, and recover the authentication key to forge data. Common causes: a fixed nonce in configuration, a counter nonce that resets on restart, nonces generated with `Random` instead of `SecureRandom`. With random 96-bit nonces the safe limit is about 2^32 encryptions per key; very high-volume systems must rotate keys before that (envelope encryption, below, handles it naturally because each record or batch gets its own data key).
:::

### 2.3. Key management: envelope encryption

The course stops at "use AES-256", but the harder question is **where the key lives**. A key in `application.yml` next to the code means a code leak is a key leak. The standard approach is **envelope encryption**:

- A **KEK** (key encryption key) lives in a KMS (AWS KMS, GCP KMS, HashiCorp Vault Transit) or an HSM and never leaves it.
- The application generates a **DEK** (data encryption key) to encrypt data, asks the KMS to encrypt the DEK with the KEK, and stores the wrapped DEK next to the data (or in a `data_keys` table).
- To read: send the wrapped DEK to the KMS for unwrapping (cache the plaintext DEK in memory for a few minutes so you don't call the KMS per row), then decrypt the data locally.

```mermaid
flowchart LR
    KMS[KMS holds the KEK] -->|unwrap DEK| APP[Application]
    APP -->|AES-GCM with DEK| ROW["Row: key_id, ciphertext"]
    DK[(data_keys table: wrapped DEKs)] --> APP
```

The benefits: rotating the KEK only re-wraps the DEKs (a few hundred bytes), not millions of rows; decryption rights are controlled and logged centrally in the KMS. Every ciphertext should carry a `key_id` (or key version) so you know which key decrypts it when several coexist.

:::til[Deleting the data key is the practical way to "erase" data that sits in backups]{level=senior}
Erasure requests for personal data (the right to erasure in GDPR, Decree 13/2023) are hard to honour because the data also lives in backups, replicas, snapshots and exports that nobody can edit one by one. If each customer (or small group) has its own DEK wrapped by the KMS, deleting that DEK turns every copy of the ciphertext, wherever it is, into undecryptable noise. The technique is called crypto-shredding. The cost: many DEKs to manage, and a cache so you don't hit the KMS for every row.
:::

### 2.4. Storing ciphertext as binary or Base64

The course picks binary, and that's right for a DB column: ciphertext is bytes to begin with, Base64 adds about 33% (the 38-byte blob becomes a 52-character string, verified), and indexes on bigger columns cost more. Use `bytea` in PostgreSQL, `VARBINARY`/`BLOB` in MySQL, mapped to `byte[]` in JPA (an `AttributeConverter<String, byte[]>` that calls the encryption code keeps it transparent to business code). Base64 is only needed at **boundaries** that must be text: JSON, headers, URLs, config files. Pick the right variant: Base64url (no `+` or `/`) for URLs and JWTs.

### 2.5. Searching encrypted data: blind indexes

Proper encryption (random nonces) means the same phone number encrypts differently every time, so `WHERE phone_enc = ?` never matches. The course's answer is a **blind index**: an extra column holding an HMAC of the normalized value, computed with a separate key (not the encryption key), queried by equality.

```java
static String blindIndex(byte[] indexKey, String value) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(indexKey, "HmacSHA256"));
    byte[] full = mac.doFinal(value.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    return HexFormat.of().formatHex(Arrays.copyOf(full, 16));   // truncated
}
// " A@x.com" and "a@x.com" give the same blind index (verified)
```

```sql
CREATE TABLE customer (
    id          bigint PRIMARY KEY,
    email_enc   bytea NOT NULL,          -- AES-GCM, key_id inside the blob or in its own column
    email_bidx  char(32) NOT NULL        -- HMAC-SHA256 truncated to 16 bytes, hex
);
CREATE INDEX idx_customer_email_bidx ON customer (email_bidx);
-- Lookup: SELECT ... WHERE email_bidx = :bidx, then decrypt email_enc for display
```

:::tradeoff[A blind index buys searchability with a controlled amount of leakage]{level=senior}
A blind index supports **equality only**: no `LIKE`, no full-text, no ranges, no sorting. It also leaks: anyone who can read the table sees which rows share a value and how often each value occurs (for low-cardinality columns like gender or province, frequency analysis gives the values away). Reduce the leak by truncating the HMAC so collisions happen on purpose (each lookup returns a few candidate rows that you decrypt and filter), and never build a blind index on a low-cardinality column. For prefix or fuzzy search, consider tokenization (a separate service that maps tokens to values), or accept leaving that column unencrypted and protecting it with access control, masking on display and audit logs.
:::

## Exercises

### Exercise 1: Move legacy MD5 hashes to bcrypt without forcing password resets

A legacy system stores unsalted `md5(password)` for 2 million accounts. Propose a way to make it safe today, without waiting for users to log in.

**Solution**: if you only re-hash on login, inactive accounts stay on MD5 forever. Do it in two steps. Step 1 (a job you run now): for every row compute `bcrypt(md5_hex)`, store it with its own prefix such as `{bcrypt-md5}`, and delete the MD5 value. From now on, a leaked DB means cracking bcrypt. Step 2 (on login): for a `{bcrypt-md5}` hash, check `bcrypt.matches(md5_hex(input), stored)`; if it matches, re-hash `input` with the current encoder and store it under the new prefix.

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

### Exercise 2: Two bugs in an encryption snippet

Review: `Cipher c = Cipher.getInstance("AES"); c.init(ENCRYPT_MODE, key); return Base64.getEncoder().encodeToString(c.doFinal(pii));` where `key` is read from `application.yml`.

**Solution**: (1) `"AES"` defaults to ECB: equal values give equal ciphertext, patterns leak, and there's no authentication, so tampered ciphertext decrypts to garbage without any error. Switch to `AES/GCM/NoPadding` with a 12-byte nonce from `SecureRandom` stored with the ciphertext, plus AAD. (2) The key lives in a config file shipped with the code: use a KMS and envelope encryption, with a `key_id` on every ciphertext. And (3): storing Base64 in a text column costs 33% more; use `bytea`/`VARBINARY`.

## Interview questions

### Junior

:::interview[Why shouldn't passwords be stored with SHA-256?]{level=junior}
SHA-256 is far too fast: a GPU tries billions of passwords per second, and without a salt the same password gives the same hash, so rainbow tables reverse them in bulk. Use a slow, salted password-hashing function with a cost parameter: Argon2id, scrypt, bcrypt, or PBKDF2 when FIPS is required. In Spring, use `DelegatingPasswordEncoder`.
:::

:::interview[What is a salt, and does it need to be secret?]{level=junior}
A salt is a random value unique to each password, mixed in before hashing so that identical passwords give different hashes and rainbow tables become useless. It doesn't need to be secret; it's stored right next to the hash (bcrypt and Argon2 embed it in their output string). A shared secret kept outside the DB is called a pepper.
:::

:::interview[Why hash passwords instead of encrypting them?]{level=junior}
The system never needs to read a password back, only to check it: hash the input again and compare. Encryption means a decryption key exists somewhere on the server, so a server-plus-DB breach exposes every password. One-way hashing with a slow, salted function means that even with the DB in hand, an attacker must guess each password at a high cost.
:::

### Mid

:::interview[What do you watch out for when encrypting a national ID column with AES in Java?]{level=mid}
Use `AES/GCM/NoPadding`, never plain `"AES"` (ECB). A 12-byte nonce from `SecureRandom` per encryption, stored with the ciphertext; never reuse a nonce under the same key. Add AAD bound to the primary key and column name. Store it as `bytea`/`VARBINARY`. Keep the key out of config: envelope encryption with a KMS, and a `key_id` on every ciphertext for rotation. If you need to search, add a blind index.
:::

:::interview[Which password-hashing algorithm would you pick today? Is bcrypt obsolete?]{level=mid}
Following OWASP: Argon2id first (CPU- and memory-hard, which removes the GPU advantage), then scrypt, bcrypt with cost ≥ 10, and PBKDF2-HMAC-SHA256 with 600,000 iterations when FIPS is required. Bcrypt isn't obsolete and is still Spring Security's default; mind its 72-byte limit. Tune parameters so a check takes about 100–500 ms on production hardware, and store algorithm-prefixed strings so you can upgrade gradually.
:::

### Senior

:::interview[Design storage and lookup for encrypted customer phone numbers.]{level=senior}
Encrypt at the application layer with AES-GCM under a DEK, with the DEK wrapped by a KEK in the KMS (envelope encryption) and cached briefly. A `phone_enc bytea` column holds key_id, nonce, ciphertext and tag; the AAD is the customer id plus the column name. To look up by phone number, add `phone_bidx`: an HMAC-SHA256 under a separate index key over the normalized value (E.164), truncated and indexed. Equality search only; be explicit about the leakage (shared values, frequencies). Rotating the KEK only re-wraps DEKs; rotating the index key means recomputing the bidx column. Also enable disk encryption in the DB, mask numbers on display, and audit every decryption.
:::

:::interview[You inherit a system that stores unsalted MD5. What's your upgrade plan?]{level=senior}
Don't wait for logins. Run a job that wraps every hash now: `bcrypt(md5)` (or Argon2id) under a dedicated prefix, and delete the MD5 values. On login, verify through the legacy branch and then re-hash the real password with the current encoder. In parallel: force resets if there's any sign the DB has already leaked, block passwords found in breach lists, rate-limit logins, and require MFA for admin accounts. Measure hashing time on production hardware to choose the cost.
:::

:::interview[What happens if you reuse a nonce with AES-GCM, and how do you prevent it?]{level=senior}
Same key and nonce for two messages: XOR-ing the two ciphertexts yields the XOR of the plaintexts, and the attacker can recover the authentication key and forge ciphertexts. Prevention: random 96-bit nonces from `SecureRandom` with a cap of about 2^32 encryptions per key, or a persistently stored counter nonce; at high volume, use per-record or per-batch DEKs (envelope encryption), or AES-GCM-SIV, which tolerates nonce reuse.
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
