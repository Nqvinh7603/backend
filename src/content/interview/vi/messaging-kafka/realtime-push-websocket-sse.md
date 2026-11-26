---
title: "Polling, long polling, SSE và WebSocket khác nhau thế nào, và đẩy realtime cho rất nhiều người xem ra sao?"
level: junior
access: pro
order: 40
tags: [websocket, sse, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull]
---

## Trả lời ngắn

Polling: client hỏi định kỳ, đơn giản nhưng tốn request và trễ theo chu kỳ. Long polling: server giữ request đến khi có dữ liệu hoặc timeout. SSE: một kết nối HTTP một chiều server → client, tự reconnect, hợp cho feed/notification. WebSocket: kênh hai chiều, full-duplex, hợp chat, game, trading. Khi đẩy cho rất nhiều người, phần khó không nằm ở giao thức mà ở fan-out và giữ hàng trăm nghìn kết nối.

## Giải thích sâu

| | Polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Chiều | Client hỏi | Client hỏi | Server → client | Hai chiều |
| Latency | Chu kỳ poll | Gần realtime | Realtime | Realtime |
| Hạ tầng | HTTP thường | HTTP thường | HTTP, qua proxy dễ | Cần proxy hỗ trợ Upgrade |
| Reconnect | Không cần | Tự làm | Có sẵn (`Last-Event-ID`) | Tự làm |

Chọn SSE khi chỉ cần server đẩy xuống (giá cổ phiếu, thông báo, tiến độ job) vì nó là HTTP thuần, dễ qua load balancer, có resume. Chọn WebSocket khi client cũng gửi lên liên tục.

### Đẩy order book cho hàng trăm nghìn người xem

- Gateway giữ kết nối (Netty, Spring WebFlux) tách khỏi service nghiệp vụ; mỗi node giữ khoảng 50K–100K kết nối tuỳ RAM và tần suất.
- Nguồn cập nhật đi qua broker (Kafka hoặc Redis Pub/Sub); mỗi gateway subscribe theo symbol và fan-out cho client của nó.
- Gộp và giảm tần suất: gửi snapshot/diff mỗi 100–250 ms thay vì từng thay đổi; client chậm thì bỏ bớt bản cũ (conflation), không xếp hàng vô hạn.
- Vận hành: tăng giới hạn file descriptor, heartbeat/ping để dọn kết nối chết, load balancer sticky hoặc L4, và khi deploy phải drain dần để tránh hàng triệu client reconnect cùng lúc (thêm jitter khi reconnect).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: scale WebSocket lên một triệu kết nối cần lo gì? Bộ nhớ mỗi kết nối, fan-out giữa node, reconnect storm.
- Ý Senior: tách "giữ kết nối" và "logic nghiệp vụ" để scale độc lập.
- **Hiểu lầm thường gặp:** WebSocket luôn tốt hơn SSE. Với luồng một chiều, SSE đơn giản và thân thiện hạ tầng hơn.
