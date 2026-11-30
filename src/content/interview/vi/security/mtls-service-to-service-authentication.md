---
title: "Service gọi service xác thực nhau thế nào? mTLS là gì, khác API key và JWT ra sao?"
level: mid
access: free
order: 540
subtopic: spring-security-oauth
tags: [mtls, service-to-service, zero-trust, spiffe]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, ma-hoa-hash-va-chu-ky-so]
related: [http-vs-https-tls-handshake, oauth2-vs-oidc-authorization-code-pkce, authentication-vs-authorization-401-403]
---

## Trả lời ngắn

Gọi nội bộ không có người dùng, nên service phải chứng minh **"tôi là service A"**. Ba cách hay gặp: **API key** (đơn giản, yếu), **JWT client credentials** (token ngắn hạn từ authorization server), và **mTLS**: TLS **hai chiều**, **cả client lẫn server đều trình certificate** do CA nội bộ ký. mTLS cho danh tính mã hoá mạnh và mã hoá đường truyền cùng lúc; cái khó là **cấp và xoay vòng certificate**, thường giao cho **service mesh**.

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

## Tóm tắt

- Gọi nội bộ cũng cần xác thực (zero trust).
- mTLS: hai bên đều trình certificate; danh tính theo workload, không theo IP.
- API key yếu, JWT ở giữa, mTLS mạnh nhất nhưng cần PKI.
- Mesh tự động hoá certificate và policy.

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
