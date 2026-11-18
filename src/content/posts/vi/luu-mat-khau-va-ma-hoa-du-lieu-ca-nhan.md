---
title: "Lưu mật khẩu và mã hoá dữ liệu cá nhân: salt, Argon2id, AES-GCM và blind index"
description: "Hai case study bảo mật dữ liệu của backend: lưu mật khẩu (rainbow table, salt, pepper, Argon2id/bcrypt, nâng cấp hash cũ) và mã hoá dữ liệu cá nhân (mã hoá ở đâu, AES-GCM với nonce và AAD, envelope encryption, nhị phân hay Base64, tìm kiếm bằng blind index)."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-advanced
tags: [password-hashing, salt, aes-gcm, envelope-encryption, blind-index]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · **2. Lưu mật khẩu và mã hoá dữ liệu cá nhân** · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

Bảng `users` và bảng khách hàng sẽ có ngày bị lộ: một lỗi SQL injection, một file backup để quên trên bucket công khai, một tài khoản nội bộ bị chiếm. Câu hỏi của bài này là: khi chuyện đó xảy ra, kẻ tấn công lấy được gì? Bài đi qua hai case study của khoá học, **lưu mật khẩu** và **mã hoá dữ liệu cá nhân**, theo đúng khuôn: bài toán, các phương án, lựa chọn và lý do, cái giá phải trả, và những chỗ slide đã cũ hoặc sai.

Nên đọc [phần 1](/posts/ma-hoa-hash-va-chu-ky-so) trước để nắm khác biệt giữa hash, HMAC và encryption. Code Java trong bài chỉ dùng JDK 21 và đã chạy thử; các con số thời gian đo trên laptop phát triển, chỉ để so sánh độ lớn.

## 1. Case study: lưu mật khẩu

**Bài toán**: bảng `users` sẽ có ngày bị lộ (SQL injection, backup để quên trên S3, nhân viên nội bộ). Mục tiêu là khi lộ, kẻ tấn công vẫn không lấy được mật khẩu, hoặc tốn đủ nhiều để không đáng, vì người dùng dùng lại mật khẩu ở nơi khác.

**Các phương án, từ tệ tới tốt:**

1. **Plaintext**: lộ là mất hết.
2. **Mã hoá**: khoá nằm ngay trên server, lộ server là lộ khoá. Hơn nữa hệ thống không bao giờ cần đọc lại mật khẩu, chỉ cần kiểm tra đúng sai, nên đảo ngược được là thừa.
3. **Hash nhanh (MD5, SHA-256)**: không đảo ngược, nhưng hai vấn đề. Một, cùng mật khẩu cho cùng hash, nên kẻ tấn công dùng **rainbow table** (bảng tính sẵn mật khẩu phổ biến sang hash) để tra ngược hàng loạt, và nhìn bảng là biết ai dùng chung mật khẩu. Hai, hash nhanh: máy đo trong bài chạy một triệu SHA-256 trong khoảng 57 ms trên một luồng CPU; GPU thử hàng tỉ mật khẩu mỗi giây.
4. **Hash nhanh có salt**: mỗi bản ghi một **salt** ngẫu nhiên (16 byte), lưu cạnh hash, hash `salt + password`. Rainbow table vô dụng (phải tính lại cho từng salt), hai người cùng mật khẩu có hash khác nhau. Nhưng vẫn nhanh, vẫn brute force được từng tài khoản.
5. **Hàm băm mật khẩu chậm, có salt**: Argon2id, scrypt, bcrypt, PBKDF2. Chậm có chủ đích và có tham số chi phí chỉnh được; Argon2id và scrypt còn tốn bộ nhớ, làm GPU/ASIC mất lợi thế.

```mermaid
flowchart LR
    P[Mật khẩu người dùng] --> K[Argon2id hoặc bcrypt với cost]
    S[Salt ngẫu nhiên 16 byte] --> K
    K --> R["Chuỗi lưu: thuật toán, tham số, salt, hash"]
    R --> DB[(users.password_hash)]
```

Bằng JDK thuần, PBKDF2 có sẵn. Đoạn dưới lưu thuật toán, số vòng và salt cùng hash để sau này đổi tham số không phải đoán:

