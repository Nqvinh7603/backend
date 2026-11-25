---
title: "Encoding, hash, mã hoá và chữ ký: chọn đúng công cụ mật mã cho backend"
description: "Encoding, hashing, encryption, MAC và chữ ký số mỗi cái trả lời câu hỏi gì, HMAC hay chữ ký số cho API, đối xứng hay bất đối xứng, TLS bảo vệ được gì và quản lý secret cho backend."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [hashing, encryption, hmac, digital-signature, tls]
---

> Cụm bài **Bảo mật backend**: **1. Encoding, hash, mã hoá và chữ ký** · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

Nhiều lỗ hổng bắt đầu từ một câu sai thuật ngữ: "mật khẩu mã hoá bằng MD5", "JWT được mã hoá nên an toàn", "số điện thoại lưu Base64 rồi". Bài này giúp chọn đúng công cụ, biết TLS phủ tới đâu và giữ secret ra sao. Code chỉ dùng JDK 21 và đã chạy thử.

:::summary
- Encoding (Base64) chỉ đổi định dạng, ai cũng đảo ngược được.
- Hash thuần chỉ chứng minh toàn vẹn khi **không có kẻ tấn công**; MD5, SHA-1 đã bị phá.
- HMAC: toàn vẹn + nguồn gốc với secret chung. Chữ ký số: một bên ký, nhiều bên kiểm, chống chối bỏ.
- Đối xứng và bất đối xứng khác nhau ở **phân phối khoá**, không ở độ an toàn; TLS dùng cả hai.
- AES phải đi với AEAD: `AES/GCM/NoPadding`, không bao giờ `Cipher.getInstance("AES")` (ra ECB).
- TLS bảo vệ từng chặng; tắt kiểm chứng chỉ là tắt TLS.
- Bẫy số 1: tự ghép `sha256(secret + message)` thay HMAC và so chữ ký bằng `String.equals`.

**Hình dung:** encoding là đổi tên quả, hash là vân tay, MAC là con dấu chung, chữ ký số là chữ ký tay ai cũng đối chiếu được, encryption là két sắt.
:::

::::sheet
### Bốn câu hỏi, bốn công cụ
Hỏi "mình muốn đảm bảo điều gì?": mỗi câu trả lời ứng với một công cụ. **Encoding** như Base64 chỉ đổi định dạng, ai cũng đảo ngược được.

| Muốn đảm bảo | Công cụ |
| --- | --- |
| Hệ thống khác đọc được | Encoding (Base64) |
| Không bị sửa, không đối thủ | Hash (SHA-256) |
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
TLS dùng chứng chỉ để biết đầu kia là ai, **ECDHE** thoả thuận khoá phiên, rồi AES-GCM mã hoá. Nó chỉ bảo vệ **từng chặng**.

```mermaid
flowchart TD
  A["ClientHello + khoá ECDHE tạm"] --> B["Server: chứng chỉ + chữ ký"]
  B --> C["Client kiểm CA, tên miền, hạn"]
  C --> D["Hai bên tính khoá phiên"]
  D --> E["Dữ liệu mã hoá AES-GCM"]
```

### Ghi nhớ
- MD5, SHA-1 đã bị phá, chỉ dùng khi không có đối thủ.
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

## 1. Bốn câu hỏi, bốn công cụ

**Ý chính:** hỏi "mình muốn đảm bảo điều gì?"; mỗi câu trả lời ứng với một công cụ.

| Muốn biết | Công cụ | Khoá | Đảo ngược |
| --- | --- | --- | --- |
| Hệ thống khác đọc được không | Encoding (Base64, URL encoding, JSON, serialization) | Không | Ai cũng làm được |
| Có bị thay đổi không (không đối thủ) | Hash (SHA-256, BLAKE2) | Không | Không |
| Bị sửa không **và** đúng bên giữ secret gửi | MAC (HMAC-SHA256/512) | Khoá đối xứng | Không |
| Như trên, người kiểm không giả được chữ ký | Chữ ký số (Ed25519, ECDSA, RSA-PSS) | Cặp khoá | Không |
| Người ngoài đọc được không | Encryption (AES-GCM, ChaCha20-Poly1305; RSA/ECDH để trao khoá) | Có | Với ai giữ khoá |

