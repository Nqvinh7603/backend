---
title: "Polling, long polling, SSE và WebSocket khác nhau thế nào, và đẩy realtime cho rất nhiều người xem ra sao?"
level: junior
access: pro
order: 320
subtopic: protocols
tags: [websocket, sse, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, http-vs-websocket]
quiz:
  question: "Trang tỉ số trực tiếp: server đẩy cập nhật một chiều tới người xem, client không gửi gì lên. Chọn gì đơn giản nhất?"
  options:
    - "WebSocket, vì chỉ WebSocket cho server chủ động đẩy dữ liệu"
    - "Polling mỗi 100 ms để gần realtime nhất có thể"
    - "Một lời gọi gRPC unary từ browser cho mỗi lần cập nhật"
    - "SSE: HTTP thuần, tự reconnect với `Last-Event-ID`"
  answer: 3
  why: "Chỉ cần đẩy một chiều thì SSE đủ: chạy trên HTTP thường, trình duyệt tự nối lại và nhận tiếp từ `Last-Event-ID`. WebSocket để dành khi client cũng gửi liên tục."
  wrong:
    - "SSE và long polling cũng cho server đẩy dữ liệu. WebSocket chỉ cần khi client cũng phải gửi liên tục."
    - "Mỗi người xem bắn 10 request mỗi giây, phần lớn không có gì mới. Tải server nhân theo số người xem."
    - "Unary là client hỏi thì server mới trả, server không tự đẩy được. Browser còn cần thêm gRPC-Web."
---

## Trả lời ngắn

**Polling** hỏi định kỳ, **long polling** chờ tới khi có tin, **SSE** đẩy **một chiều**, **WebSocket** **hai chiều**. Quy mô lớn thì khó ở **giữ kết nối và chia tin**.

```mermaid
flowchart TD
  Q{"cần realtime?"} -->|"trễ vài chục giây ổn"| P["polling"]
  Q -->|"có"| D{"client gửi lên liên tục?"}
  D -->|"không, chỉ server đẩy"| S["SSE"]
  D -->|"có"| W["WebSocket"]
  S --> F["quy mô lớn: fan-out<br/>qua broker"]
  W --> F
```




**3 ý phải nói:**

1. Polling tốn request.
2. SSE một chiều, WebSocket hai chiều.
3. Tách gateway, chia tin qua broker.

## 1. Bốn cách so với nhau thế nào?

Giống hỏi bưu điện: polling là chạy ra hỏi mỗi giờ, long polling là đứng chờ tới khi có thư, SSE là đăng ký nhận báo về nhà, WebSocket là gọi điện hai chiều.

| | Polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Chiều | Client hỏi | Client hỏi | Server → client | Hai chiều |
| Độ trễ | Theo chu kỳ | Gần tức thì | Tức thì | Tức thì |
| Tự nối lại | Không cần | Tự làm | Có sẵn | Tự làm |

## 2. SSE hay WebSocket?

- **SSE**: chỉ cần server đẩy xuống (tỉ số, thông báo, chatbot trả lời từng chữ). HTTP thường, tự nối lại với `Last-Event-ID`.
- **WebSocket**: client cũng gửi lên liên tục (chat, game).

## 3. Đẩy cho hàng trăm nghìn người xem?

- **Gateway giữ kết nối** tách khỏi service nghiệp vụ.
- **Tin cập nhật đi qua broker** (Kafka, Redis Pub/Sub), mỗi gateway chia lại cho client của nó.
- **Gộp tin** mỗi 100–250 ms; client chậm thì bỏ bản cũ.
- **Deploy** từ từ, client nối lại có độ trễ ngẫu nhiên.

## Câu hỏi nối tiếp

- **SSE trên HTTP/1.1 có giới hạn gì?** Trình duyệt chỉ mở khoảng 6 kết nối mỗi domain; HTTP/2 thì không lo.
- **Vì sao tách gateway?** "Giữ kết nối" và "logic nghiệp vụ" scale riêng.
- **Bẫy:** "WebSocket luôn tốt hơn SSE." Luồng một chiều thì SSE đơn giản hơn.
