---
title: "Lưu mật khẩu và mã hoá dữ liệu cá nhân: salt, Argon2id, AES-GCM và blind index"
description: "Hai case study bảo mật dữ liệu: lưu mật khẩu (salt, pepper, Argon2id/bcrypt, nâng cấp hash cũ) và mã hoá dữ liệu cá nhân (mã hoá ở đâu, AES-GCM với nonce và AAD, envelope encryption, nhị phân hay Base64, blind index)."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [password-hashing, salt, aes-gcm, envelope-encryption, blind-index]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · **2. Lưu mật khẩu và mã hoá dữ liệu cá nhân** · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  P["Mật khẩu"] --> H["Hàm băm chậm + salt"] --> DB[("password_hash")]
  D["Số CCCD, SĐT"] --> G["AES-GCM với DEK"] --> DB2[("ciphertext + key_id")]
  K["KMS giữ KEK"] -->|"bọc DEK"| G
```

- Mật khẩu: **băm** bằng hàm chậm có salt (Argon2id > scrypt > bcrypt > PBKDF2), không mã hoá.
- Lưu chuỗi có tiền tố thuật toán (`{bcrypt}...`) để nâng cấp dần khi đăng nhập.
- Dữ liệu cá nhân: AES-GCM ở tầng ứng dụng, **nonce mới mỗi lần**, AAD gắn id dòng.
- Khoá trong KMS (envelope encryption), không trong `application.yml`.
- Tìm trên dữ liệu mã hoá: blind index (HMAC), chỉ so bằng, lộ dòng nào trùng giá trị.

**Đọc tiếp nếu:** bạn sắp lưu mật khẩu, số CCCD hay số điện thoại vào database.
:::

::::sheet
### Lưu mật khẩu: từ tệ tới tốt
Hệ thống không cần đọc lại mật khẩu, chỉ cần kiểm đúng sai. Vì vậy **băm** bằng hàm chậm có **salt**, không mã hoá.

| Cách | Vấn đề |
| --- | --- |
| Plaintext, mã hoá | Lộ server là lộ hết |
| SHA-256, MD5 | Rainbow table, GPU thử hàng tỉ mỗi giây |
| SHA-256 có salt | Vẫn nhanh, brute force từng tài khoản |
| Argon2id, bcrypt | Chậm có chủ đích, chỉnh được chi phí |

### Hàm băm mật khẩu chậm
Thứ tự OWASP: **Argon2id** > scrypt > bcrypt > PBKDF2. Mỗi bản ghi một salt ngẫu nhiên, lưu cùng thuật toán và tham số; một lần kiểm ~100–500 ms.

```mermaid
flowchart TD
  P["Mật khẩu người dùng"] --> K["Argon2id hoặc bcrypt với cost"]
  S["Salt ngẫu nhiên 16 byte"] --> K
  K --> R["Chuỗi lưu: thuật toán, tham số, salt, hash"]
  R --> DB[("users.password_hash")]
```

### Nâng cấp hash dần
Lưu chuỗi có **tiền tố thuật toán** (`{bcrypt}...`) để đổi thuật toán mà không bắt mọi người đặt lại mật khẩu: băm lại khi người dùng đăng nhập thành công.

```java
@Bean
PasswordEncoder passwordEncoder() {
  // mới: "{bcrypt}$2a$10$..."
  // vẫn kiểm được {pbkdf2}, {scrypt}, {argon2}
  return PasswordEncoderFactories
      .createDelegatingPasswordEncoder();
}
```

### AES-GCM cho dữ liệu cá nhân
Mã hoá vài cột nhạy cảm (CCCD, số điện thoại) ở **tầng ứng dụng** bằng AES-GCM: ciphertext bị sửa thì giải mã báo lỗi, không ra rác.

- **Nonce** 12 byte mới cho mỗi lần mã hoá
- **AAD** gắn id dòng: chặn copy blob sang dòng khác
- Blob = nonce + ciphertext + tag 16 byte
- Lưu nhị phân (`bytea`); Base64 to thêm ~33%

### Envelope encryption
Khoá chủ (**KEK**) không rời KMS; dữ liệu mã hoá bằng khoá dữ liệu (**DEK**), chỉ lưu DEK đã được KEK bọc. Xoay KEK chỉ mã hoá lại các DEK.

```mermaid
flowchart TD
  KMS["KMS giữ KEK"] -->|"gỡ DEK"| APP["Ứng dụng, cache DEK vài phút"]
  DK[("data_keys: DEK đã bọc")] --> APP
  APP -->|"AES-GCM với DEK"| ROW["Dòng: key_id, ciphertext"]
