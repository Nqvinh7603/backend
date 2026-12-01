---
title: "Vì sao ứng dụng chat dùng WebSocket thay vì polling, và làm sao tin gửi lại không hiện hai lần?"
level: mid
access: pro
order: 520
subtopic: classic-designs
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord, http-vs-websocket]
quiz:
  question: "Mạng chập chờn, client chat gửi lại một tin vì chưa nhận ack. Làm sao để tin không hiện hai lần?"
  options:
    - "Server so nội dung tin, trùng chữ thì bỏ qua"
    - "Client gắn `client_message_id`, server dedup theo id đó"
    - "Chuyển từ WebSocket sang polling để khỏi phải gửi lại"
    - "Client chờ 30 giây rồi mới gửi lại cho chắc"
  answer: 1
  why: "Client sinh `client_message_id` một lần và gửi lại nguyên id đó, server dedup bằng unique constraint. So nội dung sẽ chặn nhầm hai tin cố ý giống nhau như ok, ok."
---

## Trả lời ngắn

**Polling** bắt client hỏi liên tục: phần lớn request rỗng, trễ bằng chu kỳ hỏi. **WebSocket** giữ một kết nối hai chiều nên server **đẩy tin ngay**; chống trùng bằng **`client_message_id`** mà server **dedup**.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: mở WebSocket, giữ kết nối
  C->>S: gửi tin, client_message_id abc
  S-->>C: ack bị mất
  C->>S: gửi lại, cùng id abc
  S-->>C: dedup, trả đúng tin đã tạo
```

**3 ý phải nói:**

1. **Polling** tốn request rỗng, trễ bằng chu kỳ; **WebSocket** đẩy ngay (vài chục ms), overhead mỗi tin vài byte.
2. WebSocket **stateful**: cần gateway giữ kết nối, **heartbeat**, reconnect và tải bù tin bị lỡ.
3. Chống trùng: client sinh **`client_message_id`**, server **dedup** theo nó; **id và thứ tự do server cấp**.

## 1. Vì sao chat chọn WebSocket thay vì polling?

Polling trễ bằng chu kỳ hỏi và tốn request rỗng: 10 triệu client hỏi mỗi 2 giây là **5 triệu request/s**. WebSocket chỉ giữ kết nối (một gateway node giữ ~**50–100K**) và đẩy tin ngay, đổi lại là **stateful** nên cần gateway riêng, heartbeat, reconnect. So sánh đầy đủ các cách ở câu [HTTP và WebSocket khác nhau thế nào](/interview/web-api/http-vs-websocket/).

## 2. Chống tin trùng khi mạng chập chờn?

```text
client gửi tin (client_message_id = "c-81f…") → mất ack → gửi lại
server: UNIQUE (channel_id, client_message_id)
lần 2 → trả lại tin đã tạo, không tạo mới
```

- Client dùng id đó để **thay tin "đang gửi"** bằng tin đã xác nhận.
- Thứ tự và id chính thức (Snowflake) do **server cấp**.

## 3. Reconnect rồi lấy tin bị lỡ thế nào?

`GET /channels/{id}/messages?after={last_id}` để tải bù.

## Câu hỏi nối tiếp

- **Gửi tin qua WebSocket hay REST?** Nhiều hệ thống gửi qua REST (dễ retry, rate limit, auth) và chỉ nhận qua WebSocket.
- **Kết nối "ma" sau NAT/proxy?** Heartbeat và timeout để phát hiện, dọn.
- **Bẫy:** "TCP đảm bảo tin không trùng." TCP chỉ đảm bảo trong một kết nối; retry ở tầng ứng dụng qua kết nối mới vẫn gửi hai lần.

::::deep[Cách lưu dedup và khi nào hết hạn]
Hai cách: **unique constraint** `(channel_id, client_message_id)` trong bảng tin nhắn (bền, nhưng tốn index vĩnh viễn), hoặc **cache dedup** vài phút trong Redis (`SET key NX EX 300`), vì retry chỉ xảy ra trong cửa sổ ngắn sau khi gửi. Khi trùng, trả về đúng tin đã tạo (cùng server id) để client gộp hai bản thành một.
::::
