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
  wrong:
    - "Nội dung không định danh được một lần gửi: người dùng gõ `ok` hai lần là hai tin thật, sẽ bị mất một."
    - "Polling cũng gửi tin bằng request HTTP, mất response thì client vẫn phải gửi lại. Đổi kênh không xoá được trùng."
    - "Chờ lâu hơn chỉ làm tin đến chậm. Nếu tin đã tới server mà ack bị mất thì gửi lại vẫn trùng."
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

1. Polling tốn request rỗng, WebSocket đẩy ngay.
2. WebSocket cần heartbeat, reconnect.
3. Dedup theo `client_message_id`.

## 1. Vì sao chat chọn WebSocket?

Giống chờ thư: polling là chạy ra hộp thư mỗi 2 phút, WebSocket là bưu tá bấm chuông khi có thư.

10 triệu client hỏi mỗi 2 giây là **5 triệu request/s**, hầu hết rỗng. WebSocket chỉ giữ kết nối (một node giữ ~50–100K), đổi lại là **stateful**: cần gateway riêng, **heartbeat** (gói ping định kỳ), reconnect.

## 2. Chống tin trùng khi mạng chập chờn?

```text
client gửi tin (client_message_id = "c-81f…") → mất ack → gửi lại cùng id
server: UNIQUE (channel_id, client_message_id)
lần 2 → trả lại tin đã tạo, không tạo mới
```

So nội dung tin là sai: người dùng có thể cố ý gửi hai tin giống nhau. **Id và thứ tự chính thức do server cấp**.

## 3. Reconnect rồi lấy tin bị lỡ?

Gọi `GET /channels/{id}/messages?after={last_id}` để tải bù.

## Câu hỏi nối tiếp

- **Gửi tin qua WebSocket hay REST?** Nhiều hệ thống gửi qua REST (dễ retry, auth), nhận qua WebSocket.
- **Kết nối "ma"?** Heartbeat và timeout để phát hiện, dọn.
- **Bẫy:** "TCP đảm bảo tin không trùng." Retry qua kết nối mới vẫn gửi hai lần.
