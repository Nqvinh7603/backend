---
title: "Encoding, hash, mã hoá và chữ ký: chọn đúng công cụ mật mã cho backend"
description: "Encoding, hashing, encryption, MAC và chữ ký số mỗi cái trả lời câu hỏi gì, HMAC hay chữ ký số cho API, đối xứng hay bất đối xứng, TLS bảo vệ được gì và quản lý secret cho backend."
date: 2026-11-18
area: security
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [hashing, encryption, hmac, digital-signature, tls]
---

> Cụm bài **Bảo mật backend**: **1. Encoding, hash, mã hoá và chữ ký** · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  Q{"Muốn đảm bảo gì?"} -->|"hệ khác đọc được"| E["Encoding"]
  Q -->|"không bị sửa, khi không có kẻ tấn công"| H["Hash"]
  Q -->|"đúng bên giữ secret gửi"| M["HMAC"]
  Q -->|"nhiều bên kiểm, chống chối bỏ"| S["Chữ ký số"]
  Q -->|"người ngoài không đọc được"| C["Encryption"]
```

- Encoding (Base64) chỉ đổi định dạng, ai cũng đảo ngược được.
- Hash thuần chỉ chứng minh toàn vẹn khi **không có kẻ tấn công**; MD5, SHA-1 đã bị phá.
- HMAC: toàn vẹn + nguồn gốc với secret chung. Chữ ký số: một bên ký, nhiều bên kiểm, chống chối bỏ.
- AES phải đi với AEAD: `AES/GCM/NoPadding`, không bao giờ `Cipher.getInstance("AES")` (ra ECB).
- TLS bảo vệ từng chặng; tắt kiểm chứng chỉ là tắt TLS.

**Đọc tiếp nếu:** bạn từng nghe "mật khẩu mã hoá bằng MD5" hay "JWT được mã hoá nên an toàn".
:::

::::sheet
### Bốn câu hỏi, bốn công cụ
Hỏi "mình muốn đảm bảo điều gì?": mỗi câu trả lời ứng với một công cụ. **Encoding** như Base64 chỉ đổi định dạng, ai cũng đảo ngược được.

| Muốn đảm bảo | Công cụ |
| --- | --- |
| Hệ thống khác đọc được | Encoding (Base64) |
| Không bị sửa (khi không có kẻ tấn công) | Hash (SHA-256) |
| Không bị sửa + đúng người gửi | MAC hoặc chữ ký số |
| Người ngoài không đọc được | Encryption (AES-GCM) |

### Hash và HMAC
**Hash** là dấu vân tay độ dài cố định, một chiều; kẻ sửa dữ liệu cũng tính lại được hash. **HMAC** là hash có khoá: không có secret thì không ký đúng được.

```java
Mac mac = Mac.getInstance("HmacSHA512");
mac.init(new SecretKeySpec(key, "HmacSHA512"));
byte[] sig = mac.doFinal(data);
// so sánh thời gian hằng
MessageDigest.isEqual(expected, given);
```

### HMAC hay chữ ký số
**Chữ ký số** dùng cặp khoá: chỉ bên ký giữ khoá bí mật, ai có khoá công khai cũng kiểm được, nên chống được chối bỏ.

| | HMAC | Chữ ký số |
| --- | --- | --- |
| Khoá | secret chung | cặp khoá |
| Chống chối bỏ | không | có |
| Hợp với | merchant, webhook | JWKS, hoá đơn điện tử |

### Mã hoá đối xứng và bất đối xứng
Khác nhau ở **phân phối khoá** và tốc độ, không ở độ an toàn. AES-256 không yếu hơn RSA-3072.

- Đối xứng (AES): một khoá, rất nhanh, cho dữ liệu
- Bất đối xứng (RSA, ECC): cặp khoá, để trao khoá và ký
- Luôn dùng mode AEAD: `AES/GCM/NoPadding`
- `Cipher.getInstance("AES")` ra ECB, lộ mẫu

### TLS và secret
TLS dùng chứng chỉ để biết đầu kia là ai, **ECDHE** thoả thuận session key, rồi AES-GCM mã hoá. Nó chỉ bảo vệ **từng chặng**.

```mermaid
flowchart TD
  A["ClientHello + khoá ECDHE tạm"] --> B["Server: chứng chỉ + chữ ký"]
  B --> C["Client kiểm CA, tên miền, hạn"]
  C --> D["Hai bên tính khoá phiên"]
  D --> E["Dữ liệu mã hoá AES-GCM"]