```

### Tìm kiếm bằng blind index
Nonce ngẫu nhiên làm `WHERE phone_enc = ?` không bao giờ khớp. Thêm cột **HMAC** của giá trị đã normalize, khoá riêng; chỉ so bằng, rò rỉ giá trị trùng.

```sql
CREATE TABLE customer (
  id         bigint PRIMARY KEY,
  email_enc  bytea NOT NULL,   -- AES-GCM
  email_bidx char(32) NOT NULL -- HMAC cắt 16 byte
);
CREATE INDEX idx_email_bidx
  ON customer (email_bidx);
-- WHERE email_bidx = :bidx, rồi giải mã
```

### Ghi nhớ
- Bcrypt không lỗi thời, nhưng chỉ dùng 72 byte đầu.
- Pepper nằm trong KMS, không nằm trong DB.
- Khoá không nằm trong `application.yml`.
- Không làm blind index cho cột ít giá trị (giới tính, tỉnh).
### Điểm phỏng vấn
- Vì sao không lưu bằng SHA-256? → Quá nhanh; GPU thử hàng tỉ mật khẩu mỗi giây.
- Salt có cần bí mật? → Không; nó chỉ làm mỗi hash khác nhau.
- Lặp nonce AES-GCM thì sao? → Lộ XOR plaintext, giả mạo được dữ liệu.
### Lỗi thường gặp
- Nonce cố định hoặc sinh bằng `Random` thay vì `SecureRandom`.
- Tin mã hoá đĩa (TDE) chống được SQL injection.
- Giới hạn bcrypt bằng `@Size(max = 72)`: đếm ký tự, không đếm byte.
::::

## 1. Vấn đề

Backup quên trên bucket công khai làm lộ bảng `users`: 2 triệu dòng `md5(password)` không salt, tra ngược 60% trong một buổi chiều. Cột số CCCD lưu plaintext, lộ luôn.

## 2. Ý chính

Bảng dữ liệu sẽ có ngày bị lộ. Mục tiêu: khi đó kẻ tấn công lấy được ít nhất.

### 2.1 Lưu mật khẩu thế nào?

Hệ thống chỉ cần kiểm mật khẩu **đúng hay sai**, nên băm một chiều, không mã hoá.

| Phương án | Vấn đề |
| --- | --- |
| Mã hoá | Khoá nằm trên server, lộ server là lộ hết |
| Hash nhanh (MD5, SHA-256) | **Rainbow table** tra ngược; GPU thử hàng tỉ lần mỗi giây |
| Hash nhanh có salt | Hết rainbow table, vẫn brute force nhanh từng tài khoản |
| **Argon2id, scrypt, bcrypt, PBKDF2** | Chậm có chủ đích, chỉnh được chi phí (~100–500 ms) |

**Salt** (16 byte ngẫu nhiên mỗi bản ghi) nằm sẵn trong chuỗi bcrypt/Argon2id. **Pepper** là secret chung để ở KMS, không ở DB. Bcrypt **không** lỗi thời nhưng chỉ dùng **72 byte đầu**. Hàm chậm không cứu `123456`: vẫn cần rate limit và MFA.

### 2.2 Mã hoá dữ liệu cá nhân ở đâu?

| Mã hoá ở | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Database** (TDE, mã hoá đĩa) | luôn bật, rẻ, chống mất đĩa/snapshot | tưởng nó chống SQL injection: ai SELECT được vẫn đọc plaintext |
| **Ứng dụng** (AES-GCM từng cột) | vài cột nhạy cảm nhất (CCCD, SĐT) | cột cần `LIKE`, sắp xếp, tìm khoảng |
| **Client** (end-to-end) | chat, ghi chú riêng tư | server cần xử lý, tìm kiếm dữ liệu |

### 2.3 AES-GCM, khoá và tìm kiếm

- **AES-GCM** là mã hoá có xác thực: sửa ciphertext thì giải mã báo lỗi. Cặp (khoá, **nonce**) không bao giờ được lặp.
- **AAD** gắn `customer:42:phone`: copy ciphertext sang dòng khác thì bị từ chối.
- **Envelope encryption**: dữ liệu mã hoá bằng **DEK**, DEK được **KEK** trong KMS bọc lại. Xoá DEK của một khách là mọi bản sao trong backup thành rác.
- **Blind index** (cột HMAC của giá trị) cho tìm bằng đẳng thức trên cột đã mã hoá.

::::deep[Blind index: tìm trên dữ liệu đã mã hoá]
Nonce ngẫu nhiên làm `WHERE phone_enc = ?` không bao giờ khớp. Thêm cột `email_bidx` = HMAC-SHA256 (khoá riêng, khác khoá mã hoá) của giá trị đã normalize (`trim`, chữ thường), cắt 16 byte, đánh index. Tìm bằng `WHERE email_bidx = :bidx` rồi giải mã để hiển thị.

| Mặt | Thực tế |
| --- | --- |
| Truy vấn | chỉ so bằng: không `LIKE`, khoảng, sắp xếp |
| Rò rỉ | lộ dòng nào trùng giá trị; không dùng cho cột ít giá trị (giới tính, tỉnh) |
| Giảm rò rỉ | cắt ngắn HMAC để cố tình có va chạm, lọc lại sau khi giải mã |

Lưu ciphertext dạng nhị phân (`bytea`, `VARBINARY`); Base64 to thêm 33%.
::::

## 3. Trong Java

```java
@Bean
PasswordEncoder passwordEncoder() {      // mã hoá mới bằng bcrypt: "{bcrypt}$2a$10$..."
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();  // vẫn kiểm được {pbkdf2}, {argon2}...
}

