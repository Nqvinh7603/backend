---
title: "Encoding, hash, mã hoá và chữ ký: chọn đúng công cụ mật mã cho backend"
description: "Một đơn 2 triệu bị sửa thành 1 đồng dù request đã có chữ ký. Sửa dần từng bước, từ Base64 qua SHA-256, HMAC tới chữ ký số và AES, để biết mỗi thứ bảo vệ được gì và lúc nào cần tới nó."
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
Base64 chỉ đổi cách viết, ai cũng đọc ngược được. SHA-256 cho biết dữ liệu có đổi hay không; muốn biết ai gửi thì dùng HMAC khi hai bên chung một secret, dùng chữ ký số khi nhiều bên cùng kiểm. Cần giấu nội dung thì mã hoá bằng AES-GCM, còn HTTPS chỉ giữ kín trên từng chặng đường.
:::

::::sheet
### Chọn encoding, hash, HMAC, chữ ký số hay mã hoá
Bạn chọn công cụ theo điều mình cần đảm bảo. Encoding như Base64 chỉ đổi định dạng nên ai cũng giải mã được.

| Muốn đảm bảo | Công cụ |
| --- | --- |
| Hệ thống khác đọc được | Encoding (Base64) |
| Không bị sửa (khi không có kẻ tấn công) | Hash (SHA-256) |
| Không bị sửa và đúng người gửi | HMAC hoặc chữ ký số |
| Người ngoài không đọc được | Encryption (AES-GCM) |

### Hash SHA-256 và HMAC
Hash là chuỗi độ dài cố định tính một chiều từ dữ liệu, nên người sửa dữ liệu cũng tính lại được hash. **HMAC** băm dữ liệu cùng với một khoá, nên không có secret thì không tạo được chữ ký đúng.

```java
Mac mac = Mac.getInstance("HmacSHA512");
mac.init(new SecretKeySpec(key, "HmacSHA512"));
byte[] sig = mac.doFinal(data);
// so sánh thời gian hằng
MessageDigest.isEqual(expected, given);
```

### So sánh HMAC và chữ ký số
**Chữ ký số** dùng một cặp khoá. Chỉ bên ký giữ khoá bí mật nên bên đó không chối được, còn ai có khoá công khai cũng kiểm được.

| | HMAC | Chữ ký số |
| --- | --- | --- |
| Khoá | secret chung | cặp khoá |
| Chống chối bỏ | không | có |
| Hợp với | merchant, webhook | JWKS, hoá đơn điện tử |

### Mã hoá đối xứng AES và bất đối xứng RSA, ECC
Hai loại khác nhau ở cách phân phối khoá và tốc độ. Về độ an toàn, AES-256 không yếu hơn RSA-3072.

- AES dùng một khoá, rất nhanh, để mã hoá dữ liệu
- RSA và ECC dùng cặp khoá, để trao khoá và ký
- Luôn ghi đủ `AES/GCM/NoPadding`
- `Cipher.getInstance("AES")` dùng ECB, làm lộ các giá trị trùng nhau

### TLS xác thực server và mã hoá đường truyền
TLS dùng chứng chỉ để xác thực server, dùng **ECDHE** để thoả thuận khoá phiên rồi mã hoá bằng AES-GCM. Nó chỉ bảo vệ dữ liệu trên từng chặng.

```mermaid
flowchart TD
  A["ClientHello + khoá ECDHE tạm"] --> B["Server: chứng chỉ + chữ ký"]
  B --> C["Client kiểm CA, tên miền, hạn"]
  C --> D["Hai bên tính khoá phiên"]
  D --> E["Dữ liệu mã hoá AES-GCM"]
```