```java
static String hashPassword(char[] pw, int iterations) throws Exception {
    byte[] salt = new byte[16];
    RNG.nextBytes(salt);                                   // SecureRandom, mỗi bản ghi một salt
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

Kết quả chạy: một lần PBKDF2-SHA256 với 600.000 vòng mất khoảng 140 ms, tức một lần thử mật khẩu đắt bằng khoảng 2,5 triệu lần SHA-256 trên cùng máy; cùng mật khẩu băm hai lần cho hai chuỗi khác nhau nhờ salt.

Trong Spring Security không tự viết đoạn trên, mà dùng `PasswordEncoder`:

```java
@Bean
PasswordEncoder passwordEncoder() {
    // Mặc định mã hoá mới bằng bcrypt, lưu dạng "{bcrypt}$2a$10$..."
    // và vẫn kiểm được hash cũ có tiền tố {pbkdf2}, {scrypt}, {argon2}...
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
```

Tiền tố `{id}` cho phép nâng thuật toán dần dần: khi người dùng đăng nhập thành công, `passwordEncoder.upgradeEncoding(stored)` trả `true` nếu hash cũ yếu hơn cấu hình hiện tại, lúc đó băm lại mật khẩu (đang có ở dạng plaintext trong request) và lưu lại. Spring Security làm việc này tự động khi `UserDetailsService` cài thêm `UserDetailsPasswordService`.

:::pitfall["Bcrypt đã lỗi thời" là sai, và scrypt không làm brute force "bất khả thi"]{level=mid}
Slide ghi bcrypt là legacy và scrypt khiến brute force bất khả thi. Cả hai đều không đúng. Khuyến nghị hiện hành của OWASP (Password Storage Cheat Sheet) theo thứ tự: **Argon2id** (ví dụ 19 MiB bộ nhớ, 2 vòng, 1 luồng), **scrypt** (N=2^17, r=8, p=1), **bcrypt** (cost từ 10 trở lên) cho hệ thống cũ, **PBKDF2-HMAC-SHA256** (600.000 vòng) khi cần FIPS-140. Bcrypt vẫn là lựa chọn chấp nhận được và là mặc định của Spring Security. Còn hàm chậm chỉ làm mỗi lần đoán đắt hơn: mật khẩu `123456` vẫn rơi ở lần thử đầu tiên. Phải kèm giới hạn số lần đăng nhập, chặn mật khẩu đã lộ (danh sách breach), độ dài tối thiểu và MFA.
:::

:::pitfall[Bcrypt chỉ dùng 72 byte đầu và hash chậm có thể bị dùng để DoS]{level=senior}
Bcrypt cắt mật khẩu ở 72 byte: hai mật khẩu dài chung 72 byte đầu (dễ xảy ra với passphrase tiếng Việt có dấu, mỗi ký tự 2–3 byte UTF-8) được coi là một. Đừng "chữa" bằng cách hash SHA-256 rồi đưa digest dạng nhị phân vào bcrypt (byte 0 có thể cắt chuỗi); nếu cần, dùng Argon2id hoặc encode digest sang Base64 trước. Mặt khác, mỗi lần kiểm tra tốn 100–300 ms CPU có chủ đích, nên endpoint đăng nhập là mục tiêu DoS rẻ: giới hạn độ dài mật khẩu (ví dụ 128 ký tự), rate limit theo IP và theo tài khoản, và chạy kiểm tra trong pool có giới hạn thay vì để mọi request chiếm hết CPU.
:::

:::tradeoff[Salt, pepper và tham số chi phí]{level=senior}
**Salt** ngẫu nhiên theo từng bản ghi, lưu công khai cạnh hash: chống rainbow table và lộ ai trùng mật khẩu. Bcrypt, scrypt, Argon2id tự sinh và nhúng salt vào chuỗi kết quả, nên bảng có cột `salt` riêng cạnh hash bcrypt (như slide minh hoạ) là thừa. **Pepper** là một secret chung, **không** lưu trong DB mà trong KMS/HSM hoặc secret manager, trộn vào (thường bằng HMAC trước khi băm): lộ riêng DB thì vẫn không brute force được. Cái giá: mất pepper là mọi người phải đặt lại mật khẩu, và xoay pepper khó (phải giữ nhiều phiên bản). **Tham số chi phí**: chọn sao cho một lần kiểm tra mất khoảng 100–500 ms trên phần cứng production, đo lại khi đổi máy; quá cao thì login chậm và dễ bị DoS, quá thấp thì brute force rẻ.
:::

## 2. Case study: mã hoá dữ liệu cá nhân

**Bài toán**: bảng khách hàng có số CCCD, số điện thoại, địa chỉ. Luật bảo vệ dữ liệu cá nhân (Nghị định 13/2023 ở Việt Nam, GDPR ở EU) và kiểm toán yêu cầu dữ liệu nhạy cảm được bảo vệ cả khi DB hoặc backup bị lộ. Khoá học đặt ba câu hỏi: mã hoá ở đâu, lưu ciphertext dạng gì, và tìm kiếm trên dữ liệu đã mã hoá thế nào.

### 2.1. Mã hoá ở đâu

```mermaid
flowchart TB
    C[Client] -->|TLS| S[Server ứng dụng]
    S -->|TLS| D[(Database)]
    D --> B[Backup, replica, snapshot]
```

:::tradeoff[Mã hoá ở client, ở server ứng dụng hay ở database]{level=senior}
**Client** (end-to-end): server không bao giờ thấy plaintext, bảo vệ tốt nhất; nhưng server không xử lý, tìm kiếm, kiểm tra hợp lệ được, mất khoá trên máy người dùng là mất dữ liệu. Hợp với chat, ghi chú riêng tư. **Server ứng dụng** (lựa chọn của khoá học): linh hoạt, chọn mã hoá theo từng cột, khoá nằm ngoài DB nên lộ DB hay backup vẫn an toàn, giảm tải cho DB; nhưng code ứng dụng phải lo khoá, nonce, tìm kiếm và migration. **Database**: TDE (Transparent Data Encryption) của SQL Server/Oracle/MySQL Enterprise, hay mã hoá đĩa của RDS chỉ bảo vệ dữ liệu **lúc nằm trên đĩa** (đĩa bị lấy cắp, snapshot lộ); ai có quyền SELECT vẫn đọc plaintext, nên không chống SQL injection hay người có tài khoản DB. Thực tế nên bật mã hoá đĩa ở DB (rẻ, gần như không tốn công) **và** mã hoá ở tầng ứng dụng cho vài cột nhạy cảm nhất.
:::

### 2.2. AES-GCM, nonce và AAD

```java
// Kết quả lưu = nonce(12 byte) || ciphertext || tag(16 byte)
static byte[] encrypt(SecretKey key, byte[] plain, byte[] aad) throws Exception {
    byte[] nonce = new byte[12];
    RNG.nextBytes(nonce);                                  // nonce mới cho MỖI lần mã hoá
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
    c.updateAAD(aad);                                      // ví dụ "customer:42:phone"
    byte[] ct = c.doFinal(plain);
    return ByteBuffer.allocate(12 + ct.length).put(nonce).put(ct).array();
}

static byte[] decrypt(SecretKey key, byte[] blob, byte[] aad) throws Exception {
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, blob, 0, 12));
    c.updateAAD(aad);
    return c.doFinal(blob, 12, blob.length - 12);         // sai tag -> AEADBadTagException
}
```

Kết quả chạy: số điện thoại 10 ký tự thành blob 38 byte (12 nonce + 10 + 16 tag); mã hoá hai lần cùng giá trị ra hai blob khác nhau; sửa một bit hoặc đem blob của khách 42 giải mã với AAD của khách 43 đều ném `AEADBadTagException`.

AAD (additional authenticated data) không bị mã hoá nhưng được xác thực. Gắn AAD với khoá chính và tên cột giúp chặn một kiểu tấn công ít người nghĩ tới: kẻ có quyền UPDATE copy ciphertext số CCCD của người này sang dòng của người khác. Không có AAD, dữ liệu vẫn giải mã ngon lành; có AAD, nó bị từ chối.

:::pitfall[Lặp lại nonce với AES-GCM là mất cả bí mật lẫn tính toàn vẹn]{level=senior}
GCM yêu cầu cặp (khoá, nonce) **không bao giờ lặp lại**. Lặp một lần là kẻ tấn công XOR hai ciphertext ra XOR của hai plaintext, và tính lại được khoá xác thực để giả mạo dữ liệu. Lỗi hay gặp: nonce cố định trong cấu hình, nonce là bộ đếm reset khi restart, nonce sinh bằng `Random` thay vì `SecureRandom`. Với nonce ngẫu nhiên 96 bit, giới hạn an toàn là khoảng 2^32 lần mã hoá cho mỗi khoá; hệ thống mã hoá khối lượng rất lớn phải xoay khoá trước ngưỡng đó (envelope encryption bên dưới tự giải quyết vì mỗi bản ghi hoặc mỗi lô có khoá dữ liệu riêng).
:::

### 2.3. Quản lý khoá: envelope encryption

Khoá học dừng ở "dùng AES-256", nhưng câu hỏi khó hơn là **khoá nằm ở đâu**. Đặt khoá trong `application.yml` cạnh code là lộ code là lộ khoá. Cách làm chuẩn là **envelope encryption**:

- Một **KEK** (key encryption key) nằm trong KMS (AWS KMS, GCP KMS, HashiCorp Vault Transit) hoặc HSM, không bao giờ rời khỏi đó.
- Ứng dụng sinh **DEK** (data encryption key) để mã hoá dữ liệu, rồi nhờ KMS mã hoá DEK bằng KEK, lưu DEK đã mã hoá cạnh dữ liệu (hoặc trong bảng `data_keys`).
- Khi đọc: gửi DEK đã mã hoá cho KMS giải mã (cache DEK plaintext trong bộ nhớ vài phút để không gọi KMS mỗi dòng), rồi giải mã dữ liệu tại chỗ.

```mermaid
flowchart LR
    KMS[KMS giữ KEK] -->|giải mã DEK| APP[Ứng dụng]
    APP -->|AES-GCM với DEK| ROW["Dòng dữ liệu: key_id, ciphertext"]
    DK[(Bảng data_keys: DEK đã mã hoá)] --> APP
