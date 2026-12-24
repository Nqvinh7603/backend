---
title: "HTTP và HTTPS khác nhau thế nào, TLS handshake diễn ra ra sao?"
level: junior
access: free
order: 120
subtopic: http-network
tags: [https, tls, security]
posts: [web-va-rest-api, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, l4-vs-l7-load-balancer]
quiz:
  question: "Với TLS 1.3, chi phí chính của HTTPS so với HTTP nằm ở đâu?"
  options:
    - "Mã hoá bất đối xứng cho từng request, nên mỗi request chậm gấp đôi"
    - "Mã hoá từng byte dữ liệu, vì việc đó ngốn nhiều CPU"
    - "Handshake 1 RTT lúc mở kết nối; mã hoá đối xứng sau đó rất rẻ"
    - "Handshake 3 RTT cho mỗi request, kể cả khi dùng keep-alive"
  answer: 2
  why: "Sau handshake, dữ liệu dùng session key đối xứng, CPU hiện đại mã hoá gần như miễn phí. Chi phí nằm ở handshake, nên giữ kết nối (keep-alive, pool) để chỉ trả một lần."
  wrong:
    - "Mã hoá bất đối xứng chỉ dùng trong handshake. Sau đó mọi request dùng session key đối xứng."
    - "Mã hoá đối xứng như AES được CPU tăng tốc bằng phần cứng, nên chi phí theo từng byte rất nhỏ."
    - "Handshake TLS 1.3 chỉ 1 RTT và làm một lần cho mỗi kết nối. Keep-alive dùng lại kết nối nên không handshake lại."
---

## Trả lời ngắn

**HTTPS là HTTP chạy trên TLS**: dữ liệu được **mã hoá**, **không bị sửa lén**, server được **xác minh bằng certificate**. TLS 1.3 handshake tốn **1 lượt đi-về**.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: ClientHello, key share, SNI
  S->>C: ServerHello, certificate, Finished
  Note over C: verify certificate, tính khoá phiên
  C->>S: Finished + HTTP request mã hoá
  S->>C: HTTP response mã hoá
```




**3 ý phải nói:**

1. HTTP gửi chữ trần.
2. Chi phí chính là handshake.
3. TLS dừng ở LB: cấu hình forwarded headers.

## 1. TLS 1.3 handshake thế nào?

Giống hai người lạ lần đầu gặp: xem giấy tờ (certificate), thống nhất mật mã chung, rồi từ đó nói chuyện bằng mật mã.

1. **ClientHello**: client gửi phiên bản, cách mã hoá, phần khoá, tên host (SNI).
2. **ServerHello + Certificate**: server gửi certificate và phần khoá của mình.
3. **Client kiểm certificate** (CA tin cậy, đúng tên, còn hạn); hai bên tính ra cùng session key.
4. Dữ liệu sau đó mã hoá bằng **khoá đối xứng**, rất nhanh.

## 2. TLS cho ta những gì?

- **Bí mật**: người ngoài không đọc được.
- **Toàn vẹn**: sửa trên đường là bị phát hiện.
- **Xác thực**: đúng là server đó.

## 3. TLS dừng ở load balancer thì sao?

App thấy request là `http` từ IP của LB, nên phải đọc **`X-Forwarded-Proto`, `X-Forwarded-For`** (Spring Boot: cấu hình forward headers) và **chỉ tin proxy của mình**. Thiếu thì redirect sai sang `http://`.

## Câu hỏi nối tiếp

- **Certificate hết hạn thì sao?** Client từ chối kết nối; cần tự gia hạn (cert-manager, ACME).
- **Forward secrecy là gì?** Lộ private key sau này cũng không giải mã được dữ liệu cũ.
- **Bẫy:** "HTTPS giấu được URL." Tên host vẫn lộ qua SNI và DNS; chỉ path, header, body được mã hoá.
