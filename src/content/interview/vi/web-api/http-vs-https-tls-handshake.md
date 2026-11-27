---
title: "HTTP và HTTPS khác nhau thế nào, TLS handshake diễn ra ra sao?"
level: junior
access: free
order: 20
tags: [https, tls, security]
posts: [web-va-rest-api, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, l4-vs-l7-load-balancer]
---

## Trả lời ngắn

HTTPS là HTTP chạy trên TLS: cùng ngữ nghĩa request/response nhưng dữ liệu được mã hoá, toàn vẹn và server được xác thực bằng certificate. TLS handshake thoả thuận thuật toán, xác thực certificate, rồi sinh khoá phiên đối xứng; TLS 1.3 chỉ tốn 1 RTT. HTTP gửi plaintext nên ai trên đường truyền cũng đọc và sửa được.

## Giải thích sâu

### TLS 1.3 handshake
1. **ClientHello**: phiên bản, cipher suite hỗ trợ, key share (ECDHE), SNI chứa hostname.
2. **ServerHello + Certificate + Finished**: server chọn cipher, gửi key share, certificate và chữ ký chứng minh nắm private key.
3. Client verify chain tới CA tin cậy, kiểm hostname, hạn dùng; hai bên tính ra cùng khoá phiên từ ECDHE (forward secrecy: lộ private key sau này không giải mã được traffic cũ).
4. Dữ liệu ứng dụng được mã hoá bằng khoá đối xứng (AES-GCM, ChaCha20) — nhanh, nên chi phí chính của TLS là handshake chứ không phải mã hoá.

### TLS termination ở load balancer
Thường LB/ingress giữ certificate và giải mã, rồi chuyển HTTP (hoặc TLS lại) vào app. Hệ quả cho ứng dụng:
- App thấy scheme `http` và IP của LB → phải tin header `X-Forwarded-Proto`, `X-Forwarded-For` (Spring Boot: `server.forward-headers-strategy=framework`; từ Boot 4.2 là `server.request.header.forwarded.strategy`), nếu không redirect sẽ sai sang `http://`, cookie `Secure` hỏng.
- Chỉ tin các header đó từ proxy tin cậy, tránh client giả IP.
- Đoạn LB → app là plaintext; với dữ liệu nhạy cảm hoặc zero-trust dùng re-encrypt hoặc mTLS (service mesh).

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt: mã hoá (confidentiality), toàn vẹn (integrity), xác thực server (authentication). Mutual TLS thêm xác thực client.
- Hỏi tiếp: certificate hết hạn thì sao? Client từ chối handshake — cần cảnh báo hết hạn và tự gia hạn (cert-manager, ACME).
- Senior: session resumption / 0-RTT của TLS 1.3 giảm độ trễ, nhưng dữ liệu 0-RTT có thể bị replay — chỉ dùng cho request idempotent.
- **Hiểu lầm thường gặp:** HTTPS giấu được URL. Hostname vẫn lộ qua SNI/DNS; chỉ path, query, header và body được mã hoá.
