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

HTTPS là HTTP chạy trên TLS. Dữ liệu được mã hoá, bị sửa trên đường thì phát hiện được, và certificate chứng minh đúng server. Handshake của TLS 1.3 tốn một lượt đi về.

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

## 1. HTTP để lộ cookie đăng nhập trên đường truyền

Ai bắt được gói tin trên cùng mạng Wi-Fi với một trang `http://` sẽ đọc được nguyên header `Cookie`, đủ để đăng nhập thay người dùng. Với HTTPS, họ chỉ thấy dữ liệu mã hoá, và gói bị sửa thì bên nhận từ chối.

## 2. Các bước của TLS 1.3 handshake

1. Client gửi `ClientHello`, gồm thuật toán hỗ trợ, phần khoá và tên host (SNI).
2. Server trả `ServerHello` với phần khoá của mình, kèm certificate.
3. Client kiểm certificate do CA tin cậy cấp, đúng tên host và còn hạn.
4. Hai bên tính ra cùng một khoá phiên để mã hoá mọi request.

Một lượt đi về mất 40 ms thì mở TCP tốn 40 ms, TLS thêm 40 ms. Sau đó mã hoá đối xứng rất rẻ vì CPU có lệnh riêng cho AES. Giữ kết nối bằng keep-alive hoặc pool thì nhiều request chỉ handshake một lần.

## 3. TLS dừng ở load balancer và `X-Forwarded-Proto`

Load balancer giải mã rồi gọi app bằng HTTP. App tưởng người dùng vào bằng `http` nên redirect nhầm về `http://`. Thông tin gốc nằm trong `X-Forwarded-Proto` và `X-Forwarded-For`; Spring Boot đọc chúng khi đặt `server.forward-headers-strategy`. Chỉ tin chúng khi đến từ proxy của mình, vì client nào cũng tự gửi được.

## Câu hỏi nối tiếp

- **Certificate hết hạn thì sao?** Client từ chối kết nối. Gia hạn tự động bằng ACME hoặc cert-manager.
- **Forward secrecy là gì?** Private key lộ về sau vẫn không giải mã được dữ liệu cũ.
- **Bẫy:** HTTPS mã hoá path, header và body, nhưng tên host thường vẫn lộ qua DNS và SNI.
