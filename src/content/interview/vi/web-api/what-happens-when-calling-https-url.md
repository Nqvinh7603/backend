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
---

## Trả lời ngắn

Client (một **chương trình**) phân tích URL, **phân giải DNS** ra IP, mở **kết nối TCP** tới cổng 443, **bắt tay TLS**, rồi gửi **HTTP request** và đọc response. Mỗi bước có thể chậm hoặc lỗi riêng, nên cần **timeout riêng**.

```mermaid
flowchart TD
  U["phân tích URL"] --> D["DNS ra IP"]
  D --> T["TCP handshake, 1 RTT"]
  T --> S["TLS 1.3, 1 RTT"]
  S --> H["HTTP request, response"]
  P["connection pool"] -->|"request sau bỏ qua DNS, TCP, TLS"| H
```

**3 ý phải nói:**

1. **URL → DNS → TCP → TLS → HTTP**: TCP 1 RTT + TLS 1.3 1 RTT + HTTP 1 RTT.
2. **Connection pool / keep-alive** giữ kết nối, request sau bỏ qua DNS, TCP, TLS.
3. **Connect timeout** ngắn cho bước TCP, **read timeout** theo p99 lúc chờ dữ liệu, thêm **deadline tổng**.

## 1. Các bước lần lượt là gì?

1. **Phân tích URL**: scheme `https`, host `api.example.com`, port mặc định 443, path `/orders`.
2. **DNS**: tra cache của JVM/OS, rồi resolver. JVM cache theo `networkaddress.cache.ttl`; cache quá lâu là lý do service không theo kịp khi IP đổi.
3. **TCP 3-way handshake**: SYN → SYN-ACK → ACK, tốn **1 RTT**. Connect timeout giới hạn bước này.
4. **TLS handshake**: thoả thuận cipher, server gửi certificate, client verify chain và hostname (SNI), trao đổi khoá. TLS 1.3 tốn **1 RTT**.
5. **HTTP**: gửi request line, header, body; server xử lý; client đọc response.
6. **Tái sử dụng kết nối**: keep-alive / connection pool giữ kết nối, request sau bỏ qua bước 2–4.

## 2. Đặt timeout trong Java thế nào?

```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))       // bước TCP
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5))              // giới hạn chờ response
    .build();
```

- **Connect timeout** ngắn (vài trăm ms tới 2s): host sống trả SYN-ACK rất nhanh.
- **Read timeout** theo độ trễ thực tế của API (p99). Read (socket) timeout là thời gian tối đa **giữa hai lần nhận dữ liệu**, không phải tổng thời gian request.

## 3. URL khác URI thế nào?

**URL** là một loại **URI** (định danh tài nguyên) kèm cách truy cập. URI rộng hơn: `urn:isbn:...` là URI nhưng không phải URL.

## Câu hỏi nối tiếp

- **Connect timeout xảy ra khi nào?** Host không tồn tại, firewall drop SYN, backlog đầy. "Connection refused" thì trả về ngay (cổng không ai nghe).
- **Read timeout có đủ không?** Không: server nhỏ giọt từng byte vẫn giữ request mãi; cần thêm deadline tổng.
- **Vì sao connection pool quan trọng?** Tiết kiệm 2 RTT (TCP + TLS) và CPU handshake cho mỗi lời gọi liên service.
- **Bẫy:** "Server là cái máy." Server là chương trình lắng nghe cổng; một máy chạy nhiều server, và một service vừa là server vừa là client khi gọi service khác.