```

### Ghi nhớ
- MD5, SHA-1 đã bị phá, chỉ dùng khi không có kẻ tấn công.
- Payload JWT chỉ Base64url, ai cũng đọc được.
- Secret lọt vào Git: xoay trước, dọn lịch sử sau.
- Mỗi ciphertext, token mang `key_id` để xoay khoá.
### Điểm phỏng vấn
- Encoding, hash, encryption khác gì? → Đổi định dạng, vân tay một chiều, giữ bí mật bằng khoá.
- Vì sao không `sha256(secret + message)`? → Bị length extension, phải dùng HMAC.
- Có HTTPS sao vẫn ký request thanh toán? → Request đi qua trình duyệt, khách sửa được.
### Lỗi thường gặp
- So chữ ký bằng `String.equals`, lộ thông tin qua thời gian phản hồi.
- Tắt kiểm tra chứng chỉ "cho chạy được": thực chất là tắt TLS.
- Nói chữ ký số là "mã hoá hash bằng khoá bí mật".
::::

## 1. Vấn đề

Request thanh toán từ merchant đi qua trình duyệt khách. Dev ký bằng `sha256(secret + payload)`. Kẻ tấn công nối thêm `&amount=1` mà không cần secret: đơn 2.000.000 đ chỉ thu 1 đ.

## 2. Ý chính

Hỏi "mình muốn đảm bảo điều gì?". Mỗi câu trả lời ứng với một công cụ:

| Muốn biết | Công cụ | Khoá | Đảo ngược |
| --- | --- | --- | --- |
| Hệ khác đọc được không | **Encoding** (Base64, URL encoding) | Không | Ai cũng làm được |
| Có bị đổi không (khi không có kẻ tấn công) | **Hash** (SHA-256) | Không | Không |
| Bị sửa không **và** đúng bên giữ secret gửi | **MAC** (HMAC-SHA256) | Secret chung | Không |
| Như trên, người kiểm không giả được | **Chữ ký số** (Ed25519, ECDSA, RSA-PSS) | Cặp khoá | Không |
| Người ngoài đọc được không | **Encryption** (AES-GCM, ChaCha20-Poly1305) | Có | Với ai giữ khoá |

- **Base64 không phải mã hoá.** `Authorization: Basic` chứa nguyên `username:password`; payload JWT đọc được trên jwt.io.
- **Hash**: kẻ sửa được dữ liệu cũng tính lại được hash, nên hash thuần chỉ chống lỗi ngẫu nhiên. MD5, SHA-1 tạo va chạm được: chỉ dùng cho checksum, ETag.
- **Đối xứng và bất đối xứng** khác nhau ở **phân phối khoá**, không ở độ an toàn: AES-256 không yếu hơn RSA-3072. TLS dùng lai: ECDHE thoả thuận session key, AES-GCM mã hoá dữ liệu.
- **TLS** bảo vệ **từng chặng**, không phủ dữ liệu đi qua trình duyệt người dùng. Nên request thanh toán vẫn cần HMAC dù có HTTPS.

### 2.1 HMAC hay chữ ký số?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **HMAC** | tích hợp một-một: merchant với cổng thanh toán, webhook | nhiều bên chỉ cần kiểm, không được phát |
| **Chữ ký số** | một bên phát, nhiều bên kiểm: JWKS, hoá đơn điện tử, cần chống chối bỏ | hai bên tin nhau, cần nhanh và đơn giản |

HMAC không chống chối bỏ: bên nhận cũng tạo được chữ ký "của" bên gửi.

## 3. Trong Java

```java
static boolean verifyHmac(byte[] key, String data, String sigHex) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA512");                // không tự ghép sha256(secret + message)
    mac.init(new SecretKeySpec(key, "HmacSHA512"));
    byte[] expected = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    byte[] given;
    try { given = HexFormat.of().parseHex(sigHex); } catch (IllegalArgumentException e) { return false; }
    return MessageDigest.isEqual(expected, given);          // thời gian hằng, không String.equals
}
// payload gốc -> true; payload đã sửa amount -> false

