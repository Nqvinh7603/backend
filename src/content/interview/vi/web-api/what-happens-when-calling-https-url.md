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

Client tra DNS để lấy IP, mở kết nối TCP tới cổng 443, làm TLS handshake rồi mới gửi HTTP request. Bước nào cũng có thể chậm, nên cần cả connect timeout lẫn timeout chờ response.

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
3. Đặt connect timeout ngắn.

## 1. Năm bước từ URL tới HTTP response

Trong code chỉ có một dòng `client.send(...)`, nhưng client phải làm xong bốn việc trước khi gửi được request:

1. Phân tích URL: giao thức `https`, host `api.example.com`, cổng 443, path `/orders`.
2. Tra DNS: xem cache của JVM, OS rồi hỏi DNS server.
3. Mở TCP: 3-way handshake, tốn 1 lượt đi-về (RTT).
4. TLS handshake: kiểm tra certificate và thống nhất khoá. TLS 1.3 tốn 1 RTT.
5. Gửi HTTP request, đọc response: ít nhất 1 RTT.

## 2. Connect timeout và request timeout trong `HttpClient`

```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))      // bước TCP
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5)).build();    // chờ response
```

Host tắt thì `connectTimeout` báo lỗi sau 2 giây. Server nhận kết nối nhưng không trả lời thì `timeout` dừng ở giây thứ 5. Không đặt cả hai thì thread có thể chờ rất lâu.

## 3. Connection pool bỏ qua DNS, TCP và TLS cho request sau

Giả sử một RTT là 50 ms. Lời gọi đầu cần 3 lượt cho TCP, TLS và HTTP, tức 150 ms chưa kể DNS và lúc server xử lý. Lời gọi sau lấy kết nối đang mở trong pool nên chỉ còn 50 ms.

`HttpClient` của Java tự giữ pool này, miễn là bạn dùng chung instance.

## Câu hỏi nối tiếp

- **Connect timeout xảy ra khi nào?** Khi host tắt hoặc không tới được, firewall bỏ gói, hoặc hàng chờ kết nối của server đầy.
- **Chỉ đặt read timeout có đủ không?** Không. Server gửi nhỏ giọt từng byte thì read timeout không bao giờ hết, cần thêm deadline tổng.
- **Bẫy:** Nghĩ server là cái máy thì khó giải thích số cổng. Server là chương trình nghe ở một cổng, một máy có thể chạy nhiều server.
