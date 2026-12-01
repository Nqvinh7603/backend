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
  why: "Sau handshake, dữ liệu dùng khoá phiên đối xứng, CPU hiện đại mã hoá gần như miễn phí. Chi phí nằm ở handshake, nên giữ kết nối (keep-alive, pool) để chỉ trả một lần."
---

## Trả lời ngắn

**HTTPS là HTTP chạy trên TLS**: cùng request/response, nhưng dữ liệu được **mã hoá**, **toàn vẹn** và server được **xác thực bằng certificate**. TLS 1.3 handshake chỉ tốn **1 RTT**, sau đó dùng **khoá phiên đối xứng**.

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

1. HTTP gửi **plaintext**, ai trên đường truyền cũng đọc và sửa được; TLS thêm **mã hoá, toàn vẹn, xác thực server**.
2. TLS 1.3: **1 RTT**, ECDHE cho **forward secrecy**; chi phí chính là **handshake**, không phải mã hoá.
3. TLS dừng ở load balancer thì app cấu hình **forwarded headers** và **chỉ tin proxy** của mình.

## 1. TLS 1.3 handshake gồm gì?

1. **ClientHello**: phiên bản, cipher suite, key share (ECDHE), **SNI** chứa hostname.
2. **ServerHello + Certificate + Finished**: server chọn cipher, gửi key share, certificate và chữ ký chứng minh nắm private key.
3. **Client verify**: chain tới CA tin cậy, hostname, hạn dùng; hai bên tính ra cùng khoá phiên từ ECDHE.
4. **Dữ liệu** mã hoá bằng khoá đối xứng (AES-GCM, ChaCha20): nhanh, nên chi phí chính là handshake.

**Forward secrecy**: lộ private key sau này cũng không giải mã được traffic cũ.

## 2. TLS cho ta những gì?

- **Confidentiality** (bí mật): người ngoài không đọc được.
- **Integrity** (toàn vẹn): sửa trên đường là bị phát hiện.
- **Authentication** (xác thực): đúng là server đó. **Mutual TLS** thêm xác thực client.

## 3. TLS dừng ở load balancer thì app phải lưu ý gì?

LB/ingress giữ certificate, giải mã, rồi chuyển HTTP vào app:

- App thấy scheme `http` và IP của LB, nên phải tin **`X-Forwarded-Proto`, `X-Forwarded-For`**. Spring Boot: `server.forward-headers-strategy=framework` (từ Boot 4.2 là `server.request.header.forwarded.strategy`). Thiếu thì redirect sai sang `http://`, cookie `Secure` hỏng.
- **Chỉ tin header từ proxy tin cậy**, tránh client giả IP.
- Đoạn LB → app là plaintext; dữ liệu nhạy cảm hoặc zero-trust thì re-encrypt hoặc **mTLS** (service mesh).

## Câu hỏi nối tiếp

- **Certificate hết hạn thì sao?** Client từ chối handshake; cần cảnh báo và tự gia hạn (cert-manager, ACME).
- **0-RTT của TLS 1.3 có rủi ro?** Dữ liệu 0-RTT có thể bị replay; chỉ dùng cho request idempotent.
- **Session resumption để làm gì?** Bỏ bớt bước handshake cho kết nối lặp lại, giảm độ trễ.
- **Bẫy:** "HTTPS giấu được URL." Hostname vẫn lộ qua SNI/DNS; chỉ path, query, header và body được mã hoá.
