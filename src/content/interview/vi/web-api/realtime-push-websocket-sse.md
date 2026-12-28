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
    - "Mỗi người xem gửi 10 request mỗi giây, phần lớn không có gì mới. Tải server nhân theo số người xem."
    - "Unary là client hỏi thì server mới trả, server không tự đẩy được. Browser còn cần thêm gRPC-Web."
---

## Trả lời ngắn

Polling hỏi theo chu kỳ, long polling giữ request tới khi có tin. SSE để server đẩy một chiều, WebSocket cho hai chiều. Đông người xem thì khó ở giữ kết nối và chia tin.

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

## 1. Polling 5 giây với 100.000 người xem

Trang tỉ số có 100.000 người mở, mỗi trang hỏi lại sau 5 giây, tức server nhận 20.000 request mỗi giây. Gần như mọi câu trả lời đều là "chưa có gì mới", mà người xem vẫn biết trễ tới 5 giây.

Long polling bớt phần thừa đó: server giữ request lại, có tin mới trả, rồi client gửi request tiếp. Nếu dữ liệu trễ vài chục giây vẫn ổn thì polling là đủ và dễ làm nhất.

## 2. SSE cho tỉ số, WebSocket cho chat

Người xem tỉ số không gửi gì lên, nên chọn SSE: một response HTTP không đóng, server ghi thêm từng sự kiện. Mất mạng thì trình duyệt tự nối lại và gửi `Last-Event-ID`, server còn giữ tin cũ thì gửi bù được.

Chat hay game thì client gửi lên liên tục, lúc này mới cần WebSocket.

## 3. Gateway và broker khi có hàng trăm nghìn kết nối

- Gateway giữ kết nối, tách khỏi service nghiệp vụ.
- Service gửi tin vào Kafka hoặc Redis Pub/Sub. Gateway nào cũng nhận đủ tin rồi chia cho client của mình.
- Gộp tin mỗi 100 tới 250 ms; client chậm thì bỏ bản cũ.
- Deploy từng gateway một, client chờ ngẫu nhiên rồi mới nối lại.

## Câu hỏi nối tiếp

- **SSE trên HTTP/1.1 có giới hạn gì?** Trình duyệt chỉ mở khoảng 6 kết nối mỗi domain. HTTP/2 không vướng mức này.
- **Vì sao tách gateway?** Để deploy code nghiệp vụ mà không làm rớt kết nối.
- **Bẫy:** Chọn WebSocket cho luồng một chiều thì phải tự viết phần nối lại và gửi bù, những thứ SSE hỗ trợ sẵn.
