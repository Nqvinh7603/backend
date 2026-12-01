---
title: "Service gọi service xác thực nhau thế nào? mTLS là gì, khác API key và JWT ra sao?"
level: mid
access: free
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
---

## Trả lời ngắn

Gọi nội bộ vẫn phải chứng minh **"tôi là service A"**. **mTLS** là TLS **hai chiều**: **cả client lẫn server trình certificate** do CA nội bộ ký, cho danh tính mạnh và mã hoá đường truyền cùng lúc; cái khó là **cấp và xoay certificate**, thường giao cho **service mesh**.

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

1. Zero trust: gọi nội bộ cũng xác thực; danh tính theo **workload** (certificate), **không theo IP**.
2. **API key** yếu (bí mật gửi mỗi request), **JWT client credentials** ở giữa, **mTLS** mạnh nhất vì **private key không rời máy**, nhưng cần PKI.
3. **Service mesh** (Istio, Linkerd) tự làm mTLS, cấp certificate **SPIFFE** sống vài giờ, tự xoay, và cho viết policy "chỉ `order` gọi `payment`".

## 1. mTLS khác TLS thường ở đâu?

| | TLS thường (HTTPS) | mTLS |
|---|---|---|
| Ai trình certificate | Chỉ server | Cả hai bên |
| Server biết client là ai | Không, phải dựa vào token | Có, từ certificate |
| Dùng ở | Browser → website | Service → service |

Trong handshake, server gửi `CertificateRequest`; client gửi certificate và **chứng minh giữ private key**. Danh tính gắn với certificate, **không gắn với IP**, hợp Kubernetes nơi IP pod đổi liên tục.

## 2. So với API key và JWT?

| | API key | JWT (client credentials) | mTLS |
|---|---|---|---|
| Bí mật dùng chung | Có, gửi mỗi request | Client secret để xin token | Không; private key không rời máy |
| Hết hạn | Thường không | Vài phút | Certificate ngắn hạn (giờ, ngày) |
| Mã hoá đường truyền | Cần TLS riêng | Cần TLS riêng | Có sẵn |
| Vận hành | Dễ nhất | Cần authorization server | Cần PKI, xoay vòng tự động |

## 3. Service mesh làm gì cho mTLS?

- Sidecar hoặc proxy theo node (Istio, Linkerd) **tự làm mTLS** thay ứng dụng; ứng dụng vẫn gọi HTTP thường.
- Certificate cấp tự động theo chuẩn **SPIFFE** (`spiffe://cluster/ns/shop/sa/order`), sống vài giờ, tự xoay.
- Có thể viết policy: "chỉ `order` được gọi `payment`".

## Câu hỏi nối tiếp

- **mTLS có cho biết user nào đang gọi?** Không, chỉ biết **service** nào. Danh tính user đi kèm bằng JWT từ gateway; thực tế hay dùng **cả hai**.
- **Không có mesh thì sao?** Spring Boot dùng **SSL bundle** (`spring.ssl.bundle.*`) và `server.ssl.client-auth=need`; certificate do cert-manager hoặc Vault PKI cấp và xoay.
- **Bẫy:** "Mạng nội bộ đã an toàn, gọi HTTP trần là đủ." Một pod bị chiếm là đọc và giả được mọi lời gọi trong cluster.

::::deep[Lỗi mTLS hay gặp và cách đọc]
- `PKIX path building failed`: truststore không có CA đã ký certificate bên kia.
- `bad_certificate` / `certificate_required`: server đòi certificate mà client không gửi (sai keystore, sai alias).
- Hết hạn hàng loạt cùng lúc: xoay vòng thủ công bị quên; certificate ngắn hạn tự động xoay chính là để tránh việc này.
- Certificate đúng nhưng bị từ chối: SAN không khớp tên host đang gọi.

`openssl s_client -connect payment:8443 -cert client.pem -key client.key` cho thấy chuỗi certificate và lỗi handshake cụ thể.
::::