### Ghi nhớ
- MD5 và SHA-1 đã bị phá, chỉ nên dùng làm checksum.
- Payload của JWT chỉ là Base64url nên ai cũng đọc được.
- Secret lọt vào Git thì đổi secret trước, dọn lịch sử sau.
- Mỗi ciphertext và token mang `key_id` để đổi khoá được.
### Điểm phỏng vấn
- Encoding, hash, encryption khác gì? → Encoding đổi định dạng, hash tính một chiều, encryption giấu nội dung bằng khoá.
- Vì sao không `sha256(secret + message)`? → Cách đó bị tấn công length extension, phải dùng HMAC.
- Có HTTPS sao vẫn ký request thanh toán? → Request đi qua trình duyệt nên khách sửa được.
### Lỗi thường gặp
- So chữ ký bằng `String.equals` làm lộ thông tin qua thời gian phản hồi.
- Tắt kiểm tra chứng chỉ thì không còn biết đang nói chuyện với ai.
- Nói chữ ký số là "mã hoá hash bằng khoá bí mật" là sai.
::::

Khách bấm thanh toán, shop chuyển trình duyệt của họ sang cổng thanh toán với chuỗi `order=981&amount=2000000`. Chuỗi này đi qua máy của khách nên khách sửa được, và shop biết vậy, nên đã ký: gắn thêm `sha256(secret + payload)`. Thế mà vẫn có người trả 1 đồng cho đơn 2 triệu.

Để thấy chữ ký đó sai ở đâu, mình dựng lại từ đầu và sửa từng lỗi một.

## Base64 không bảo mật vì ai cũng giải mã được

Có người đề nghị đổi cả chuỗi sang Base64 cho khó nhìn. Khách dán vào một trang giải mã là đọc được, sửa xong thì mã lại. Base64 sinh ra để chở dữ liệu nhị phân qua chỗ chỉ nhận chữ, như nhét ảnh vào JSON, và nó không có khoá nào. Header `Authorization: Basic` và phần thân của JWT cũng chỉ là Base64, ai lấy được là đọc được.

## SHA-256 không chặn được người cố ý sửa dữ liệu

Bước tiếp theo là gắn thêm `sha256(payload)`. Hash là một chuỗi có độ dài cố định tính từ dữ liệu. Đổi một chữ thì hash khác hẳn, và từ hash không suy ngược lại được dữ liệu. Nhưng khách sửa `amount` xong thì tự tính lại được hash, vì phép tính này không cần secret.

Hash một mình chỉ bắt được lỗi ngẫu nhiên, như file tải về bị hỏng, hoặc tìm hai file trùng nhau. Riêng MD5 và SHA-1 thì người ta còn tạo được hai nội dung khác nhau có cùng hash, nên chỉ để làm checksum.

## Dùng HMAC để tránh tấn công length extension

Shop ở đầu bài đã làm tới bước này. `sha256(secret + payload)` nghe hợp lý: không có secret thì không tính được.

Lỗ hổng nằm ở cách SHA-256 tính. Nó xử lý dữ liệu từng khối, và kết quả cuối cùng cũng chính là trạng thái để xử lý khối tiếp theo. Biết hash và độ dài secret (đoán vài chục lần là ra), người ta tính tiếp được hash của chuỗi cũ nối thêm một đoạn đệm và `&amount=1`. Mình thử bằng một đoạn Python ngắn với secret 16 byte, chữ ký giả khớp hoàn toàn mà không đụng tới secret. Cổng thanh toán lấy `amount` cuối cùng trong chuỗi, và thu 1 đồng. Kiểu tấn công này tên là length extension.

HMAC được thiết kế để chặn đúng chuyện đó, nó băm hai lớp cùng với khoá. Java có sẵn, bạn không phải tự ghép gì:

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

Nửa trên là HMAC. Để ý chỗ so sánh bằng `MessageDigest.isEqual`. `String.equals` dừng ở ký tự sai đầu tiên, nên đo thời gian trả lời là dò được chữ ký từng ký tự một.