```

Lợi ích: xoay KEK chỉ cần mã hoá lại các DEK (vài trăm byte), không phải mã hoá lại hàng triệu dòng; quyền giải mã kiểm soát và ghi log tập trung ở KMS. Mỗi ciphertext nên mang `key_id` (hoặc phiên bản khoá) để biết dùng khoá nào giải mã khi nhiều khoá cùng tồn tại.

:::til[Xoá khoá dữ liệu là cách thực tế để "xoá" dữ liệu nằm trong backup]{level=senior}
Yêu cầu xoá dữ liệu cá nhân (quyền được xoá trong GDPR, Nghị định 13/2023) khó đáp ứng vì dữ liệu còn trong backup, replica, snapshot, file export mà không ai sửa từng cái được. Nếu mỗi khách hàng (hoặc mỗi nhóm nhỏ) có DEK riêng được KMS bọc, thì xoá DEK đó là mọi bản sao ciphertext ở mọi nơi trở thành rác không giải mã được. Kỹ thuật này gọi là crypto-shredding. Cái giá: số DEK lớn phải quản lý, và cần cache để không gọi KMS cho từng dòng.
:::

### 2.4. Lưu ciphertext dạng nhị phân hay Base64

Khoá học chọn nhị phân và đó là lựa chọn đúng cho cột DB: ciphertext vốn là byte, Base64 làm to thêm khoảng 33% (blob 38 byte thành chuỗi 52 ký tự, đã chạy thử), và index trên cột to hơn cũng tốn hơn. Dùng `bytea` ở PostgreSQL, `VARBINARY`/`BLOB` ở MySQL, map sang `byte[]` trong JPA (một `AttributeConverter<String, byte[]>` gọi hàm mã hoá là cách gọn để mã hoá trong suốt với code nghiệp vụ). Base64 chỉ cần ở **ranh giới** phải là văn bản: JSON, header, URL, file cấu hình. Nhớ chọn đúng biến thể: Base64url (không có `+` và `/`) cho URL và JWT.

### 2.5. Tìm kiếm trên dữ liệu đã mã hoá: blind index

Mã hoá đúng cách (nonce ngẫu nhiên) nghĩa là cùng một số điện thoại cho ciphertext khác nhau mỗi lần, nên `WHERE phone_enc = ?` không bao giờ khớp. Lời giải của khoá học là **blind index**: thêm một cột chứa HMAC của giá trị đã chuẩn hoá, dùng một khoá riêng (không phải khoá mã hoá), và tìm bằng đẳng thức trên cột đó.

```java
static String blindIndex(byte[] indexKey, String value) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(indexKey, "HmacSHA256"));
    byte[] full = mac.doFinal(value.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    return HexFormat.of().formatHex(Arrays.copyOf(full, 16));   // cắt ngắn
}
// " A@x.com" và "a@x.com" cho cùng blind index (đã chạy thử)
```

```sql
CREATE TABLE customer (
    id          bigint PRIMARY KEY,
    email_enc   bytea NOT NULL,          -- AES-GCM, key_id kèm trong blob hoặc cột riêng
    email_bidx  char(32) NOT NULL        -- HMAC-SHA256 cắt 16 byte, dạng hex
);
CREATE INDEX idx_customer_email_bidx ON customer (email_bidx);
-- Tìm: SELECT ... WHERE email_bidx = :bidx, rồi giải mã email_enc để hiển thị
```

:::tradeoff[Blind index đổi lấy khả năng tìm kiếm bằng một lượng rò rỉ có kiểm soát]{level=senior}
Blind index chỉ hỗ trợ **so sánh bằng**: không `LIKE`, không full-text, không khoảng giá trị, không sắp xếp. Nó cũng rò rỉ thông tin: ai đọc được bảng sẽ thấy dòng nào trùng giá trị và tần suất của từng giá trị (với cột ít giá trị như giới tính hay tỉnh, đếm tần suất là đoán ra). Giảm rò rỉ bằng cách cắt ngắn HMAC để cố tình có va chạm (mỗi lần tìm trả vài dòng ứng viên, giải mã rồi lọc lại), và không bao giờ làm blind index cho cột có ít giá trị. Muốn tìm theo tiền tố hay tìm gần đúng thì cân nhắc tokenization (một dịch vụ riêng giữ ánh xạ token sang giá trị), hoặc chấp nhận không mã hoá cột đó và bảo vệ bằng phân quyền, che dữ liệu khi hiển thị và audit log.
:::

## Bài tập

### Bài 1: Chuyển hash MD5 cũ sang bcrypt không bắt người dùng đặt lại mật khẩu

Hệ thống cũ lưu `md5(password)` không salt cho 2 triệu tài khoản. Đề xuất cách nâng cấp an toàn ngay hôm nay, không cần chờ người dùng đăng nhập.

**Lời giải**: chờ đăng nhập mới băm lại thì tài khoản không hoạt động vẫn nằm ở MD5 vô thời hạn. Làm hai bước. Bước 1 (chạy một job ngay): với mỗi dòng, tính `bcrypt(md5_hex)` và lưu với tiền tố riêng, ví dụ `{bcrypt-md5}`, xoá giá trị MD5 cũ. Lúc này DB lộ thì kẻ tấn công phải bẻ bcrypt. Bước 2 (khi đăng nhập): với hash `{bcrypt-md5}`, kiểm `bcrypt.matches(md5_hex(input), stored)`; đúng thì băm lại `input` bằng encoder hiện tại và lưu với tiền tố mới.

```java
boolean login(String input, User u) {
    String stored = u.passwordHash();
    if (stored.startsWith("{bcrypt-md5}")) {
        String legacy = stored.substring("{bcrypt-md5}".length());
        if (!bcrypt.matches(md5Hex(input), legacy)) return false;
        users.updatePasswordHash(u.id(), passwordEncoder.encode(input));   // nâng cấp ngay
        return true;
    }
    boolean ok = passwordEncoder.matches(input, stored);
    if (ok && passwordEncoder.upgradeEncoding(stored)) {
        users.updatePasswordHash(u.id(), passwordEncoder.encode(input));
    }
    return ok;
}
```

Với `DelegatingPasswordEncoder` có thể đăng ký `{bcrypt-md5}` như một encoder tuỳ chỉnh để không phải viết nhánh riêng. Đoạn trên là phác thảo, chưa chạy (phụ thuộc repository và encoder của Spring Security).

### Bài 2: Hai lỗi trong đoạn mã hoá

Review đoạn code: `Cipher c = Cipher.getInstance("AES"); c.init(ENCRYPT_MODE, key); return Base64.getEncoder().encodeToString(c.doFinal(pii));` với `key` đọc từ `application.yml`.

**Lời giải**: (1) `"AES"` mặc định là ECB: giá trị giống nhau cho ciphertext giống nhau, lộ mẫu, và không có xác thực nên ciphertext bị sửa vẫn giải mã ra rác mà không báo lỗi. Đổi sang `AES/GCM/NoPadding` với nonce 12 byte từ `SecureRandom` lưu cùng ciphertext, thêm AAD. (2) Khoá nằm trong file cấu hình đi cùng code: dùng KMS và envelope encryption, ciphertext mang `key_id`. Thêm (3): lưu Base64 vào cột văn bản tốn hơn 33%, dùng `bytea`/`VARBINARY`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao không lưu mật khẩu bằng SHA-256?]{level=junior}
SHA-256 quá nhanh: GPU thử hàng tỉ mật khẩu mỗi giây, và không có salt thì cùng mật khẩu cùng hash, dùng rainbow table tra ngược hàng loạt. Dùng hàm băm mật khẩu chậm có salt và tham số chi phí: Argon2id, scrypt, bcrypt, hoặc PBKDF2 khi cần FIPS. Trong Spring dùng `DelegatingPasswordEncoder`.
:::

:::interview[Salt là gì, có cần giữ bí mật không?]{level=junior}
Salt là giá trị ngẫu nhiên riêng cho mỗi mật khẩu, trộn vào trước khi băm, để cùng mật khẩu cho hash khác nhau và rainbow table vô dụng. Salt không cần bí mật, lưu ngay cạnh hash (bcrypt và Argon2 nhúng sẵn trong chuỗi kết quả). Secret chung không lưu trong DB thì gọi là pepper.
:::

:::interview[Sao không mã hoá mật khẩu mà lại băm?]{level=junior}
Hệ thống không bao giờ cần đọc lại mật khẩu, chỉ cần kiểm đúng sai: băm lại input rồi so. Mã hoá thì có khoá giải mã nằm đâu đó trên server; lộ server cùng DB là lộ toàn bộ mật khẩu. Băm một chiều bằng hàm chậm có salt nghĩa là kể cả lộ DB, kẻ tấn công vẫn phải đoán từng mật khẩu với chi phí cao.
:::

### Mid

:::interview[Mã hoá một cột số CCCD bằng AES trong Java, bạn cần chú ý gì?]{level=mid}
Dùng `AES/GCM/NoPadding`, không dùng `"AES"` trơn (ECB). Nonce 12 byte từ `SecureRandom` cho mỗi lần mã hoá, lưu cùng ciphertext; không bao giờ lặp nonce với cùng khoá. Thêm AAD gắn khoá chính và tên cột. Lưu dạng `bytea`/`VARBINARY`. Khoá không nằm trong cấu hình: envelope encryption với KMS, ciphertext mang `key_id` để xoay khoá. Cần tìm kiếm thì thêm blind index.
:::

:::interview[Năm nay bạn chọn thuật toán băm mật khẩu nào? Bcrypt có lỗi thời không?]{level=mid}
Theo OWASP: Argon2id là lựa chọn đầu (tốn cả CPU lẫn bộ nhớ, làm GPU mất lợi thế), sau đó scrypt, bcrypt cost ≥ 10, và PBKDF2-HMAC-SHA256 600.000 vòng khi cần FIPS. Bcrypt không lỗi thời, vẫn là mặc định của Spring Security; chú ý giới hạn 72 byte. Chọn tham số sao cho một lần kiểm khoảng 100–500 ms trên phần cứng production, và dùng chuỗi có tiền tố thuật toán để nâng cấp dần.
:::

### Senior

:::interview[Thiết kế lưu và tìm kiếm số điện thoại khách hàng đã mã hoá.]{level=senior}
Mã hoá ở tầng ứng dụng bằng AES-GCM với DEK, DEK được KEK trong KMS bọc (envelope encryption), cache DEK ngắn hạn. Cột `phone_enc bytea` chứa key_id, nonce, ciphertext, tag; AAD là id khách và tên cột. Để tìm theo số điện thoại thêm `phone_bidx`: HMAC-SHA256 với khoá index riêng trên giá trị đã chuẩn hoá (E.164), cắt ngắn, có index. Chỉ hỗ trợ tìm bằng; nói rõ rò rỉ (trùng giá trị, tần suất). Xoay KEK chỉ mã hoá lại DEK; xoay khoá index phải tính lại cột bidx. Bật thêm mã hoá đĩa ở DB, che số khi hiển thị, audit log mỗi lần giải mã.
:::

:::interview[Bạn nhận một hệ thống lưu MD5 không salt. Kế hoạch nâng cấp?]{level=senior}
Không chờ người dùng đăng nhập. Chạy job bọc ngay: `bcrypt(md5)` (hoặc Argon2id) với tiền tố riêng, xoá MD5. Khi đăng nhập, kiểm theo nhánh cũ rồi băm lại mật khẩu thật bằng encoder hiện tại. Song song: buộc đặt lại mật khẩu nếu có dấu hiệu DB đã lộ, bật chặn mật khẩu nằm trong danh sách breach, rate limit đăng nhập, MFA cho tài khoản quản trị. Đo thời gian băm trên phần cứng production để chọn cost.
:::

:::interview[Lặp nonce trong AES-GCM gây hậu quả gì và làm sao tránh?]{level=senior}
Cùng khoá và nonce cho hai thông điệp: XOR hai ciphertext ra XOR hai plaintext, và kẻ tấn công khôi phục được khoá xác thực để giả mạo ciphertext. Tránh: nonce ngẫu nhiên 96 bit từ `SecureRandom` và giới hạn khoảng 2^32 lần mã hoá mỗi khoá, hoặc nonce dạng bộ đếm được lưu bền vững; với khối lượng lớn thì dùng DEK riêng cho từng bản ghi hoặc lô (envelope encryption), hoặc AES-GCM-SIV chịu được nonce lặp.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| salt | /sɑːlt/ | giá trị ngẫu nhiên trộn vào mật khẩu | "Each password gets its own random salt." |
| pepper | /ˈpep.ɚ/ | secret chung trộn vào mật khẩu, không lưu trong DB | "The pepper lives in the KMS, not in the database." |
| work factor | /wɝːk ˈfæk.tɚ/ | tham số chi phí | "We tune the bcrypt work factor to about 250 milliseconds." |
| nonce | /nɑːns/ | số dùng một lần | "Reusing a nonce with AES-GCM is catastrophic." |
| authenticated encryption | /ɔːˈθen.tɪ.keɪ.t̬ɪd ɪnˈkrɪp.ʃən/ | mã hoá có xác thực | "Use authenticated encryption like AES-GCM, never ECB." |
| envelope encryption | /ˈen.və.loʊp ɪnˈkrɪp.ʃən/ | mã hoá phong bì (DEK bọc bởi KEK) | "Envelope encryption lets us rotate the master key cheaply." |
| blind index | /blaɪnd ˈɪn.deks/ | chỉ mục mù để tìm trên dữ liệu đã mã hoá | "A blind index supports exact-match lookups only." |
| key rotation | /kiː roʊˈteɪ.ʃən/ | xoay vòng khoá | "Every ciphertext carries a key id so we can rotate keys." |
| ciphertext | /ˈsaɪ.fɚ.tekst/ | bản mã | "We store the ciphertext as bytes, not as a Base64 string." |
| rainbow table | /ˈreɪn.boʊ ˈteɪ.bəl/ | bảng tra ngược hash tính sẵn | "Per-user salts make rainbow tables useless." |
| key derivation function | /kiː ˌder.ɪˈveɪ.ʃən ˈfʌŋk.ʃən/ | hàm dẫn xuất khoá | "PBKDF2 is a key derivation function we tune with an iteration count." |
| data encryption key | /ˈdeɪ.t̬ə ɪnˈkrɪp.ʃən kiː/ | khoá mã hoá dữ liệu (DEK) | "Each tenant gets its own data encryption key wrapped by the KMS." |
| crypto-shredding | /ˈkrɪp.toʊ ˈʃred.ɪŋ/ | xoá dữ liệu bằng cách xoá khoá | "Crypto-shredding lets us erase a customer's data even from backups." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
