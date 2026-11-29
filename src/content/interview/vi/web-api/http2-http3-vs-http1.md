---
title: "HTTP/2 cải thiện gì so với HTTP/1.1, và HTTP/3 giải quyết thêm vấn đề gì?"
level: mid
access: free
order: 150
subtopic: http-network
tags: [http2, http3, performance, protocol]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [rest-vs-grpc-vs-graphql, l4-vs-l7-load-balancer, what-happens-when-calling-https-url]
---

## Trả lời ngắn

**HTTP/1.1** là text, mỗi connection chỉ xử lý **một request tại một thời điểm**, nên browser mở 6 connection mỗi host và vẫn bị **head-of-line blocking** (request sau phải chờ request trước). **HTTP/2** dùng frame nhị phân, **multiplexing** nhiều stream trên một TCP connection, nén header bằng HPACK. **HTTP/3** chạy trên **QUIC (UDP)**: bỏ head-of-line blocking ở tầng TCP, handshake nhanh hơn, giữ connection khi client đổi mạng.

## 1. Ba phiên bản khác nhau thế nào?

| Tiêu chí | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Định dạng | Text | Frame nhị phân | Frame nhị phân |
| Đồng thời | 1 request/connection | Nhiều stream/connection | Nhiều stream độc lập |
| Header | Gửi lặp nguyên văn | HPACK | QPACK |
| Transport | TCP | TCP | QUIC trên UDP |
| HOL blocking | Tầng HTTP | Tầng TCP | Không (theo stream) |
| Handshake | TCP + TLS | TCP + TLS | 1 RTT (0-RTT khi resume) |

## 2. HTTP/2 còn head-of-line blocking ở đâu?

Multiplexing sửa HOL ở tầng HTTP, nhưng **TCP bảo đảm thứ tự byte**: mất một gói thì **mọi stream** trên connection chờ retransmit. Mạng di động mất gói nhiều thì HTTP/2 có thể tệ hơn nhiều connection HTTP/1.1. QUIC đánh số gói theo stream nên mất gói **chỉ chặn stream đó**.

## 3. Backend cần biết gì?

- **gRPC dựa trên HTTP/2**: streaming hai chiều, connection sống lâu, kéo theo vấn đề cân bằng tải theo connection.
- **Server push** của HTTP/2 gần như bị bỏ (Chrome đã gỡ); dùng `103 Early Hints`.
- **Trong data center** (ít mất gói), lợi ích chính của HTTP/2 là ít connection, header nhỏ; HTTP/3 không giúp mấy.
- **Spring Boot**: `server.http2.enabled=true` (h2 cần TLS, hoặc h2c nội bộ).

## Tóm tắt

- HTTP/1.1: một request/connection, HOL ở tầng HTTP.
- HTTP/2: multiplexing, HPACK, còn HOL ở tầng TCP.
- HTTP/3: QUIC trên UDP, HOL theo stream, giữ connection khi đổi mạng.
- Server push đã bị bỏ; dùng 103 Early Hints.

## Câu hỏi nối tiếp

- **HTTP/2 còn cần domain sharding, bundle file?** Không, các mẹo đó còn phản tác dụng với multiplexing.
- **HTTP/3 bật ở đâu?** Thường chỉ ở biên (CDN, LB); từ LB vào service vẫn HTTP/1.1 hoặc HTTP/2 vì UDP bị nhiều firewall hạn chế và tốn CPU hơn.
- **Đổi mạng Wi-Fi sang 4G giữ được connection?** Với QUIC có, nhờ connection ID không gắn với IP/port.
- **Bẫy:** "HTTP/2 loại bỏ hoàn toàn head-of-line blocking." Nó chỉ dời vấn đề xuống tầng TCP.
