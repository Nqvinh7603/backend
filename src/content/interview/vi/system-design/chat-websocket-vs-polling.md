---
title: "Vì sao ứng dụng chat dùng WebSocket thay vì polling, và làm sao tin gửi lại không hiện hai lần?"
level: mid
access: pro
order: 530
subtopic: classic-designs
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord]
---

## Trả lời ngắn

**Polling** bắt client hỏi liên tục: phần lớn request rỗng, độ trễ bằng chu kỳ hỏi. **WebSocket** giữ một kết nối hai chiều lâu dài nên server **đẩy tin ngay** (vài chục ms), overhead mỗi tin vài byte. Chống tin trùng khi gửi lại: client sinh **`client_message_id`** (nonce) cho mỗi tin, server **dedup** theo nó.

## 1. Các cách nhận tin so với nhau thế nào?

| | Short polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Hướng | Client hỏi | Client hỏi, server giữ | Server → client | Hai chiều |
| Độ trễ | Bằng chu kỳ | Thấp | Thấp | Thấp |
| Chi phí | Nhiều request rỗng | Một request mỗi tin | Một kết nối | Một kết nối |
| Hợp với | Dashboard ít đổi | Fallback | Thông báo, feed live | Chat, game, presence |

## 2. Chênh lệch ở quy mô lớn ra sao?

- 10 triệu client polling mỗi 2 giây = **5 triệu request/s**, chủ yếu rỗng.
- WebSocket: chỉ giữ kết nối (một gateway node giữ ~**50–100K** kết nối) và gửi khi có tin.
- Đổi lại WebSocket là **stateful**: gateway riêng, load balancer hỗ trợ kết nối dài, heartbeat, reconnect/resume.

## 3. Chống tin trùng khi mạng chập chờn?

```text
client gửi tin (client_message_id = "c-81f…") → mất ack → gửi lại
server: UNIQUE (channel_id, client_message_id)
lần 2 → trả lại tin đã tạo, không tạo mới
```

- Client dùng id đó để **thay tin "đang gửi"** bằng tin đã xác nhận.
- Thứ tự và id chính thức (Snowflake) do **server cấp**.

## 4. Reconnect rồi lấy tin bị lỡ thế nào?

`GET /channels/{id}/messages?after={last_id}` để tải bù.

## Tóm tắt

- Polling tốn request rỗng, trễ bằng chu kỳ; WebSocket đẩy ngay.
- SSE là lựa chọn nhẹ hơn khi chỉ cần server → client.
- WebSocket stateful: cần gateway, heartbeat, reconnect.
- Dedup bằng `client_message_id`; id và thứ tự do server cấp.

## Câu hỏi nối tiếp

- **Gửi tin qua WebSocket hay REST?** Nhiều hệ thống gửi qua REST (dễ retry, rate limit, auth) và chỉ nhận qua WebSocket.
- **Kết nối "ma" sau NAT/proxy?** Heartbeat và timeout để phát hiện, dọn.
- **Bẫy:** "TCP đảm bảo tin không trùng." TCP chỉ đảm bảo trong một kết nối; retry ở tầng ứng dụng qua kết nối mới vẫn gửi hai lần.

::::deep[Cách lưu dedup và khi nào hết hạn]
Hai cách: **unique constraint** `(channel_id, client_message_id)` trong bảng tin nhắn (bền, nhưng tốn index vĩnh viễn), hoặc **cache dedup** vài phút trong Redis (`SET key NX EX 300`), vì retry chỉ xảy ra trong cửa sổ ngắn sau khi gửi. Khi trùng, trả về đúng tin đã tạo (cùng server id) để client gộp hai bản thành một.
::::
