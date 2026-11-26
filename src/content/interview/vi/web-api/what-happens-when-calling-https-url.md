---
title: "Chuyện gì xảy ra khi service của bạn gọi https://api.example.com/orders?"
level: junior
access: free
order: 10
tags: [http, dns, tcp, tls]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, web-va-rest-api]
related: [http-vs-https-tls-handshake, tcp-time-wait-connection-reset, timeout-budget-sync-service-calls]
---

## Trả lời ngắn

Client (một chương trình, không phải cái máy) phân tích URL, phân giải DNS ra IP, mở kết nối TCP tới cổng 443, bắt tay TLS, rồi gửi HTTP request và đọc response. Mỗi bước có thể chậm hoặc lỗi riêng, nên cần timeout riêng: connect timeout cho bước TCP, read timeout cho lúc chờ dữ liệu.

## Giải thích sâu

### Các bước
1. **Phân tích URL**: scheme `https`, host `api.example.com`, port mặc định 443, path `/orders`. URL là một loại URI (định danh tài nguyên kèm cách truy cập); URI rộng hơn, ví dụ `urn:isbn:...` là URI nhưng không phải URL.
2. **DNS**: tra cache của JVM/OS, rồi resolver. JVM cache DNS theo `networkaddress.cache.ttl` — cache quá lâu là lý do service không theo kịp khi IP đổi.
3. **TCP 3-way handshake**: SYN → SYN-ACK → ACK, tốn 1 RTT. Connect timeout giới hạn bước này.
4. **TLS handshake**: thoả thuận cipher, server gửi certificate, client verify chain và hostname (SNI), trao đổi khoá. TLS 1.3 tốn 1 RTT.
5. **HTTP**: gửi request line, header, body; server xử lý; client đọc response. Read (socket) timeout là thời gian tối đa giữa hai lần nhận dữ liệu, không phải tổng thời gian request.
6. **Tái sử dụng kết nối**: keep-alive / connection pool giữ kết nối cho request sau, bỏ qua bước 2–4.

### Timeout trong Java
```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5)) // giới hạn chờ response
    .build();
```

Connect timeout nên ngắn (vài trăm ms tới 2s) vì host sống trả SYN-ACK rất nhanh; read timeout phụ thuộc độ trễ thực tế của API (p99).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu được số RTT: TCP 1 + TLS 1.3 1 + HTTP 1 — giải thích vì sao connection pool quan trọng với gọi liên service.
- Hỏi tiếp: connect timeout xảy ra khi nào? Host không tồn tại, firewall drop SYN, backlog đầy. "Connection refused" thì trả về ngay (cổng không ai nghe).
- Senior: read timeout không phải deadline tổng; server nhỏ giọt từng byte vẫn giữ được request mãi — cần thêm deadline tổng.
- **Hiểu lầm thường gặp:** "server" là cái máy. Server là chương trình lắng nghe cổng; một máy chạy nhiều server, và một service vừa là server vừa là client khi gọi service khác.
