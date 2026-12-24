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
    - "Danh tính nằm trong certificate của workload. IP của pod đổi sau mỗi lần restart nên không dùng làm danh tính được."
---

## Trả lời ngắn

**mTLS** là TLS **hai chiều**: **cả client lẫn server trình certificate** do CA nội bộ ký, cho **danh tính mạnh** và **mã hoá**; khó ở chỗ **cấp và xoay certificate**.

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

## 1. mTLS khác TLS thường ở đâu?

Giống ra vào toà nhà: TLS thường là bạn kiểm thẻ của bảo vệ; mTLS là hai bên cùng kiểm thẻ của nhau.

- TLS thường: chỉ server chứng minh danh tính.
- mTLS: client cũng trình certificate, server kiểm CA ký.

## 2. So với API key và JWT?

| Cách | Bí mật gửi đi mỗi request? | Độ mạnh |
|---|---|---|
| API key | có, lộ ở log là bị dùng lại | yếu |
| JWT client credentials | token ngắn hạn | trung bình |
| mTLS | không, private key ở yên trên máy | mạnh, cần PKI |

## 3. Service mesh làm gì?

Istio, Linkerd tự bật mTLS giữa các service, cấp certificate sống vài giờ và tự xoay, cho viết luật như "chỉ `order` được gọi `payment`".

## Câu hỏi nối tiếp

- **Vì sao không xác thực theo IP?** IP đổi liên tục trong container, và kẻ trong mạng có thể giả mạo.
- **Certificate hết hạn thì sao?** Gọi lỗi hàng loạt; phải tự động xoay và cảnh báo trước hạn.
- **Bẫy:** "Mạng nội bộ nên không cần xác thực." Kẻ đã lọt vào mạng sẽ gọi được mọi service.
