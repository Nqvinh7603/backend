---
title: "Lưu mật khẩu và mã hoá dữ liệu cá nhân: salt, Argon2id, AES-GCM và blind index"
description: "Một file backup bỏ quên làm lộ 2 triệu mật khẩu băm MD5 và cả cột số CCCD. Xem vì sao phải băm bằng hàm chậm, đổi hash cũ thế nào, và cách mã hoá dữ liệu cá nhân bằng AES-GCM mà vẫn tìm được khách theo số điện thoại."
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
Mật khẩu thì băm bằng bcrypt hoặc Argon2id, vì bạn chỉ cần biết đúng hay sai. Số CCCD hay số điện thoại còn phải đọc lại, nên mã hoá bằng AES-GCM ngay trong ứng dụng, mỗi lần một nonce mới, khoá để ở KMS. Muốn tìm theo cột đã mã hoá thì thêm một cột HMAC, và chấp nhận chỉ tìm được đúng nguyên giá trị.
:::

::::sheet
### So sánh các cách lưu mật khẩu
Hệ thống chỉ cần kiểm mật khẩu đúng hay sai, nên băm nó bằng hàm chậm có **salt**, không mã hoá.

| Cách | Vấn đề |
| --- | --- |
| Lưu chữ rõ hoặc mã hoá | Lộ server và khoá là lộ hết |
| SHA-256, MD5 | Có rainbow table, GPU thử hàng tỉ lần mỗi giây |
| SHA-256 có salt | Vẫn nhanh, nên dò được từng tài khoản |
| Argon2id, bcrypt | Cố ý chậm, chỉnh được chi phí |

### Băm mật khẩu bằng Argon2id hoặc bcrypt
OWASP khuyên dùng Argon2id trước, rồi scrypt, bcrypt, PBKDF2. Mỗi mật khẩu có một salt ngẫu nhiên lưu trong chuỗi hash. Một lần kiểm nên mất 100 tới 500 ms.

```mermaid
flowchart TD
  P["Mật khẩu người dùng"] --> K["Argon2id hoặc bcrypt với cost"]
  S["Salt ngẫu nhiên 16 byte"] --> K
  K --> R["Chuỗi lưu: thuật toán, tham số, salt, hash"]
  R --> DB[("users.password_hash")]
```

### Đổi thuật toán băm bằng DelegatingPasswordEncoder
Chuỗi hash có tiền tố như `{bcrypt}...`, nên hash cũ vẫn kiểm được. Khi người dùng đăng nhập đúng thì băm lại bằng cách mới.

```java
@Bean
PasswordEncoder passwordEncoder() {
  // mới: "{bcrypt}$2a$10$..."
  // vẫn kiểm được {pbkdf2}, {scrypt}, {argon2}
  return PasswordEncoderFactories
      .createDelegatingPasswordEncoder();
}
```

### Mã hoá dữ liệu cá nhân bằng AES-GCM
Các cột như số CCCD, số điện thoại được mã hoá trong ứng dụng. Bản mã bị sửa thì giải mã báo lỗi.

- Mỗi lần mã hoá dùng một **nonce** 12 byte mới
- AAD chứa id dòng, nên bản mã chép sang dòng khác không giải mã được
- Giá trị lưu gồm nonce, ciphertext và tag 16 byte
- Lưu kiểu nhị phân (`bytea`), vì Base64 tốn thêm khoảng 33%

### Quản lý khoá bằng envelope encryption
Dữ liệu được mã hoá bằng khoá dữ liệu (**DEK**), còn DEK được bọc bằng khoá chủ (**KEK**) trong KMS. Đổi KEK chỉ phải bọc lại các DEK.

```mermaid
flowchart TD
  KMS["KMS giữ KEK"] -->|"gỡ DEK"| APP["Ứng dụng, cache DEK vài phút"]
  DK[("data_keys: DEK đã bọc")] --> APP
  APP -->|"AES-GCM với DEK"| ROW["Dòng: key_id, ciphertext"]
```