KeyPair kp = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();   // JDK 15+
Signature signer = Signature.getInstance("Ed25519");
signer.initSign(kp.getPrivate());
signer.update(payload.getBytes(StandardCharsets.UTF_8));
byte[] sig = signer.sign();                                  // 64 byte; ai có khoá công khai cũng kiểm được
```

Mã hoá: luôn ghi rõ `"AES/GCM/NoPadding"`; `"AES"` trơn là ECB. Ngôn ngữ khác: Go `hmac.Equal`; Node.js `crypto.timingSafeEqual`.

::::deep[Vì sao sha256(secret + message) sai, và TLS bắt tay ra sao]
- **Length extension**: SHA-256 có cấu trúc Merkle–Damgård. Biết `sha256(secret || message)` và độ dài secret là tính được `sha256(secret || message || padding || phần_thêm)` không cần secret. HMAC (hash hai lớp với khoá) được thiết kế để chặn đúng điều này.
- **`String.equals`** dừng ở byte khác đầu tiên: đo thời gian phản hồi là đoán được chữ ký từng byte.
- **Chữ ký số không phải "mã hoá hash bằng khoá bí mật"**: chỉ đúng với RSA sách giáo khoa; ECDSA và Ed25519 không có phép mã hoá nào.
- **TLS 1.3**: client gửi khoá ECDHE tạm; server trả khoá ECDHE, **chứng chỉ** (khoá công khai được CA ký) và chữ ký chứng minh giữ khoá bí mật; client kiểm chuỗi CA, tên miền, hạn; hai bên tính cùng khoá phiên. Một vòng đi về.
- **Tắt kiểm chứng chỉ** (`TrustManager` chấp nhận mọi thứ, `HostnameVerifier` trả `true`) vẫn mã hoá, nhưng ai đứng giữa cũng giả được server. Sửa đúng: CA nội bộ vào truststore riêng (Spring Boot SSL bundles).
::::

## 4. Làm việc với AI

**Giao cho AI:** code ký và kiểm webhook, cấu hình truststore, quét secret trong CI.

**Tự kiểm:**

- [ ] Không `Base64` trên mật khẩu, số thẻ như thể đã "bảo vệ".
- [ ] Ký bằng `Mac.getInstance("Hmac...")`, không tự ghép hash với secret.
- [ ] So chữ ký bằng `MessageDigest.isEqual`, không `equals`.
- [ ] Không có `X509TrustManager` rỗng hay `HostnameVerifier` luôn `true`.
- [ ] Secret nạp từ ngoài code, có `key_id` để xoay.

## 5. Bài tập

### Bài 1: Chọn công cụ

Chọn encoding, hash, MAC, chữ ký số, encryption hay hàm băm mật khẩu: (a) lưu mật khẩu; (b) gửi ảnh trong JSON; (c) kiểm webhook đúng do đối tác gửi; (d) lưu số CCCD, thỉnh thoảng hiển thị lại; (e) access token cho 30 service nội bộ kiểm; (f) dedupe file upload.

::::deep[Lời giải Bài 1]
- **(a)** Argon2id/bcrypt: chậm, có salt, không đảo ngược.
- **(b)** Base64: chỉ là định dạng.
- **(c)** HMAC với secret riêng cho đối tác, so thời gian hằng, kèm timestamp chống phát lại.
- **(d)** AES-GCM ở ứng dụng với envelope encryption; cần tìm thì thêm blind index.
- **(e)** Chữ ký số (ES256/EdDSA) qua JWKS: 30 service chỉ giữ khoá công khai, không ai giả được token.
- **(f)** SHA-256 của nội dung.
::::

### Bài 2: Duyệt "đã ký request bằng SHA-256"

AI viết `String sig = sha256Hex(secret + query); if (sig.equals(request.getParameter("sig"))) accept();` và ghi "request đã được ký, chống giả mạo". Tìm hai lỗi và nêu test.

::::deep[Lời giải Bài 2]
- `sha256(secret + query)` bị length extension: kẻ tấn công nối thêm tham số mà vẫn tính ra chữ ký hợp lệ. Dùng `HmacSHA256`.
- `equals` không thời gian hằng. Dùng `MessageDigest.isEqual` trên byte đã parse.
- Test: payload gốc qua; payload đổi `amount` bị từ chối; chữ ký sai một byte cuối bị từ chối; chuỗi hex hỏng trả `false`, không ném lỗi.
::::

## Tóm tắt

- Base64 không bảo vệ gì; hash thuần không chống kẻ tấn công.
- HMAC cho hai bên chung secret; chữ ký số cho một bên ký, nhiều bên kiểm.
- Luôn `AES/GCM/NoPadding`, không để mặc định ECB.
- Không tự ghép `sha256(secret + message)`; so chữ ký thời gian hằng.
- TLS chỉ phủ từng chặng; tắt kiểm chứng chỉ là tắt TLS.

Đọc tiếp: [Phần 2: Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| encoding | /ɪnˈkoʊ.dɪŋ/ | mã hoá định dạng (không bảo mật) | "Base64 is an encoding, not encryption, so anyone can reverse it." |
| hash function | /hæʃ ˈfʌŋk.ʃən/ | hàm băm | "A cryptographic hash function is one-way and collision-resistant." |
| collision | /kəˈlɪʒ.ən/ | va chạm | "MD5 is broken because collisions can be found in seconds." |
| ciphertext | /ˈsaɪ.fɚ.tekst/ | bản mã | "We store the ciphertext as bytes, not as a Base64 string." |
| symmetric key | /sɪˈmet.rɪk kiː/ | khoá đối xứng | "Symmetric keys are fast but both sides must share the secret." |
| message authentication code | /ˈmes.ɪdʒ ɔːˌθen.tɪˈkeɪ.ʃən koʊd/ | mã xác thực thông điệp | "An HMAC proves integrity and authenticity with a shared secret." |
| digital signature | /ˈdɪdʒ.ɪ.təl ˈsɪɡ.nə.tʃɚ/ | chữ ký số | "A digital signature also gives you non-repudiation." |
| non-repudiation | /ˌnɑːn.rɪˌpjuː.diˈeɪ.ʃən/ | chống chối bỏ | "HMAC can't give non-repudiation because both sides hold the key." |
| certificate chain | /sɚˈtɪf.ə.kət tʃeɪn/ | chuỗi chứng chỉ | "The client validates the certificate chain up to a trusted root." |
| length extension attack | /leŋθ ɪkˈsten.ʃən əˈtæk/ | tấn công kéo dài độ dài | "Never build a MAC as hash of secret plus message; that's open to length extension." |
| constant-time comparison | /ˈkɑːn.stənt taɪm kəmˈper.ə.sən/ | so sánh thời gian hằng | "We compare signatures in constant time to avoid timing leaks." |
| secret manager | /ˈsiː.krət ˈmæn.ɪ.dʒɚ/ | kho quản lý secret | "Secrets are loaded from a secret manager, never committed to Git." |
