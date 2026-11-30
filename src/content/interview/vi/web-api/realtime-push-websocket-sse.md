---
title: "Polling, long polling, SSE và WebSocket khác nhau thế nào, và đẩy realtime cho rất nhiều người xem ra sao?"
level: junior
access: pro
order: 320
subtopic: protocols
tags: [websocket, sse, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, http-vs-websocket]
---

## Trả lời ngắn

**Polling**: client hỏi định kỳ, đơn giản nhưng tốn request và trễ theo chu kỳ. **Long polling**: server **giữ request** tới khi có dữ liệu hoặc timeout. **SSE** (Server-Sent Events): một kết nối HTTP **một chiều server → client**, tự reconnect, hợp feed/notification. **WebSocket**: kênh **hai chiều**, hợp chat, game, trading. Đẩy cho rất nhiều người thì phần khó **không ở giao thức** mà ở **fan-out và giữ hàng trăm nghìn kết nối**.

## 1. Bốn cách so với nhau thế nào?

| Tiêu chí | Polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Chiều | Client hỏi | Client hỏi | Server → client | Hai chiều |
| Latency | Chu kỳ poll | Gần realtime | Realtime | Realtime |
| Hạ tầng | HTTP thường | HTTP thường | HTTP, qua proxy dễ | Cần proxy hỗ trợ Upgrade |
| Reconnect | Không cần | Tự làm | Có sẵn (`Last-Event-ID`) | Tự làm |

## 2. SSE hay WebSocket?

- **SSE**: chỉ cần server đẩy xuống (giá cổ phiếu, thông báo, tiến độ job). HTTP thuần, dễ qua load balancer, có resume.
- **WebSocket**: client cũng **gửi lên liên tục**.

WebSocket bắt đầu bằng một request HTTP `Upgrade` rồi giữ một kết nối TCP hai chiều. Handshake và so sánh với HTTP ở câu [HTTP và WebSocket khác nhau thế nào](/interview/web-api/http-vs-websocket/).

## 3. Đẩy order book cho hàng trăm nghìn người xem?

- **Gateway giữ kết nối** (Netty, Spring WebFlux) tách khỏi service nghiệp vụ; mỗi node khoảng **50K–100K kết nối** tuỳ RAM và tần suất.
- **Nguồn cập nhật qua broker** (Kafka hoặc Redis Pub/Sub); mỗi gateway subscribe theo symbol và fan-out cho client của nó.
- **Gộp và giảm tần suất**: snapshot/diff mỗi 100–250 ms thay vì từng thay đổi; client chậm thì **bỏ bản cũ** (conflation), không xếp hàng vô hạn.
- **Vận hành**: tăng giới hạn file descriptor, ping để dọn kết nối chết, load balancer sticky hoặc L4; deploy thì **drain dần**, reconnect có jitter để tránh reconnect storm.

## Tóm tắt

- Polling đơn giản, tốn; long polling gần realtime.
- SSE: một chiều, HTTP thuần, tự reconnect.
- WebSocket: hai chiều.
- Quy mô lớn: tách gateway kết nối, fan-out qua broker, conflation.
- Deploy phải drain dần, reconnect có jitter.

## Câu hỏi nối tiếp

- **Một triệu kết nối WebSocket cần lo gì?** Bộ nhớ mỗi kết nối, fan-out giữa các node, reconnect storm.
- **Vì sao tách gateway?** "Giữ kết nối" và "logic nghiệp vụ" scale độc lập.
- **SSE trên HTTP/1.1 có giới hạn gì?** Trình duyệt chỉ mở khoảng **6 kết nối mỗi domain**, nên mở nhiều tab là hết chỗ; qua HTTP/2 thì các stream dùng chung một kết nối.
- **Bẫy:** "WebSocket luôn tốt hơn SSE." Với luồng một chiều, SSE đơn giản và thân thiện hạ tầng hơn.

::::deep[Mỗi cách hợp với bài toán thật nào]
| Cách | Ví dụ hợp | Vì sao |
|---|---|---|
| Polling 10–30 giây | Trạng thái đơn giao đồ ăn, tiến độ export | Ít người xem, chấp nhận trễ, không cần hạ tầng mới |
| Long polling | Fallback khi proxy công ty chặn kết nối dài | Chỉ cần HTTP thường; timeout mỗi 20–30 giây rồi hỏi lại |
| SSE | Trả lời từng chữ của chatbot LLM, bảng tỉ số, thông báo | Một chiều, có `id:` để nối lại đúng chỗ |
| WebSocket | Chat, game nhiều người, con trỏ khi sửa chung tài liệu | Client gửi lên liên tục với độ trễ thấp |

Short polling ở 100K người dùng, mỗi 5 giây một lần, đã là **20K request/giây** mà phần lớn trả "không có gì mới".
::::
