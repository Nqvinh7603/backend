---
title: "Encoding, hash, mã hoá và chữ ký: chọn đúng công cụ mật mã cho backend"
description: "Phân biệt encoding, hashing, encryption, MAC và chữ ký số: mỗi cái trả lời câu hỏi gì, HMAC hay chữ ký số cho API, đối xứng hay bất đối xứng, TLS bảo vệ được gì và quản lý secret ở mức đủ dùng cho backend."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [hashing, encryption, hmac, digital-signature, tls]
---

> Cụm bài **Bảo mật backend**: **1. Encoding, hash, mã hoá và chữ ký** · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

Rất nhiều lỗ hổng bảo mật bắt đầu từ một câu nói sai thuật ngữ: "mật khẩu đã được mã hoá bằng MD5", "token JWT được mã hoá nên an toàn", "số điện thoại lưu Base64 rồi". Mỗi câu nhầm một công cụ với một công cụ khác, và cái giá là dữ liệu lộ ra trong khi ai cũng tưởng nó đã được bảo vệ. Bài đầu của cụm bảo mật đặt nền: bốn họ công cụ (encoding, hashing, encryption, signing), mỗi cái trả lời câu hỏi gì, khi nào dùng HMAC và khi nào dùng chữ ký số, rồi TLS và quản lý secret ở mức một backend engineer cần nắm. Hai case study áp dụng các công cụ này (lưu mật khẩu, mã hoá dữ liệu cá nhân) nằm ở [phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

Bài không yêu cầu kiến thức toán mật mã. Code Java trong bài chỉ dùng JDK 21 (`javax.crypto`, `java.security`) và đã chạy thử.

## 1. Bốn câu hỏi, bốn công cụ

Cách nhớ đơn giản nhất là hỏi: mình đang muốn đảm bảo điều gì?

| Câu hỏi | Công cụ | Cần khoá? | Đảo ngược được? |
| --- | --- | --- | --- |
| Hệ thống khác đọc được định dạng này không? | Encoding (Base64, URL encoding, JSON, serialization) | Không | Có, ai cũng làm được |
| Dữ liệu có bị thay đổi không? (không có kẻ tấn công) | Hash (SHA-256, BLAKE2) | Không | Không |
| Dữ liệu có bị sửa **và** có đúng do bên giữ secret gửi không? | MAC (HMAC-SHA256/512) | Khoá đối xứng | Không |
| Như trên, nhưng người kiểm không được phép giả chữ ký | Chữ ký số (Ed25519, ECDSA, RSA-PSS) | Cặp khoá | Không |
| Người ngoài có đọc được nội dung không? | Encryption (AES-GCM, ChaCha20-Poly1305; RSA/ECDH để trao khoá) | Có | Có, với ai giữ khoá |

### 1.1. Encoding: đổi định dạng, không bảo vệ gì

Encoding biến dữ liệu sang định dạng mà hệ thống khác tiêu thụ được, giống một loại quả có ba cái tên ở ba vùng: tên đổi, quả vẫn là quả đó. Ví dụ: Base64 để nhét byte vào JSON hay header, URL encoding để đặt ký tự đặc biệt vào query string, serialization để biến object thành byte và ngược lại. Không có khoá, ai biết thuật toán (tức là ai cũng biết) đều đảo ngược được.

:::pitfall[Base64 không phải mã hoá: payload JWT và header Basic auth ai cũng đọc được]{level=junior}
Base64 chỉ đổi byte sang 64 ký tự in được, ai cũng giải ngược trong một dòng lệnh (`base64 -d`). Header `Authorization: Basic ...` chứa nguyên `username:password`, và phần payload của một JWT thông thường đọc được bằng jwt.io. Hệ quả: không bao giờ đặt dữ liệu nhạy cảm vào payload JWT chỉ vì "nó bị encode rồi", và Basic auth chỉ chấp nhận được khi đi trên TLS. Kiểm tra code review: thấy `Base64.getEncoder()` được gọi trên mật khẩu hay số thẻ là một dấu hiệu đỏ.
:::

### 1.2. Hash: dấu vân tay có độ dài cố định

Hàm hash biến đầu vào bất kỳ độ dài thành một giá trị có độ dài cố định (SHA-256 luôn ra 32 byte, dù đầu vào là một ký tự hay 1 MB; đã chạy thử). Hash mật mã cần ba tính chất:

- **Một chiều** (preimage resistance): có digest thì không tìm được đầu vào.
- **Khó tìm đầu vào thứ hai** cho cùng digest với một đầu vào đã biết.
- **Chống va chạm** (collision resistance): không tìm được hai đầu vào bất kỳ cùng digest.

Va chạm luôn tồn tại về mặt toán học (vô hạn đầu vào, hữu hạn đầu ra), điều quan trọng là **không ai tìm được** trong thời gian thực tế. MD5 và SHA-1 đã mất tính chất này: va chạm MD5 tạo được trong vài giây, và năm 2017 nhóm SHAttered công bố hai file PDF khác nhau cùng SHA-1.

Hash thuần (không khoá) chỉ chứng minh tính toàn vẹn khi **không có kẻ tấn công**: file tải về khớp checksum công bố trên một kênh tin cậy, dedupe file theo nội dung, hash index trong database, khoá cache. Nếu kẻ tấn công sửa được dữ liệu thì hắn cũng tính lại được hash, nên lúc đó cần MAC hoặc chữ ký.

:::pitfall[MD5 và SHA-1 không phải "checksum mạnh"]{level=mid}
Một số tài liệu xếp MD5, SHA-1 vào nhóm "strong checksum". Chúng chỉ còn dùng được cho checksum **không có đối thủ** (phát hiện file hỏng khi copy, khoá phân vùng, ETag). Ở bất kỳ chỗ nào có người cố tình làm giả (chữ ký, chứng chỉ, kiểm tra tính toàn vẹn của gói phần mềm, mật khẩu), dùng SHA-256 hoặc SHA-3/BLAKE2. Git đang chuyển dần sang SHA-256 vì đúng lý do này. Và với mật khẩu, kể cả SHA-256 cũng sai công cụ (xem [phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

### 1.3. Encryption: giữ bí mật, đảo ngược được với ai có khoá

Encryption biến plaintext thành ciphertext bằng thuật toán và khoá; ai có khoá giải mã mới lấy lại được plaintext. Hai họ:

- **Đối xứng** (AES, ChaCha20): cùng một khoá để mã hoá và giải mã. Rất nhanh (CPU có lệnh AES-NI, vài GB/s), dùng cho dữ liệu lớn.
- **Bất đối xứng** (RSA, các hệ dựa trên đường cong elliptic): khoá công khai và khoá bí mật khác nhau. Chậm hơn hàng trăm tới hàng nghìn lần, dùng cho trao đổi khoá và chữ ký, không dùng để mã hoá dữ liệu lớn.

:::tradeoff[Đối xứng hay bất đối xứng: khác nhau ở cách phân phối khoá, không phải "cái nào an toàn hơn"]{level=mid}
Slide khoá học ghi đối xứng "nhanh nhưng kém an toàn", bất đối xứng "an toàn hơn nhưng chậm". Vế sau về tốc độ đúng, vế về an toàn thì không: AES-256 không yếu hơn RSA-3072, độ an toàn phụ thuộc độ dài khoá và cách dùng. Khác biệt thật là **phân phối khoá**: đối xứng đòi hai bên cùng giữ một secret (phải trao cho nhau qua kênh an toàn và mỗi cặp bên một khoá); bất đối xứng cho phép công khai khoá mã hoá hoặc khoá kiểm chữ ký. Vì vậy hệ thống thực tế dùng **lai**: TLS dùng ECDHE (bất đối xứng) để thoả thuận một khoá phiên, rồi mã hoá dữ liệu bằng AES-GCM hoặc ChaCha20-Poly1305 (đối xứng). Chọn đối xứng khi cùng một bên mã hoá và giải mã (mã hoá cột trong DB); bất đối xứng khi bên gửi và bên nhận không chia sẻ được secret.
:::

Với mã hoá đối xứng, "dùng AES-256" mới là một nửa câu trả lời; nửa còn lại là **mode**. Dùng AES-GCM (hoặc ChaCha20-Poly1305): đây là mã hoá có xác thực (AEAD), vừa giấu nội dung vừa phát hiện bị sửa. ECB lộ mẫu (khối giống nhau cho ciphertext giống nhau), CBC không kèm MAC dễ bị padding oracle. `Cipher.getInstance("AES")` trong Java mặc định là `AES/ECB/PKCS5Padding`, nên luôn ghi rõ `AES/GCM/NoPadding`.

### 1.4. MAC và chữ ký số: toàn vẹn cộng xác thực nguồn gốc

Case study của khoá học: merchant tích hợp cổng thanh toán. Yêu cầu tạo request thanh toán (không chứa dữ liệu nhạy cảm), nhưng phải đảm bảo (1) **toàn vẹn**: request không bị sửa trên đường đi, và (2) **xác thực nguồn gốc**: đúng là merchant gửi. Request còn đi qua trình duyệt của khách, nơi ai cũng sửa được URL, nên không đủ nếu chỉ tin HTTPS.

Không cần mã hoá (không có gì bí mật), và hash thuần không đủ (kẻ sửa `amount` sẽ tính lại hash). Câu trả lời là **hash có khoá**: HMAC. Merchant và cổng cùng giữ một secret; request gửi kèm `HMAC-SHA512(payload, secret)`. Ai không có secret thì không tạo được chữ ký đúng cho payload đã sửa. Chi tiết ký URL của cổng kiểu VNPay có ở [bài tích hợp cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay).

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
Với SHA-256 và SHA-512 (cấu trúc Merkle–Damgård), biết `sha256(secret || message)` và độ dài secret là đủ để tính `sha256(secret || message || padding || phần_thêm)` mà không cần biết secret: tấn công kéo dài độ dài (length extension). Kẻ tấn công nối thêm `&amount=1` vào request và tự tính "chữ ký" hợp lệ. HMAC được thiết kế (hash hai lớp với khoá) để tránh đúng điều này. Quy tắc: không tự chế cách dùng khoá với hash; dùng `Mac.getInstance("HmacSHA256")`. Kèm theo, so sánh chữ ký bằng `MessageDigest.isEqual`, không bằng `String.equals` (dừng ở byte khác đầu tiên, lộ thông tin qua thời gian phản hồi).
:::

**Chữ ký số** giải bài toán tương tự bằng cặp khoá: bên ký dùng khoá bí mật, ai có khoá công khai cũng kiểm được, nhưng không ai ngoài bên ký tạo được chữ ký. Luồng: tính hash của dữ liệu, ký hash bằng khoá bí mật, gửi dữ liệu kèm chữ ký; bên nhận tính lại hash và kiểm chữ ký bằng khoá công khai.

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
**HMAC**: nhanh, chữ ký ngắn, code đơn giản; nhưng hai bên cùng giữ một secret, nên bên nhận cũng tạo được chữ ký "của" bên gửi (không chống chối bỏ), và mỗi đối tác cần một secret riêng phải phân phối, xoay vòng an toàn. Hợp với tích hợp một-một như merchant và cổng thanh toán, webhook. **Chữ ký số**: chỉ bên ký giữ khoá bí mật, khoá công khai phát cho bao nhiêu bên kiểm cũng được (JWKS của một identity provider, chữ ký hoá đơn điện tử), có giá trị chống chối bỏ; đổi lại chậm hơn, chữ ký dài hơn (RSA-2048 là 256 byte, Ed25519 là 64 byte) và cần quản lý vòng đời khoá công khai. Một bên phát hành, nhiều bên kiểm: chữ ký số. Hai bên tin nhau và cần nhanh: HMAC.
:::

:::pitfall[Ký không phải là "mã hoá hash bằng khoá bí mật"]{level=mid}
Nhiều sơ đồ (kể cả slide khoá học) mô tả chữ ký là "mã hoá hash bằng private key, giải mã bằng public key". Cách nói này chỉ đúng với RSA sách giáo khoa và gây hiểu sai: ECDSA và Ed25519 không có phép "mã hoá" nào, và RSA dùng thật phải có padding riêng cho ký (PSS) khác với mã hoá (OAEP). Dùng đúng động từ "ký" và "kiểm chữ ký", và dùng API `Signature` chứ không dùng `Cipher` với khoá bí mật. Tương tự, "SHA-256 dùng cho chữ ký số" nghĩa là SHA-256 là hàm hash **bên trong** một sơ đồ chữ ký như RSA-PSS-SHA256 hay ECDSA-P256-SHA256, bản thân nó không ký được gì.
:::

### 1.5. Bảng so sánh, bản đã sửa

Slide có bảng so sánh encryption và hashing. Bản dưới giữ ý chính và sửa vài ô:

| | Encryption | Hash | MAC | Chữ ký số |
| --- | --- | --- | --- | --- |
| Mục đích | Bí mật | Toàn vẹn (không đối thủ) | Toàn vẹn + nguồn gốc | Toàn vẹn + nguồn gốc + chống chối bỏ |
| Đảo ngược | Có, với khoá | Không | Không | Không |
| Khoá | Đối xứng hoặc cặp khoá | Không | Secret chung | Cặp khoá |
| Độ dài đầu ra | Bằng plaintext + nonce + tag | Cố định | Cố định | Cố định theo thuật toán |
| Chi phí | Đối xứng rất rẻ, bất đối xứng đắt | Rẻ | Rẻ | Đắt hơn HMAC |
| Ví dụ | Cột số CCCD, file backup, TLS | Hash index, dedupe, checksum | Ký request cổng thanh toán, webhook, JWT HS256 | JWT RS256/ES256, chứng chỉ TLS, ký gói phần mềm |

"Mật khẩu" cố tình không có trong bảng: lưu mật khẩu cần một họ hàm riêng, xem [phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

## 2. TLS trong một trang

TLS là thứ biến HTTP thành HTTPS, và nó dùng cả bốn công cụ ở trên:

1. Client gửi `ClientHello` với các bộ thuật toán hỗ trợ và một khoá ECDHE tạm thời.
2. Server trả khoá ECDHE của nó, **chứng chỉ** (khoá công khai của server được một CA ký) và một chữ ký chứng minh server giữ khoá bí mật tương ứng.
3. Client kiểm chuỗi chứng chỉ tới một CA gốc nó tin, kiểm tên miền khớp, kiểm hạn; hai bên tính ra cùng khoá phiên từ ECDHE.
4. Dữ liệu đi bằng AES-GCM hoặc ChaCha20-Poly1305 với khoá phiên. TLS 1.3 gói tất cả trong một vòng đi về.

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

TLS đảm bảo bí mật và toàn vẹn **trên từng chặng** kết nối. Nó không đảm bảo: dữ liệu sau khi tới load balancer (TLS thường kết thúc ở đó, chặng sau có thể là HTTP thường), dữ liệu đi qua trình duyệt người dùng (họ sửa được), hay dữ liệu nằm trong log. Đó là lý do request thanh toán vẫn cần HMAC dù đã có HTTPS: không phải vì HTTPS "không an toàn", mà vì nó không phủ chặng đi qua client. Tấn công man-in-the-middle, mTLS giữa các backend và chống phát lại nằm ở [phần 3](/posts/tan-cong-web-va-owasp-top-10).

:::pitfall[Tắt kiểm tra chứng chỉ "cho chạy được" là tắt TLS]{level=mid}
Khi gọi một API nội bộ dùng chứng chỉ tự ký và gặp `PKIXPathBuildingFailedException`, cách sửa nhanh trên Stack Overflow là cài một `TrustManager` chấp nhận mọi chứng chỉ, hoặc `HostnameVerifier` luôn trả `true`. Kết nối vẫn được mã hoá, nhưng client không còn biết đầu kia là ai, nên bất kỳ ai đứng giữa (Wi-Fi công cộng, proxy bị chiếm) cũng giả làm server được. Sửa đúng: đưa CA nội bộ vào truststore riêng của ứng dụng (Spring Boot 3.1+ có SSL bundles: `spring.ssl.bundle.pem.<tên>.truststore.certificate`) và giữ nguyên kiểm tra tên miền. Thêm một test hoặc rule tĩnh chặn `X509TrustManager` rỗng lọt vào code.
:::

:::til[Java 21 có sẵn Ed25519, ChaCha20-Poly1305 và TLS 1.3]{level=mid}
Từ JDK 11 có TLS 1.3 và ChaCha20-Poly1305, từ JDK 15 có chữ ký Ed25519/Ed448 (`Signature.getInstance("Ed25519")`), JDK 17 có `HexFormat`, nên hầu hết nhu cầu mật mã của backend làm được mà không thêm thư viện. Còn thiếu Argon2id, bcrypt và scrypt: lấy từ Spring Security Crypto (`Argon2PasswordEncoder` dùng Bouncy Castle) thay vì tự cài. Quy tắc chung vẫn giữ: không tự cài thuật toán, chỉ chọn và ghép những thành phần đã được kiểm chứng.
:::

## 3. Secret: khoá, mật khẩu DB, API key

Mọi thứ ở trên sụp đổ nếu secret nằm trong Git. Một số nguyên tắc:

- **Không commit secret**, kể cả trong repo private. Bật quét secret (gitleaks, GitHub secret scanning) ở pre-commit và CI. Lỡ commit thì coi như đã lộ: **xoay** secret trước, dọn lịch sử Git sau.
- **Nạp qua môi trường hoặc secret manager**: biến môi trường theo [12-factor](/posts/twelve-factor-app) là mức tối thiểu; tốt hơn là Vault, AWS Secrets Manager hay Kubernetes Secret (nhớ bật mã hoá etcd), nạp lúc khởi động qua Spring Cloud Vault hoặc `spring.config.import`.
- **Xoay vòng định kỳ** và thiết kế để xoay không downtime: chấp nhận đồng thời khoá cũ và khoá mới trong một khoảng (ví dụ kiểm HMAC webhook với cả hai secret), mỗi ciphertext hay token mang `key_id`.
- **Quyền tối thiểu**: mỗi service một danh tính, chỉ đọc đúng secret của mình; KMS ghi log mỗi lần giải mã.
- **Che log**: không log header `Authorization`, cookie, secret, dữ liệu cá nhân; dùng masking ở layout của logback thay vì nhớ từng chỗ gọi log.

## Bài tập

### Bài 1: Chọn công cụ

Với mỗi tình huống, chọn encoding, hash, MAC, chữ ký số, encryption hay hàm băm mật khẩu, và giải thích ngắn: (a) lưu mật khẩu người dùng; (b) gửi file ảnh trong JSON; (c) kiểm tra webhook đúng do đối tác gửi; (d) lưu số CCCD và thỉnh thoảng hiển thị lại cho chính chủ; (e) identity provider phát token cho 30 service cùng kiểm; (f) phát hiện ảnh trùng khi người dùng upload; (g) đặt mã đơn hàng vào URL.

**Lời giải**: (a) Argon2id/bcrypt, không đảo ngược, chậm, có salt. (b) Base64, chỉ là định dạng. (c) HMAC với secret riêng cho đối tác đó, so sánh thời gian hằng, kèm timestamp để chống phát lại. (d) AES-GCM ở tầng ứng dụng với envelope encryption, AAD gắn khách hàng; cần tìm theo CCCD thì thêm blind index. (e) Chữ ký số (RS256/ES256/EdDSA): 30 service chỉ cần khoá công khai qua JWKS, không service nào giả được token. Dùng HS256 thì cả 30 service giữ secret và service nào cũng phát token được. (f) SHA-256 của nội dung (không có đối thủ đáng kể; nếu kẻ tấn công cố tạo va chạm thì SHA-256 vẫn đủ). (g) URL encoding; nếu không muốn lộ số thứ tự đơn thì dùng mã ngẫu nhiên, không phải "mã hoá ID".

## Câu hỏi phỏng vấn

### Junior

:::interview[Encoding, hashing và encryption khác nhau thế nào?]{level=junior}
Encoding đổi định dạng để hệ thống khác đọc được, không có khoá, ai cũng đảo ngược được (Base64, URL encoding), không có giá trị bảo mật. Hashing biến đầu vào thành giá trị độ dài cố định, một chiều, dùng để kiểm tra toàn vẹn, hash index, dedupe. Encryption giữ bí mật: cần khoá và đảo ngược được với ai giữ khoá. Muốn chứng minh nguồn gốc thì thêm MAC hoặc chữ ký số.
:::

:::interview[Base64 có bảo vệ được dữ liệu không? Payload của JWT có bí mật không?]{level=junior}
Không. Base64 là encoding, không có khoá, ai cũng giải ngược trong một dòng lệnh. Payload của JWT thông thường (JWS) chỉ được Base64url, nên ai cầm token cũng đọc được; chữ ký chỉ chống sửa, không giấu nội dung. Không đặt dữ liệu nhạy cảm vào payload; cần giấu thì mã hoá (JWE) hoặc dùng token tham chiếu.
:::

### Mid

:::interview[HMAC khác hash thường thế nào, và vì sao không dùng `sha256(secret + message)`?]{level=mid}
HMAC là hash có khoá: chỉ ai giữ secret mới tạo được giá trị đúng, nên nó chứng minh cả toàn vẹn lẫn nguồn gốc; hash thường thì kẻ sửa dữ liệu tự tính lại được. Ghép `sha256(secret || message)` bị tấn công length extension với SHA-2: biết một chữ ký hợp lệ là tính được chữ ký cho message nối thêm mà không cần secret. HMAC dùng cấu trúc hai lớp để tránh điều đó. So sánh chữ ký bằng hàm thời gian hằng.
:::

:::interview[Khi nào dùng HMAC, khi nào dùng chữ ký số?]{level=mid}
HMAC khi hai bên tin nhau và cùng giữ một secret: nhanh, đơn giản, như ký request với cổng thanh toán hay webhook; nhưng bên nhận cũng tạo được chữ ký nên không chống chối bỏ, và mỗi đối tác cần secret riêng. Chữ ký số khi một bên phát hành, nhiều bên kiểm: chỉ bên phát giữ khoá bí mật, khoá công khai phát qua JWKS, như token của identity provider hay chứng chỉ TLS.
:::

:::interview[Đối xứng hay bất đối xứng an toàn hơn?]{level=mid}
Không cái nào "an toàn hơn" theo họ; độ an toàn phụ thuộc độ dài khoá và cách dùng (AES-256 tương đương hoặc hơn RSA-3072). Khác biệt là phân phối khoá và tốc độ: đối xứng nhanh nhưng hai bên phải chia sẻ secret; bất đối xứng chậm nhưng công khai được một nửa khoá. Thực tế dùng lai: TLS trao khoá phiên bằng ECDHE rồi mã hoá dữ liệu bằng AES-GCM.
:::

### Senior

:::interview[Vì sao request thanh toán vẫn cần HMAC dù đã có HTTPS?]{level=senior}
HTTPS bảo vệ từng chặng kết nối, nhưng request thanh toán đi từ backend, qua trình duyệt của khách (nơi người dùng sửa được URL), rồi mới tới cổng. TLS không phủ chặng qua client, và còn kết thúc ở load balancer, proxy. HMAC trên payload cho toàn vẹn và nguồn gốc end-to-end bất kể đường đi. HMAC không chống phát lại: cần mã giao dịch duy nhất, hạn hiệu lực và state machine phía nhận.
:::

:::interview[TLS bảo vệ được gì và không bảo vệ được gì?]{level=senior}
TLS cho bí mật và toàn vẹn trên một chặng kết nối, và xác thực server qua chứng chỉ được CA ký (cộng xác thực client nếu dùng mTLS). Nó không bảo vệ dữ liệu sau điểm kết thúc TLS (load balancer, proxy, log), dữ liệu đi qua trình duyệt người dùng, hay dữ liệu lưu trữ. Và nó vô dụng nếu client tắt kiểm tra chứng chỉ hoặc tên miền: kết nối vẫn mã hoá nhưng với bất kỳ ai đứng giữa. Cần toàn vẹn end-to-end thì ký payload (HMAC, chữ ký số).
:::

:::interview[Thiết kế để xoay secret ký webhook hoặc khoá mã hoá mà không downtime?]{level=senior}
Mỗi chữ ký, token hay ciphertext mang `key_id`/phiên bản khoá. Thời kỳ chuyển tiếp: bên kiểm chấp nhận cả khoá cũ và khoá mới, bên ký chuyển sang khoá mới, đợi hết thời gian sống của dữ liệu ký bằng khoá cũ (hoặc mã hoá lại), rồi gỡ khoá cũ. Secret nằm trong secret manager/KMS, nạp động hoặc reload được; mỗi service chỉ đọc secret của mình; lộ secret thì xoay trước, điều tra sau. Với dữ liệu mã hoá lớn, envelope encryption giúp xoay KEK chỉ cần mã hoá lại DEK.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| encoding | /ɪnˈkoʊ.dɪŋ/ | mã hoá định dạng (không bảo mật) | "Base64 is an encoding, not encryption, so anyone can reverse it." |
| hash function | /hæʃ ˈfʌŋk.ʃən/ | hàm băm | "A cryptographic hash function is one-way and collision-resistant." |
| collision | /kəˈlɪʒ.ən/ | va chạm | "MD5 is broken because collisions can be found in seconds." |
| ciphertext | /ˈsaɪ.fɚ.tekst/ | bản mã | "We store the ciphertext as bytes, not as a Base64 string." |
| symmetric key | /sɪˈmet.rɪk kiː/ | khoá đối xứng | "Symmetric keys are fast but both sides must share the secret." |
| key pair | /kiː per/ | cặp khoá | "Only the issuer holds the private half of the key pair." |
| message authentication code | /ˈmes.ɪdʒ ɔːˌθen.tɪˈkeɪ.ʃən koʊd/ | mã xác thực thông điệp | "An HMAC proves integrity and authenticity with a shared secret." |
| digital signature | /ˈdɪdʒ.ɪ.təl ˈsɪɡ.nə.tʃɚ/ | chữ ký số | "A digital signature also gives you non-repudiation." |
| non-repudiation | /ˌnɑːn.rɪˌpjuː.diˈeɪ.ʃən/ | chống chối bỏ | "HMAC can't give non-repudiation because both sides hold the key." |
| certificate chain | /sɚˈtɪf.ə.kət tʃeɪn/ | chuỗi chứng chỉ | "The client validates the certificate chain up to a trusted root." |
| length extension attack | /leŋθ ɪkˈsten.ʃən əˈtæk/ | tấn công kéo dài độ dài | "Never build a MAC as hash of secret plus message; that's open to length extension." |
| TLS handshake | /tiː el es ˈhænd.ʃeɪk/ | bắt tay TLS | "During the TLS handshake the client validates the server certificate." |
| constant-time comparison | /ˈkɑːn.stənt taɪm kəmˈper.ə.sən/ | so sánh thời gian hằng | "We compare signatures in constant time to avoid timing leaks." |
| secret manager | /ˈsiː.krət ˈmæn.ɪ.dʒɚ/ | kho quản lý secret | "Secrets are loaded from a secret manager, never committed to Git." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