HMAC chưa chặn được việc gửi lại nguyên một request cũ. Chuyện đó cần ký thêm thời gian và một mã dùng một lần, xem [bài tấn công web](https://steelreed.com/posts/tan-cong-web-va-owasp-top-10/).

## Dùng chữ ký số khi nhiều service cùng kiểm một token

HMAC dùng chung secret, nên ai kiểm được thì cũng ký được. Giữa shop và cổng thanh toán, hay với webhook của một đối tác, như vậy là ổn. Còn access token cho 30 service nội bộ thì khác, một service lộ secret là có người phát token giả cho cả hệ thống.

Chữ ký số tách làm hai khoá. Bên phát giữ khoá bí mật để ký, ai muốn kiểm thì lấy khoá công khai, như nửa dưới của đoạn code với Ed25519. Vì chỉ một bên ký được, bên đó cũng không chối được là mình đã ký, nên hoá đơn điện tử dùng cách này. Đổi lại, bạn phải lo việc phân phối và đổi khoá. Hai bên tin nhau và cần đơn giản thì mình vẫn chọn HMAC.

## Mã hoá nội dung bằng AES-GCM và giới hạn của HTTPS

HMAC và chữ ký số không giấu nội dung, nên ai cũng đọc được `amount`. Với đơn hàng này thì không sao. Số CCCD trong database thì phải giấu, lúc đó mới cần mã hoá. Dùng AES, ghi đủ `AES/GCM/NoPadding`, vì viết `"AES"` trơn thì Java dùng ECB và để lộ những giá trị trùng nhau. RSA và ECC chậm hơn nhiều, người ta dùng chúng để trao khoá và để ký. Phần này được hướng dẫn kỹ ở [bài 2](https://steelreed.com/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan/).

Có HTTPS rồi thì sao shop còn phải ký? HTTPS giữ kín từng chặng, từ shop tới trình duyệt, rồi từ trình duyệt tới cổng thanh toán. Ở giữa là máy của khách, nơi dữ liệu đã được giải mã và khách sửa được. Cũng đừng tắt kiểm chứng chỉ để "cho chạy được": đường truyền vẫn mã hoá, nhưng bạn không còn biết đang nói chuyện với ai. Gặp CA nội bộ thì thêm nó vào truststore.

Lần sau gặp một việc khác, bắt đầu từ câu mình cần đảm bảo điều gì:

```mermaid
flowchart LR
  Q{"Muốn đảm bảo gì?"} -->|"hệ khác đọc được"| E["Encoding"]
  Q -->|"không bị sửa, khi không có kẻ tấn công"| H["Hash"]
  Q -->|"đúng bên giữ secret gửi"| M["HMAC"]
  Q -->|"nhiều bên kiểm, chống chối bỏ"| S["Chữ ký số"]
  Q -->|"người ngoài không đọc được"| C["Encryption"]
```

## Bài tập

### Bài 1: Chọn công cụ mật mã cho sáu việc

Với mỗi việc, chọn encoding, hash, HMAC, chữ ký số, mã hoá hay hàm băm mật khẩu: (a) lưu mật khẩu; (b) gửi ảnh trong JSON; (c) kiểm webhook đúng là của đối tác; (d) lưu số CCCD, thỉnh thoảng phải hiện lại; (e) access token cho 30 service nội bộ kiểm; (f) tìm file upload trùng nhau.

::::deep[Lời giải Bài 1]
- (a) Argon2id hoặc bcrypt: chậm, có salt, không đảo ngược.
- (b) Base64, vì chỉ cần đổi định dạng.
- (c) HMAC với secret riêng cho từng đối tác, kèm timestamp để chống gửi lại.
- (d) AES-GCM trong ứng dụng, khoá ở KMS. Cần tìm theo số thì thêm blind index.
- (e) Chữ ký số (ES256 hoặc EdDSA), khoá công khai phát qua JWKS. 30 service chỉ kiểm được, không service nào làm giả được token.
- (f) SHA-256 của nội dung file.
::::

### Bài 2: Review code ký request bằng SHA-256

AI viết `String sig = sha256Hex(secret + query); if (sig.equals(request.getParameter("sig"))) accept();` kèm câu "request đã được ký, chống giả mạo". Tìm hai lỗi và nêu các test cần có.

::::deep[Lời giải Bài 2]
`sha256(secret + query)` bị length extension: nối thêm tham số vẫn tính ra chữ ký hợp lệ. Đổi sang `HmacSHA256`.

`equals` dừng ở ký tự sai đầu tiên. Đổi chữ ký hex về byte rồi so bằng `MessageDigest.isEqual`.

Test: payload gốc được nhận, payload đổi `amount` bị từ chối, chữ ký sai một byte cuối bị từ chối, và chuỗi hex hỏng thì trả `false` chứ không ném lỗi 500.
::::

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
