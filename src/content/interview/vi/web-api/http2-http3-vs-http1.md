---
title: "HTTP/2 cải thiện gì so với HTTP/1.1, và HTTP/3 giải quyết thêm vấn đề gì?"
level: mid
access: free
order: 130
tags: [http2, http3, performance, protocol]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [rest-vs-grpc-vs-graphql, l4-vs-l7-load-balancer, what-happens-when-calling-https-url]
---

## Trả lời ngắn

HTTP/1.1 là text, mỗi connection chỉ xử lý một request tại một thời điểm, nên browser mở 6 connection mỗi host và vẫn bị head-of-line blocking. HTTP/2 dùng frame nhị phân và multiplexing nhiều stream trên một TCP connection, nén header bằng HPACK. HTTP/3 chạy trên QUIC (UDP) để bỏ head-of-line blocking ở tầng TCP, handshake nhanh hơn (gộp TLS 1.3) và giữ connection khi client đổi mạng.

## Giải thích sâu

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Định dạng | Text | Frame nhị phân | Frame nhị phân |
| Đồng thời | 1 request/connection | Nhiều stream/connection | Nhiều stream độc lập |
| Header | Gửi lặp lại nguyên văn | HPACK | QPACK |
| Transport | TCP | TCP | QUIC trên UDP |
| HOL blocking | Tầng HTTP | Tầng TCP | Không (theo stream) |
| Handshake | TCP + TLS | TCP + TLS | 1 RTT (0-RTT khi resume) |

### Head-of-line blocking còn lại của HTTP/2
Multiplexing giải quyết HOL ở tầng HTTP, nhưng TCP bảo đảm thứ tự byte: mất một gói thì mọi stream trên connection đều chờ retransmit. Trên mạng di động mất gói nhiều, HTTP/2 có thể tệ hơn nhiều connection HTTP/1.1. QUIC đánh số gói theo stream nên mất gói chỉ chặn stream đó.

### Ý nghĩa cho backend
- gRPC dựa trên HTTP/2: streaming hai chiều, multiplexing, connection sống lâu — kéo theo vấn đề cân bằng tải theo connection.
- Server push của HTTP/2 gần như bị bỏ (Chrome đã gỡ); dùng `103 Early Hints` thay thế.
- Trong data center (mất gói thấp), lợi ích chính của HTTP/2 là ít connection và header nhỏ, không phải HTTP/3.
- Spring Boot: `server.http2.enabled=true` (cần TLS với h2, hoặc h2c nội bộ).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: HTTP/2 có cần domain sharding, bundle file như HTTP/1.1 không? Không, các mẹo đó còn phản tác dụng với multiplexing.
- Senior: HTTP/3 thường chỉ bật ở biên (CDN, LB); từ LB vào service vẫn là HTTP/1.1 hoặc HTTP/2 vì UDP bị nhiều firewall hạn chế và tốn CPU hơn.
- **Hiểu lầm thường gặp:** HTTP/2 loại bỏ hoàn toàn head-of-line blocking. Nó chỉ chuyển vấn đề xuống tầng TCP.
