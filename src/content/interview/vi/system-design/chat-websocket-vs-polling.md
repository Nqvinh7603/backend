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

Polling bắt client hỏi liên tục, phần lớn lần hỏi không có tin mới. WebSocket giữ một kết nối hai chiều nên server đẩy tin ngay. Tin gửi lại mang cùng `client_message_id` để server bỏ bản trùng.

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

## 1. WebSocket bỏ được hàng triệu request rỗng của polling

Người dùng mở màn hình chat rồi để đó, không ai nhắn gì. Với polling, client vẫn hỏi server mỗi 2 giây. Nếu có 10 triệu người, server nhận 5 triệu request mỗi giây, hầu hết rỗng, mà tin mới vẫn có thể tới trễ 2 giây.

WebSocket mở một kết nối rồi giữ nguyên, có tin thì server đẩy xuống. Đổi lại, server phải nhớ ai đang nối vào node nào. Một node giữ khoảng 50–100 nghìn kết nối, nên cần cụm gateway riêng, heartbeat (gói ping định kỳ) và client biết tự nối lại.

## 2. Chống tin trùng bằng `client_message_id`

```text
client gửi tin (client_message_id = "c-81f…") → mất ack → gửi lại cùng id
server: UNIQUE (channel_id, client_message_id)
lần 2 → trả lại tin đã tạo, không tạo mới
```

Không nhận được ack thì client không biết tin đã tới hay chưa, nên phải gửi lại. Id sinh một lần lúc bấm gửi và giữ nguyên qua mọi lần thử. So nội dung thì sai, vì gõ "ok" hai lần là hai tin thật. Id chính thức và thứ tự tin vẫn do server cấp.

## 3. Tải bù tin bị lỡ sau khi reconnect

Nối lại xong, client gọi `GET /channels/{id}/messages?after={last_id}` với id của tin cuối cùng nó đang có để lấy những tin đến lúc mất mạng.

## Câu hỏi nối tiếp

- **Gửi tin qua WebSocket hay REST?** Nhiều hệ thống gửi qua REST vì dễ retry và xác thực, chỉ nhận qua WebSocket.
- **Kết nối đã chết mà server chưa biết thì sao?** Quá hạn không thấy heartbeat thì server đóng và dọn kết nối đó.
- **Bẫy:** TCP chỉ loại gói trùng trong một kết nối. Client nối lại rồi gửi lại thì server vẫn nhận hai lần, nên phải dedup ở tầng ứng dụng.
