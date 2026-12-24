---
title: "Chuyện gì xảy ra khi service của bạn gọi https://api.example.com/orders?"
level: junior
access: free
order: 110
subtopic: http-network
tags: [http, dns, tcp, tls]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, web-va-rest-api]
related: [http-vs-https-tls-handshake, tcp-time-wait-connection-reset, timeout-budget-sync-service-calls]
quiz:
  question: "Request thứ hai tới cùng `https://api.example.com` dùng lại connection từ pool keep-alive. Những bước nào được bỏ qua?"
  options:
    - "DNS, TCP handshake và TLS handshake; chỉ còn gửi HTTP request"
    - "Chỉ DNS; TCP và TLS handshake vẫn làm lại mỗi request"
    - "Chỉ TLS; DNS và TCP handshake vẫn làm lại mỗi request"
    - "Không bước nào, HTTPS bắt buộc handshake lại mỗi request"
  answer: 0
  why: "Connection trong pool đã qua DNS, TCP và TLS, nên request sau chỉ tốn khoảng 1 RTT cho HTTP. Đó là lý do pool và keep-alive giảm latency rõ rệt so với mở kết nối mới."
  wrong:
    - "Connection trong pool giữ nguyên cả TCP lẫn phiên TLS, nên hai handshake đó không làm lại."
    - "Dùng lại connection thì không mở TCP mới, nên cũng không cần tra DNS hay bắt tay TCP."
    - "Handshake là theo từng kết nối, không theo request. Keep-alive có mặt chính là để nhiều request đi chung một kết nối."
---

## Trả lời ngắn

Client **tra DNS** ra IP, mở **kết nối TCP** cổng 443, **TLS handshake**, rồi gửi **HTTP request**. Mỗi bước có thể chậm riêng nên cần **timeout riêng**.

```mermaid
flowchart TD
  U["phân tích URL"] --> D["DNS ra IP"]
  D --> T["TCP handshake, 1 RTT"]
  T --> S["TLS 1.3, 1 RTT"]
  S --> H["HTTP request, response"]
  P["connection pool"] -->|"request sau bỏ qua DNS, TCP, TLS"| H
```




**3 ý phải nói:**

1. URL → DNS → TCP → TLS → HTTP.
2. Pool bỏ qua DNS, TCP, TLS.
3. Connect timeout ngắn.

## 1. Các bước lần lượt là gì?

Giống gửi bưu phẩm: tra địa chỉ (DNS), gọi xác nhận có người nhận (TCP), kiểm tra danh tính (TLS), rồi mới giao hàng (HTTP).

1. **Phân tích URL**: `https`, host `api.example.com`, cổng 443, path `/orders`.
2. **DNS**: tra cache của JVM/OS, rồi hỏi DNS server.
3. **TCP**: 3-way handshake, tốn 1 lượt đi-về.
4. **TLS**: kiểm certificate, thống nhất khoá; TLS 1.3 tốn 1 lượt đi-về.
5. **HTTP**: gửi request, đọc response.

## 2. Đặt timeout trong Java thế nào?

```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))      // bước TCP
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5)).build();    // chờ response
```

## 3. Vì sao connection pool quan trọng?

Request sau dùng lại kết nối đã mở nên **bỏ qua DNS, TCP và TLS**, chỉ còn một lượt đi-về cho HTTP. Mỗi lời gọi tiết kiệm 2 lượt đi-về và CPU cho handshake.

## Câu hỏi nối tiếp

- **Connect timeout xảy ra khi nào?** Host tắt hoặc không tới được, firewall bỏ gói, hàng chờ đầy.
- **Read timeout có đủ không?** Không; server nhả từng byte vẫn giữ request mãi, cần thêm deadline tổng.
- **Bẫy:** "Server là cái máy." Server là chương trình nghe ở một cổng; một máy chạy nhiều server.
