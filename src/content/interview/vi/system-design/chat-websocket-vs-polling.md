---
title: "Vì sao ứng dụng chat dùng WebSocket thay vì polling, và làm sao tin gửi lại không hiện hai lần?"
level: mid
access: pro
order: 520
subtopic: classic-designs
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord, http-vs-websocket]
---

## Trả lời ngắn

**Polling** bắt client hỏi liên tục: phần lớn request rỗng, độ trễ bằng chu kỳ hỏi. **WebSocket** giữ một kết nối hai chiều lâu dài nên server **đẩy tin ngay** (vài chục ms), overhead mỗi tin vài byte. Chống tin trùng khi gửi lại: client sinh **`client_message_id`** (nonce) cho mỗi tin, server **dedup** theo nó.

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

## Tóm tắt

- Polling tốn request rỗng, trễ bằng chu kỳ; WebSocket đẩy ngay.
- WebSocket stateful: cần gateway, heartbeat, reconnect.
- Dedup bằng `client_message_id`; id và thứ tự do server cấp.

## Câu hỏi nối tiếp

- **Gửi tin qua WebSocket hay REST?** Nhiều hệ thống gửi qua REST (dễ retry, rate limit, auth) và chỉ nhận qua WebSocket.
- **Kết nối "ma" sau NAT/proxy?** Heartbeat và timeout để phát hiện, dọn.
- **Bẫy:** "TCP đảm bảo tin không trùng." TCP chỉ đảm bảo trong một kết nối; retry ở tầng ứng dụng qua kết nối mới vẫn gửi hai lần.

::::deep[Cách lưu dedup và khi nào hết hạn]
Hai cách: **unique constraint** `(channel_id, client_message_id)` trong bảng tin nhắn (bền, nhưng tốn index vĩnh viễn), hoặc **cache dedup** vài phút trong Redis (`SET key NX EX 300`), vì retry chỉ xảy ra trong cửa sổ ngắn sau khi gửi. Khi trùng, trả về đúng tin đã tạo (cùng server id) để client gộp hai bản thành một.
::::