static byte[] encrypt(SecretKey dek, byte[] plain, byte[] aad) throws Exception {
    byte[] nonce = new byte[12];
    RNG.nextBytes(nonce);                                  // SecureRandom, mới cho MỖI lần
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");    // "AES" trơn là ECB: lộ mẫu, không xác thực
    c.init(Cipher.ENCRYPT_MODE, dek, new GCMParameterSpec(128, nonce));
    c.updateAAD(aad);                                      // "customer:42:phone"
    byte[] ct = c.doFinal(plain);
    return ByteBuffer.allocate(12 + ct.length).put(nonce).put(ct).array();
}
// SĐT 10 ký tự -> blob 38 byte (12 nonce + 10 + 16 tag); sai AAD -> AEADBadTagException
```

Đăng nhập thành công mà `upgradeEncoding(stored)` trả `true` thì băm lại bằng thuật toán mới.

::::deep[Bcrypt: 72 byte và DoS]
- `@Size(max = 72)` đếm **ký tự**, bcrypt đếm **byte**: 72 ký tự có dấu có thể là 216 byte UTF-8. Kiểm `password.getBytes(UTF_8).length <= 72`, hoặc dùng Argon2id. Bản Spring Security mới (vá CVE-2025-22228) cho `BCryptPasswordEncoder` từ chối mật khẩu quá 72 byte.
- Đừng đưa digest SHA-256 **nhị phân** vào bcrypt (byte 0 cắt chuỗi); nếu cần thì Base64 trước.
- Mỗi lần kiểm tốn 100–300 ms CPU có chủ đích, nên endpoint đăng nhập là mục tiêu DoS rẻ: giới hạn độ dài, rate limit theo IP và tài khoản, kiểm trong pool có giới hạn.
::::

## 4. Làm việc với AI

**Giao cho AI:** `AttributeConverter` mã hoá cột, job migration hash cũ, test giải mã sai AAD.

**Tự kiểm:**

- [ ] Mật khẩu dùng `PasswordEncoder`, không SHA-256 tự viết.
- [ ] `Cipher.getInstance("AES/GCM/NoPadding")`, không `"AES"` trơn.
- [ ] Nonce từ `SecureRandom` mỗi lần, không cố định, không `Random`.
- [ ] Khoá đọc từ KMS/secret manager, không từ `application.yml`; ciphertext có `key_id`.

## 5. Bài tập

### Bài 1: Chuyển MD5 cũ sang bcrypt ngay hôm nay

2 triệu tài khoản lưu `md5(password)` không salt. AI đề xuất "băm lại bằng bcrypt khi người dùng đăng nhập". Đủ chưa? Đề xuất cách an toàn ngay hôm nay.

::::deep[Lời giải Bài 1]
Chưa đủ: tài khoản không đăng nhập nằm ở MD5 vô thời hạn.

1. **Job chạy ngay:** mỗi dòng tính `bcrypt(md5_hex)`, lưu tiền tố `{bcrypt-md5}`, xoá MD5. Từ giờ DB lộ thì phải bẻ bcrypt.
2. **Khi đăng nhập:** hash `{bcrypt-md5}` thì kiểm `bcrypt.matches(md5Hex(input), legacy)`; đúng thì băm lại `input` bằng encoder hiện tại.

Có thể đăng ký `{bcrypt-md5}` làm encoder tuỳ chỉnh trong `DelegatingPasswordEncoder` để khỏi viết nhánh riêng.
::::

### Bài 2: Duyệt đoạn mã hoá "AES-256 an toàn"

AI viết: `Cipher c = Cipher.getInstance("AES"); c.init(ENCRYPT_MODE, key); return Base64.getEncoder().encodeToString(c.doFinal(pii));`, `key` đọc từ `application.yml`. Tìm ba lỗi.

::::deep[Lời giải Bài 2]
1. `"AES"` mặc định là **ECB**: giá trị giống nhau cho ciphertext giống nhau, lộ mẫu; không xác thực nên bị sửa vẫn giải mã ra rác. Đổi sang `AES/GCM/NoPadding`, nonce 12 byte, AAD.
2. Khoá trong file cấu hình đi cùng code: dùng KMS và envelope encryption, ciphertext mang `key_id`.
3. Lưu Base64 vào cột văn bản tốn hơn 33%: dùng `bytea`/`VARBINARY`.

Test: mã hoá cùng giá trị hai lần phải ra hai blob khác nhau; giải mã với AAD của dòng khác phải ném `AEADBadTagException`.
::::

## Tóm tắt

- Mật khẩu: băm chậm có salt (Argon2id, bcrypt), không mã hoá, không SHA-256.
- Tiền tố thuật toán cho phép nâng cấp hash dần.
- Dữ liệu cá nhân: AES-GCM ở ứng dụng, nonce không bao giờ lặp, AAD gắn id dòng.
- Khoá ở KMS theo envelope encryption; xoá DEK để "xoá" khỏi backup.
- Blind index: chỉ so bằng, lộ dòng trùng giá trị.

Đọc tiếp: [Phần 3: Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| salt | /sɑːlt/ | giá trị ngẫu nhiên trộn vào mật khẩu | "Each password gets its own random salt." |
| pepper | /ˈpep.ɚ/ | secret chung trộn vào mật khẩu, không lưu trong DB | "The pepper lives in the KMS, not in the database." |
| nonce | /nɑːns/ | số dùng một lần | "Reusing a nonce with AES-GCM is catastrophic." |
| authenticated encryption | /ɔːˈθen.tɪ.keɪ.t̬ɪd ɪnˈkrɪp.ʃən/ | mã hoá có xác thực | "Use authenticated encryption like AES-GCM, never ECB." |
| envelope encryption | /ˈen.və.loʊp ɪnˈkrɪp.ʃən/ | mã hoá phong bì (DEK bọc bởi KEK) | "Envelope encryption lets us rotate the master key cheaply." |
| blind index | /blaɪnd ˈɪn.deks/ | index dạng hash có khoá để tìm trên dữ liệu đã mã hoá | "A blind index supports exact-match lookups only." |
| key rotation | /kiː roʊˈteɪ.ʃən/ | xoay vòng khoá | "Every ciphertext carries a key id so we can rotate keys." |
| rainbow table | /ˈreɪn.boʊ ˈteɪ.bəl/ | bảng tra ngược hash tính sẵn | "Per-user salts make rainbow tables useless." |
| data encryption key | /ˈdeɪ.t̬ə ɪnˈkrɪp.ʃən kiː/ | khoá mã hoá dữ liệu (DEK) | "Each tenant gets its own data encryption key wrapped by the KMS." |
| crypto-shredding | /ˈkrɪp.toʊ ˈʃred.ɪŋ/ | xoá dữ liệu bằng cách xoá khoá | "Crypto-shredding lets us erase a customer's data even from backups." |