### 1.1. Encoding: đổi định dạng, không bảo vệ gì

**Ý chính:** encoding không có khoá; ai biết thuật toán (tức là ai cũng biết) đều đảo ngược được.

:::pitfall[Base64 không phải mã hoá: payload JWT và header Basic auth ai cũng đọc được]{level=junior}
`base64 -d` giải ngược trong một lệnh. `Authorization: Basic ...` chứa nguyên `username:password`; payload JWT đọc được trên jwt.io. Không đặt dữ liệu nhạy cảm vào payload JWT, Basic auth chỉ dùng trên TLS.
:::

### 1.2. Hash: dấu vân tay có độ dài cố định

**Ý chính:** hash một chiều, độ dài cố định (SHA-256 luôn 32 byte); kẻ sửa được dữ liệu cũng tính lại được hash.

Hash thuần hợp với: checksum công bố qua kênh tin cậy, dedupe theo nội dung, hash index, khoá cache.

:::pitfall[MD5 và SHA-1 không phải "checksum mạnh"]{level=mid}
Chỉ dùng cho checksum **không có đối thủ** (file hỏng khi copy, khoá phân vùng, ETag). Chỗ có người cố làm giả thì dùng SHA-256 hoặc SHA-3/BLAKE2. Mật khẩu thì SHA-256 cũng sai công cụ ([phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

::::deep[Encoding, ba tính chất của hash mật mã và vì sao MD5, SHA-1 hỏng]
- Encoding giống một loại quả có ba cái tên ở ba vùng: tên đổi, quả vẫn vậy. Ví dụ: Base64 để nhét byte vào JSON hay header, URL encoding cho ký tự đặc biệt trong query string, serialization để biến object thành byte và ngược lại.
- Code review thấy `Base64.getEncoder()` gọi trên mật khẩu hay số thẻ là dấu hiệu đỏ. Lý do không đặt dữ liệu nhạy cảm vào JWT: người ta tưởng "đã encode" là an toàn; payload JWT **thông thường** đọc được.
- SHA-256 ra 32 byte dù đầu vào là một ký tự hay 1 MB (đã chạy thử). Hash không khoá chỉ chống lỗi ngẫu nhiên.
- **Một chiều** (preimage resistance): có digest thì không tìm được đầu vào.
- **Khó tìm đầu vào thứ hai** (second-preimage resistance) cho cùng digest với một đầu vào đã biết.
- **Chống va chạm** (collision resistance): không tìm được hai đầu vào bất kỳ cùng digest.

Va chạm luôn tồn tại về toán (vô hạn đầu vào, hữu hạn đầu ra); điều quan trọng là **không ai tìm được** trong thời gian thực tế. MD5 và SHA-1 đã mất tính chất này: va chạm MD5 tạo được trong vài giây, và năm 2017 nhóm SHAttered công bố hai file PDF khác nhau cùng SHA-1.

Một số tài liệu xếp MD5, SHA-1 vào nhóm "strong checksum". Chỗ có người cố làm giả gồm chữ ký, chứng chỉ, gói phần mềm, mật khẩu; Git đang chuyển dần sang SHA-256 vì lý do này.
::::

### 1.3. Encryption: giữ bí mật, đảo ngược được với ai có khoá

**Ý chính:** đối xứng dùng cho dữ liệu, bất đối xứng dùng để trao khoá và ký.

| | Đối xứng (AES, ChaCha20) | Bất đối xứng (RSA, đường cong elliptic) |
| --- | --- | --- |
| Khoá | Một khoá mã hoá và giải mã | Khoá công khai và khoá bí mật |
| Tốc độ | Vài GB/s (AES-NI) | Chậm hơn hàng trăm tới hàng nghìn lần |

:::tradeoff[Đối xứng hay bất đối xứng: khác nhau ở cách phân phối khoá, không phải "cái nào an toàn hơn"]{level=mid}
AES-256 không yếu hơn RSA-3072. Khác biệt thật là **phân phối khoá**: đối xứng đòi hai bên cùng giữ secret; bất đối xứng công khai được khoá mã hoá hoặc khoá kiểm chữ ký. Nên TLS dùng **lai**: ECDHE thoả thuận khoá phiên, AES-GCM mã hoá dữ liệu.
:::

Ngoài thuật toán còn **mode**: dùng AEAD (AES-GCM, ChaCha20-Poly1305), vừa giấu nội dung vừa phát hiện bị sửa. `Cipher.getInstance("AES")` mặc định là `AES/ECB/PKCS5Padding`, nên luôn ghi rõ `AES/GCM/NoPadding`.

::::deep[Đối xứng, bất đối xứng và mode mã hoá]
- Encryption biến plaintext thành ciphertext (bản mã) bằng khoá; chỉ ai có khoá giải mã mới đọc lại được. Bất đối xứng không dùng cho dữ liệu lớn.
- Hay gặp câu đối xứng "nhanh nhưng kém an toàn": vế tốc độ đúng, vế an toàn sai; độ an toàn phụ thuộc độ dài khoá và cách dùng. Đối xứng: trao secret qua kênh an toàn, mỗi cặp một khoá.
- TLS có thể mã hoá dữ liệu bằng AES-GCM hoặc ChaCha20-Poly1305. Cùng một bên mã hoá và giải mã (cột trong DB): đối xứng. Hai bên không chia sẻ được secret: bất đối xứng.
- "Dùng AES-256" mới là nửa câu trả lời. ECB lộ mẫu (khối giống nhau cho ciphertext giống nhau), CBC không kèm MAC dễ bị padding oracle.
::::

### 1.4. MAC và chữ ký số: toàn vẹn cộng xác thực nguồn gốc

**Ý chính:** hai bên chung secret thì HMAC; một bên ký, nhiều bên kiểm thì chữ ký số.

Case study: request thanh toán từ merchant đi qua trình duyệt khách (sửa được URL), nên HTTPS không đủ; hash thuần cũng thiếu vì kẻ sửa `amount` tự tính lại hash. Lời giải: request kèm `HMAC-SHA512(payload, secret)` ([cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay)).

```java
static String hmacHex(byte[] key, String data) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA512");
    mac.init(new SecretKeySpec(key, "HmacSHA512"));
    return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
}

static boolean verifyHmac(byte[] key, String data, String sigHex) throws Exception {
    byte[] expected = HexFormat.of().parseHex(hmacHex(key, data));
    byte[] given;
    try { given = HexFormat.of().parseHex(sigHex); } catch (IllegalArgumentException e) { return false; }
    return MessageDigest.isEqual(expected, given);   // so sánh thời gian hằng
}
// payload gốc -> true, payload đã sửa amount -> false (đã chạy thử)
```

:::pitfall[Tự ghép `sha256(secret + message)` thay cho HMAC]{level=senior}
Biết `sha256(secret || message)` và độ dài secret là tính được `sha256(secret || message || padding || phần_thêm)` không cần secret (length extension): kẻ tấn công nối `&amount=1`. Dùng `Mac.getInstance("HmacSHA256")`.

So chữ ký bằng `MessageDigest.isEqual`, không bằng `String.equals` (lộ thông tin qua thời gian phản hồi).
:::

**Chữ ký số**: bên ký giữ khoá bí mật, ai có khoá công khai cũng kiểm được.

```java
KeyPair kp = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
Signature signer = Signature.getInstance("Ed25519");
signer.initSign(kp.getPrivate());
signer.update(payload.getBytes(StandardCharsets.UTF_8));
byte[] sig = signer.sign();                       // 64 byte

Signature verifier = Signature.getInstance("Ed25519");
verifier.initVerify(kp.getPublic());
verifier.update(payload.getBytes(StandardCharsets.UTF_8));
boolean ok = verifier.verify(sig);                // true (đã chạy thử)
```

:::tradeoff[HMAC hay chữ ký số cho API giữa hai bên]{level=senior}
| | HMAC | Chữ ký số |
| --- | --- | --- |
| Khoá | Secret chung | Cặp khoá, khoá công khai phát tự do |
| Chống chối bỏ | Không | Có |
| Hợp với | Merchant với cổng thanh toán, webhook | JWKS của identity provider, hoá đơn điện tử |

Một bên phát hành, nhiều bên kiểm: chữ ký số. Hai bên tin nhau và cần nhanh: HMAC.
:::

::::deep[HMAC, length extension, chữ ký số không phải "mã hoá hash" và bảng so sánh đã sửa]
- Request thanh toán không có gì bí mật nhưng cần **toàn vẹn** và **xác thực nguồn gốc**; mã hoá thì thừa. Không có secret thì không tạo được chữ ký đúng cho payload đã sửa. Chi tiết ký URL kiểu VNPay ở [bài tích hợp cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay).
- SHA-256 và SHA-512 có cấu trúc Merkle–Damgård, nên bị kéo dài độ dài; HMAC (hash hai lớp với khoá) được thiết kế để chặn đúng điều này, đừng tự chế. `String.equals` dừng ở byte khác đầu tiên.
- So sánh HMAC và chữ ký số đầy đủ:

| | HMAC | Chữ ký số |
| --- | --- | --- |
| Khoá | Hai bên chung một secret | Chỉ bên ký giữ khoá bí mật; khoá công khai phát cho bao nhiêu bên cũng được |
| Chống chối bỏ | Không: bên nhận cũng tạo được chữ ký "của" bên gửi | Có |
| Tốc độ, kích thước | Nhanh, chữ ký ngắn, code đơn giản | Chậm hơn, dài hơn (RSA-2048: 256 byte, Ed25519: 64 byte) |
| Chi phí vận hành | Mỗi đối tác một secret, phải phân phối và xoay an toàn | Quản lý vòng đời khoá công khai |
| Hợp với | Tích hợp một-một: merchant với cổng thanh toán, webhook | JWKS của identity provider, hoá đơn điện tử |

- Luồng chữ ký số: hash dữ liệu, ký bằng khoá bí mật, gửi kèm chữ ký; bên nhận tính lại hash và kiểm bằng khoá công khai. Chỉ bên ký tạo được chữ ký.

:::pitfall[Ký không phải là "mã hoá hash bằng khoá bí mật"]{level=mid}
Nhiều sơ đồ mô tả chữ ký là "mã hoá hash bằng private key, giải mã bằng public key". Điều này chỉ đúng với RSA sách giáo khoa: ECDSA và Ed25519 không có phép "mã hoá" nào, còn RSA thật dùng padding riêng cho ký (PSS) khác với mã hoá (OAEP). Dùng động từ "ký" và "kiểm chữ ký", và API `Signature` chứ không phải `Cipher` với khoá bí mật.

Tương tự, "SHA-256 dùng cho chữ ký số" nghĩa là SHA-256 là hàm hash **bên trong** một sơ đồ như RSA-PSS-SHA256 hay ECDSA-P256-SHA256; tự nó không ký được gì.
:::

### 1.5. Bảng so sánh, bản đã sửa

Bảng so sánh encryption và hashing hay gặp có vài ô sai. Bản dưới giữ ý chính và sửa các ô đó:

| | Encryption | Hash | MAC | Chữ ký số |
| --- | --- | --- | --- | --- |
| Mục đích | Bí mật | Toàn vẹn (không đối thủ) | Toàn vẹn + nguồn gốc | Toàn vẹn + nguồn gốc + chống chối bỏ |
| Đảo ngược | Có, với khoá | Không | Không | Không |
| Khoá | Đối xứng hoặc cặp khoá | Không | Secret chung | Cặp khoá |
| Độ dài đầu ra | Bằng plaintext + nonce + tag | Cố định | Cố định | Cố định theo thuật toán |
| Chi phí | Đối xứng rất rẻ, bất đối xứng đắt | Rẻ | Rẻ | Đắt hơn HMAC |
| Ví dụ | Cột số CCCD, file backup, TLS | Hash index, dedupe, checksum | Ký request cổng thanh toán, webhook, JWT HS256 | JWT RS256/ES256, chứng chỉ TLS, ký gói phần mềm |

"Mật khẩu" cố tình không có trong bảng: lưu mật khẩu cần một họ hàm riêng, xem [phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).
::::

## 2. TLS trong một trang

**Ý chính:** chứng chỉ để biết đầu kia là ai, ECDHE thoả thuận khoá phiên, AES-GCM mã hoá; chỉ bảo vệ **từng chặng**.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: ClientHello, khoá ECDHE tạm của client
    S->>C: ServerHello, khoá ECDHE của server, chứng chỉ, chữ ký
    Note over C: Kiểm chuỗi CA, tên miền, hạn rồi tính khoá phiên
    C->>S: Finished
    C->>S: Dữ liệu ứng dụng mã hoá AES-GCM
```

TLS không phủ: chặng sau load balancer, dữ liệu qua trình duyệt người dùng, dữ liệu trong log. Nên request thanh toán vẫn cần HMAC dù có HTTPS ([phần 3](/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Tắt kiểm tra chứng chỉ "cho chạy được" là tắt TLS]{level=mid}
Gặp `PKIXPathBuildingFailedException` với chứng chỉ tự ký, cách sửa nhanh là `TrustManager` chấp nhận mọi chứng chỉ hoặc `HostnameVerifier` luôn trả `true`: vẫn mã hoá, nhưng ai đứng giữa cũng giả làm server được.

Sửa đúng: CA nội bộ vào truststore riêng (Spring Boot 3.1+: `spring.ssl.bundle.pem.<tên>.truststore.certificate`), giữ kiểm tra tên miền, có rule chặn `X509TrustManager` rỗng.
:::

::::deep[TLS không phủ gì, bốn bước bắt tay TLS 1.3 và hỗ trợ mật mã của Java 21]
- TLS thường kết thúc ở load balancer, chặng sau có thể là HTTP thường; người dùng sửa được dữ liệu qua trình duyệt. Không phải HTTPS "không an toàn", mà nó không phủ chặng qua client. Man-in-the-middle, mTLS giữa các backend và chống phát lại ở [phần 3](/posts/tan-cong-web-va-owasp-top-10).
- Cách sửa nhanh "trên Stack Overflow" làm client không biết đầu kia là ai: Wi-Fi công cộng, proxy bị chiếm đều giả được server. Rule có thể là test hoặc rule tĩnh; Spring Boot 3.1+ gọi là SSL bundles.

1. Client gửi `ClientHello` với các bộ thuật toán hỗ trợ và một khoá ECDHE tạm thời.
2. Server trả khoá ECDHE của nó, **chứng chỉ** (khoá công khai của server được một CA ký) và một chữ ký chứng minh server giữ khoá bí mật tương ứng.
3. Client kiểm chuỗi chứng chỉ tới một CA gốc nó tin, kiểm tên miền khớp, kiểm hạn; hai bên tính ra cùng khoá phiên từ ECDHE.
4. Dữ liệu đi bằng AES-GCM hoặc ChaCha20-Poly1305 với khoá phiên. TLS 1.3 gói tất cả trong một vòng đi về.

:::til[Java 21 có sẵn Ed25519, ChaCha20-Poly1305 và TLS 1.3]{level=mid}
JDK 11 có TLS 1.3 và ChaCha20-Poly1305, JDK 15 có chữ ký Ed25519/Ed448 (`Signature.getInstance("Ed25519")`), JDK 17 có `HexFormat`: hầu hết nhu cầu mật mã của backend không cần thêm thư viện. Còn thiếu Argon2id, bcrypt, scrypt: lấy từ Spring Security Crypto (`Argon2PasswordEncoder` dùng Bouncy Castle) thay vì tự cài. Quy tắc chung: không tự cài thuật toán, chỉ chọn và ghép thành phần đã được kiểm chứng.
:::
::::

## 3. Secret: khoá, mật khẩu DB, API key

**Ý chính:** secret nạp từ ngoài code, xoay được không downtime, mỗi service chỉ thấy secret của mình.

| Việc | Làm thế nào |
| --- | --- |
| **Không commit secret** | Quét bằng gitleaks, GitHub secret scanning ở pre-commit và CI; lỡ commit thì **xoay** trước, dọn lịch sử sau |
| **Nạp từ ngoài** | Biến môi trường ([12-factor](/posts/twelve-factor-app)) là tối thiểu; tốt hơn: Vault, AWS Secrets Manager, Kubernetes Secret |
| **Xoay không downtime** | Chấp nhận cả khoá cũ và mới một thời gian; mỗi ciphertext, token mang `key_id` |
| **Quyền tối thiểu** | Mỗi service một danh tính, chỉ đọc secret của mình |
| **Che log** | Không log header `Authorization`, cookie, secret, dữ liệu cá nhân |

::::deep[Chi tiết quản lý secret]
- Không commit kể cả repo private; lỡ commit thì coi như đã lộ.
- Kubernetes Secret nên bật mã hoá etcd; nạp vào Spring qua Spring Cloud Vault hoặc `spring.config.import`.
- Ví dụ xoay: kiểm HMAC webhook với cả hai secret.
- KMS ghi log mỗi lần giải mã.
- Masking ở layout của logback thay vì nhớ từng chỗ gọi log.
- Secret lọt vào Git thì mọi thứ ở trên vô nghĩa.
::::

## Bài tập

### Bài 1: Chọn công cụ

Với mỗi tình huống, chọn encoding, hash, MAC, chữ ký số, encryption hay hàm băm mật khẩu, và giải thích ngắn: (a) lưu mật khẩu người dùng; (b) gửi file ảnh trong JSON; (c) kiểm tra webhook đúng do đối tác gửi; (d) lưu số CCCD và thỉnh thoảng hiển thị lại cho chính chủ; (e) identity provider phát token cho 30 service cùng kiểm; (f) phát hiện ảnh trùng khi người dùng upload; (g) đặt mã đơn hàng vào URL.

::::deep[Lời giải Bài 1]
- (a) Argon2id/bcrypt: không đảo ngược, chậm, có salt.
- (b) Base64, chỉ là định dạng.
- (c) HMAC với secret riêng cho đối tác đó, so sánh thời gian hằng, kèm timestamp để chống phát lại.
- (d) AES-GCM ở tầng ứng dụng với envelope encryption, AAD gắn khách hàng; cần tìm theo CCCD thì thêm blind index.
- (e) Chữ ký số (RS256/ES256/EdDSA): 30 service chỉ cần khoá công khai qua JWKS, không service nào giả được token. Dùng HS256 thì cả 30 service giữ secret và service nào cũng phát token được.
- (f) SHA-256 của nội dung (không có đối thủ đáng kể; nếu kẻ tấn công cố tạo va chạm thì SHA-256 vẫn đủ).
- (g) URL encoding; không muốn lộ số thứ tự đơn thì dùng mã ngẫu nhiên, không phải "mã hoá ID".
::::

## Ghi nhớ

- [ ] Giải thích được vì sao Base64 và hash thuần không bảo vệ được dữ liệu trước kẻ tấn công.
- [ ] Biết khi nào chọn HMAC, khi nào chọn chữ ký số, và vì sao HMAC không chống chối bỏ.
- [ ] Luôn ghi rõ `AES/GCM/NoPadding`, không để mặc định ECB.
- [ ] Giải thích được vì sao `sha256(secret + message)` sai và vì sao so chữ ký phải dùng thời gian hằng.
- [ ] Biết TLS phủ chặng nào và vì sao request thanh toán vẫn cần ký dù có HTTPS.
- [ ] Mô tả được cách xoay secret không downtime bằng `key_id`.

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