### Tìm trên cột đã mã hoá bằng blind index
Nonce ngẫu nhiên làm `WHERE phone_enc = ?` không bao giờ khớp. Hãy thêm cột HMAC của giá trị đã chuẩn hoá, dùng khoá riêng. Cột này chỉ so bằng được, và để lộ dòng trùng giá trị.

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
- Bcrypt vẫn dùng tốt, nhưng chỉ tính 72 byte đầu.
- Pepper nằm trong KMS, không nằm trong database.
- Không để khoá trong `application.yml`.
- Không làm blind index cho cột ít giá trị như giới tính, tỉnh thành.
### Điểm phỏng vấn
- Vì sao không băm mật khẩu bằng SHA-256? → Nó quá nhanh, GPU thử được hàng tỉ mật khẩu mỗi giây.
- Salt có cần giữ bí mật không? → Không, salt chỉ làm các hash khác nhau.
- Lặp nonce trong AES-GCM thì sao? → Lộ XOR của các plaintext và dữ liệu bị giả mạo được.
### Lỗi thường gặp
- Dùng nonce cố định, hoặc sinh bằng `Random` thay vì `SecureRandom`.
- Tin rằng mã hoá ổ đĩa (TDE) chống được SQL injection.
- Giới hạn bcrypt bằng `@Size(max = 72)`, vốn đếm ký tự chứ không đếm byte.
::::

Ai đó để quên một file backup trên bucket công khai. Trong đó có bảng `users` với 2 triệu dòng, mật khẩu lưu bằng `md5(password)`, và người nhặt được chỉ mất một buổi chiều để tra ngược 60% số đó ra chữ. Cột số CCCD không mã hoá nên đọc được ngay. Vì vậy phải lưu sao cho người lấy được bảng cũng không đọc được mật khẩu và số CCCD.

## Băm mật khẩu bằng bcrypt hoặc Argon2id thay cho MD5

**Băm mật khẩu bằng hàm cố tình chậm như bcrypt hoặc Argon2id, để người dò chỉ thử được rất ít mật khẩu mỗi giây.**

| Cách lưu | Người có bảng dữ liệu làm được gì |
| --- | --- |
| MD5 | Tra ngược bằng rainbow table, bảng băm sẵn hàng tỉ mật khẩu hay gặp |
| MD5 hay SHA-256 thêm salt, chuỗi ngẫu nhiên riêng mỗi người | Rainbow table hết dùng được, nhưng GPU vẫn thử hàng tỉ lần mỗi giây trên từng tài khoản |
| bcrypt, Argon2id | Mỗi lần thử mất khoảng 100 tới 500 ms, tuỳ bạn chỉnh. Salt nằm sẵn trong chuỗi kết quả |

Trong code dưới, nửa trên là phần mật khẩu của Spring Security, nửa dưới mã hoá số CCCD cho mục sau:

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

- Dự án mới chọn Argon2id trước, theo OWASP. Đang chạy bcrypt thì chưa cần vội đổi.
- bcrypt chỉ dùng 72 byte đầu, `BCryptPasswordEncoder` bản mới từ chối mật khẩu dài hơn. Chữ có dấu tốn 2 tới 3 byte, nên kiểm `password.getBytes(UTF_8).length` thay cho `@Size(max = 72)`.
- Hàm chậm cũng tốn CPU của server, nên giới hạn số lần đăng nhập. Mật khẩu `123456` thì băm kiểu gì cũng bị đoán ra.

`DelegatingPasswordEncoder` ghi tên thuật toán ở đầu chuỗi, `{bcrypt}...`, nên vẫn kiểm được hash cũ. Khi người dùng đăng nhập đúng mà `upgradeEncoding(stored)` trả `true`, hãy băm lại mật khẩu bằng cách mới rồi lưu.

## Mã hoá số CCCD bằng AES-GCM trong ứng dụng

**Số CCCD còn phải đọc lại nên phải mã hoá thay vì băm, và mã hoá ngay trong ứng dụng trước khi ghi xuống.**

Mã hoá ổ đĩa của database (TDE) rẻ và nên bật, nhưng chỉ bảo vệ khi mất ổ đĩa hay snapshot. Ai chạy được `SELECT`, SQL injection hay file dump vẫn thấy chữ rõ. Vì vậy vài cột nhạy cảm nhất cần mã hoá trong ứng dụng.

```mermaid
flowchart LR
  P["Mật khẩu"] --> H["Hàm băm chậm + salt"] --> DB[("password_hash")]
  D["Số CCCD, SĐT"] --> G["AES-GCM với DEK"] --> DB2[("ciphertext + key_id")]
  K["KMS giữ KEK"] -->|"bọc DEK"| G
```

Ba điều phải đúng trong hàm `encrypt`:

