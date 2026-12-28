---
title: "Service gọi service xác thực nhau thế nào? mTLS là gì, khác API key và JWT ra sao?"
level: mid
access: pro
order: 610
subtopic: service-to-service
tags: [mtls, service-to-service, zero-trust, spiffe]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, ma-hoa-hash-va-chu-ky-so]
related: [http-vs-https-tls-handshake, oauth2-vs-oidc-authorization-code-pkce, authentication-vs-authorization-401-403]
quiz:
  question: "Service `order` gọi `payment` trong mạng nội bộ; đội phân vân giữa API key và mTLS. Điểm mạnh cốt lõi của mTLS là gì?"
  options:
    - "Mã hoá đường truyền, việc mà API key qua HTTPS không làm được"
    - "Private key không rời máy, request không mang bí mật đi"
    - "Không cần CA hay quy trình cấp certificate"
    - "Xác định danh tính theo IP nguồn của pod"
  answer: 1
  why: "API key là bí mật gửi kèm mỗi request, lộ ở log hay proxy là bị dùng lại; mTLS chứng minh bằng private key không bao giờ gửi đi. Đổi lại cần PKI để cấp và xoay certificate; danh tính theo workload, không theo IP."
  wrong:
    - "HTTPS đã mã hoá đường truyền rồi, nên API key qua HTTPS cũng có. Đây không phải điểm khác biệt."
    - "Ngược lại: mTLS cần CA nội bộ để cấp và xoay certificate, đó chính là cái giá của nó."
    - "Danh tính nằm trong certificate của workload. Pod được tạo lại là đổi IP nên không dùng làm danh tính được."
---

## Trả lời ngắn

mTLS là TLS hai chiều: client và server đều trình certificate do CA nội bộ ký, nên hai bên biết chắc nhau là ai. Phần khó là cấp và xoay certificate.

```mermaid
sequenceDiagram
  participant A as Service order
  participant B as Service payment
  A->>B: ClientHello
  B-->>A: Certificate của payment
  A->>B: Certificate của order
  B->>B: Kiểm chữ ký CA, danh tính
  A->>B: Request HTTP đã mã hoá
```

**3 ý phải nói:**

1. Gọi nội bộ cũng phải xác thực.
2. Private key không bao giờ gửi đi.
3. Service mesh tự cấp và xoay certificate.

## 1. mTLS thêm certificate của client vào TLS handshake

`order` mở kết nối tới `payment`. Với TLS thường, chỉ `payment` trình certificate, nên `payment` không biết ai đang gọi mình.

Bật mTLS thì `payment` đòi thêm certificate của `order` và kiểm chữ ký CA. `order` còn phải ký lên dữ liệu handshake bằng private key, nên chỉ chép được certificate thì không giả làm `order` được.

## 2. API key và JWT vẫn phải gửi bí mật theo request

API key dễ làm nhất, nhưng thường sống rất lâu, và lọt vào log của proxy là bị dùng lại. JWT lấy qua client credentials đỡ hơn vì chỉ dùng lại được tới lúc hết hạn. mTLS không gửi bí mật nào, đổi lại bạn phải vận hành CA.

Ít service thì JWT là đủ. Đã có service mesh hoặc cần danh tính cho từng workload thì chọn mTLS.

## 3. Istio và Linkerd tự xoay certificate

Proxy của mesh lo phần mTLS nên code ứng dụng không phải sửa. Certificate mặc định sống 24 giờ và được xoay trước hạn. Bạn viết được luật như chỉ `order` được gọi `payment`.

Istio mặc định vẫn nhận kết nối không mã hoá (`PERMISSIVE`); muốn bắt buộc mTLS thì chuyển sang `STRICT`.

## Câu hỏi nối tiếp

- **Vì sao không xác thực theo IP?** Pod được tạo lại là có IP mới, và IP cũ có thể được cấp cho service khác.
- **Certificate hết hạn thì sao?** Mọi cuộc gọi đều lỗi handshake. Cần xoay tự động và cảnh báo trước.
- **Bẫy:** Bỏ qua xác thực vì service chỉ chạy trong mạng nội bộ. Kẻ chiếm được một pod sẽ gọi được mọi service.
