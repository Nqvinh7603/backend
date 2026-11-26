---
title: "Vì sao ứng dụng chat dùng WebSocket thay vì polling, và làm sao tin gửi lại không hiện hai lần?"
level: mid
access: pro
order: 190
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord]
---

## Trả lời ngắn

Polling bắt client hỏi liên tục: phần lớn request trả rỗng, độ trễ bằng chu kỳ hỏi, tốn kết nối và pin. WebSocket giữ một kết nối hai chiều lâu dài nên server đẩy tin ngay khi có (vài chục ms), overhead mỗi tin chỉ vài byte. Để tin gửi lại không bị nhân đôi, client sinh `client_message_id` (nonce) cho mỗi tin và server dedup theo nó; client cũng dùng id đó để thay tin "đang gửi" bằng tin đã xác nhận.

## Giải thích sâu

| | Short polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Hướng | Client hỏi | Client hỏi, server giữ | Server → client | Hai chiều |
| Độ trễ | Bằng chu kỳ | Thấp | Thấp | Thấp |
| Chi phí | Rất nhiều request rỗng | Một request mỗi tin | Một kết nối | Một kết nối |
| Hợp với | Dashboard ít đổi | Fallback | Thông báo, feed live | Chat, game, presence |

Ví dụ: 10 triệu client polling mỗi 2 giây là 5 triệu request/s chủ yếu rỗng; với WebSocket chỉ cần giữ kết nối (một gateway node giữ được ~50–100K kết nối) và gửi khi có tin. Đổi lại WebSocket là stateful: cần gateway riêng, load balancer hỗ trợ kết nối dài, heartbeat để phát hiện kết nối chết, và cơ chế reconnect/resume.

Chống trùng khi mạng chập chờn: client gửi tin, không nhận ack, gửi lại. Server lưu `(channel_id, client_message_id)` với unique constraint hoặc cache dedup vài phút; lần thứ hai trả lại tin đã tạo thay vì tạo mới. Thứ tự và id chính thức (Snowflake) do server cấp.

Sau khi reconnect, client tải bù tin bị lỡ bằng `GET /channels/{id}/messages?after={last_id}`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Gửi tin đi qua WebSocket hay REST?" — nhiều hệ thống gửi qua REST (dễ retry, rate limit, auth) và chỉ nhận qua WebSocket.
- Ý ghi điểm: nêu cả SSE như phương án nhẹ hơn khi chỉ cần một chiều.
- Nhắc heartbeat và timeout để dọn kết nối "ma" sau NAT/proxy.
- **Hiểu lầm thường gặp:** TCP đảm bảo tin không trùng. TCP chỉ đảm bảo trong một kết nối; retry ở tầng ứng dụng qua kết nối mới vẫn có thể gửi hai lần.