- Ghi đủ `AES/GCM/NoPadding`. Chỉ ghi `"AES"` thì Java dùng ECB, hai giá trị giống nhau ra cùng một bản mã.
- Nonce, chuỗi ngẫu nhiên 12 byte, phải mới ở mỗi lần mã hoá. Lặp lại với cùng khoá là người ta suy ra được nội dung và làm giả được dữ liệu.
- AAD, ví dụ `customer:42:phone`, buộc bản mã vào dòng của khách 42. Chép sang dòng khác thì giải mã báo lỗi.

## Quản lý khoá mã hoá bằng KMS và envelope encryption

**Khoá để trong `application.yml` sẽ theo code vào Git. Hãy để KMS giữ khoá chủ và chỉ lưu khoá dữ liệu đã được bọc.**

Khoá chủ (KEK) không bao giờ ra khỏi KMS. Dữ liệu được mã hoá bằng khoá khác (DEK), và database chỉ giữ DEK đã được KEK bọc. Cách này gọi là envelope encryption.

- Đổi khoá chủ chỉ phải bọc lại các DEK, không động tới hàng triệu dòng.
- Mỗi khách một DEK thì khi họ yêu cầu xoá dữ liệu, huỷ DEK là bản sao trong backup cũng hết đọc được. DEK đã bọc phải lưu tách khỏi backup đó, vì ai có nó và dùng được KEK thì vẫn giải mã được.
- Ghi `key_id` cạnh mỗi bản mã để biết nó dùng khoá nào.

## Tìm theo số điện thoại đã mã hoá bằng blind index

**Muốn tìm theo giá trị đã mã hoá thì lưu thêm một cột HMAC của giá trị đó và đánh index. Cột này gọi là blind index.**

Nonce mỗi lần một khác nên cùng một số ra những bản mã khác nhau, và `WHERE phone_enc = ?` không bao giờ khớp. Cột `phone_bidx` chứa HMAC của số đã chuẩn hoá, dùng khoá riêng.

- Chỉ tìm được đúng nguyên giá trị, không `LIKE`, không sắp xếp.
- Để lộ dòng nào trùng giá trị với dòng nào, nên đừng dùng cho cột ít giá trị như giới tính hay tỉnh thành.

## Bài tập

### Bài 1: Chuyển hash MD5 cũ sang bcrypt

2 triệu tài khoản đang lưu `md5(password)` không salt. AI đề xuất "băm lại bằng bcrypt khi người dùng đăng nhập". Như vậy đủ chưa? Nếu chưa, hôm nay bạn làm được gì?

::::deep[Lời giải Bài 1]
Chưa đủ. Người không quay lại đăng nhập thì mật khẩu của họ nằm ở MD5 mãi.

Chạy một job ngay hôm nay: với mỗi dòng, tính `bcrypt(md5_hex)`, lưu kèm tiền tố `{bcrypt-md5}` và xoá MD5. Từ lúc này có lộ database thì người ta cũng phải bẻ bcrypt.

Khi có người đăng nhập mà hash của họ là `{bcrypt-md5}`, kiểm `bcrypt.matches(md5Hex(input), legacy)`, đúng thì băm lại `input` bằng encoder hiện tại. Có thể đăng ký `{bcrypt-md5}` làm một encoder tự viết trong `DelegatingPasswordEncoder`, khỏi thêm nhánh `if` ở chỗ đăng nhập.
::::

### Bài 2: Tìm lỗi trong đoạn code mã hoá AES-256

AI viết: `Cipher c = Cipher.getInstance("AES"); c.init(ENCRYPT_MODE, key); return Base64.getEncoder().encodeToString(c.doFinal(pii));`, với `key` đọc từ `application.yml`. Tìm ba lỗi, và nghĩ ra test bắt được lỗi nặng nhất.

::::deep[Lời giải Bài 2]
Nặng nhất là `"AES"` trơn, tức là ECB. Giá trị giống nhau ra bản mã giống nhau, và bản mã bị sửa thì không ai phát hiện chắc chắn được. Đổi sang `AES/GCM/NoPadding` với nonce 12 byte và AAD.

Khoá nằm trong file cấu hình, đi cùng code. Chuyển sang KMS với envelope encryption, bản mã mang theo `key_id`.

Lưu Base64 vào cột chữ tốn thêm khoảng 33% dung lượng. Dùng `bytea` hoặc `VARBINARY`.

Test: mã hoá cùng một giá trị hai lần phải ra hai kết quả khác nhau, và giải mã với AAD của dòng khác phải ném `AEADBadTagException`.
::::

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
