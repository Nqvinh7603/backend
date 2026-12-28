---
title: "HTTP và WebSocket khác nhau thế nào, và khi nào nên dùng WebSocket?"
level: junior
access: pro
order: 310
subtopic: protocols
tags: [websocket, http, realtime]
posts: [giao-tiep-realtime-va-message-broker, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [realtime-push-websocket-sse, chat-websocket-vs-polling, http2-http3-vs-http1]
quiz:
  question: "Kết nối WebSocket được thiết lập thế nào?"
  options:
    - "Trình duyệt mở một kết nối UDP riêng song song với HTTP"
    - "Server trả `200 OK` rồi đóng TCP, client mở kết nối WebSocket mới"
    - "Client polling HTTP liên tục, trình duyệt gộp lại thành WebSocket"
    - "Một request HTTP xin `Upgrade`, server trả `101 Switching Protocols`, rồi dùng tiếp TCP đó"
  answer: 3
  why: "WebSocket bắt đầu bằng handshake HTTP với `Upgrade`; sau `101`, chính kết nối TCP đó thành kênh hai chiều sống lâu. Không có kết nối mới hay UDP nào cả."
  wrong:
    - "WebSocket chạy trên TCP, và dùng chính kết nối TCP của request HTTP xin nâng cấp."
    - "Server trả `101` chứ không phải `200`, và TCP không bị đóng: chính nó thành kênh WebSocket."
    - "Polling là kỹ thuật khác, mỗi lần hỏi là một request mới. WebSocket là một kết nối duy nhất giữ mở hai chiều."
---

## Trả lời ngắn

Với HTTP, client hỏi thì server mới trả lời. WebSocket nâng cấp từ một request HTTP (`101`), rồi giữ kết nối TCP đó mở để hai bên gửi bất kỳ lúc nào.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET kèm header Upgrade websocket
  S->>C: 101 Switching Protocols
  C->>S: frame bất kỳ lúc nào
  S->>C: frame bất kỳ lúc nào
```

**3 ý phải nói:**

1. HTTP: client luôn mở lời.
2. WebSocket: hai chiều trên cùng TCP.
3. Chỉ server đẩy xuống thì dùng SSE.

## 1. WebSocket cho server gửi tin mà client không cần hỏi

Trong khung chat hỗ trợ, nhân viên vừa trả lời nhưng trình duyệt của khách chưa gửi request nào. Với HTTP, server không có gì để trả lời vào, tin phải đợi tới lần khách hỏi tiếp theo. Với WebSocket, kết nối đang mở sẵn nên server gửi tin xuống ngay.

Đổi lại, tin đi qua WebSocket không cache được và không có status code. Danh sách sản phẩm hay form đặt hàng cứ để HTTP. Chọn WebSocket khi cả hai bên cùng gửi thường xuyên, như chat hay game.

## 2. Handshake WebSocket: `Upgrade` rồi `101`

```http
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
HTTP/1.1 101 Switching Protocols
```

Ba dòng đầu là request, dòng cuối là response, đã lược các header `Sec-WebSocket-*`. Sau `101`, cùng kết nối TCP đó chỉ còn chở các frame: text, binary, ping, pong, close.

## 3. Giữ hàng nghìn kết nối WebSocket trên nhiều node

Khách nối vào node 1, nhân viên nối vào node 2, nên node 2 không gửi thẳng cho khách được. Các node chuyển tin cho nhau qua pub/sub, thường là Redis.

Load balancer cắt kết nối im lặng quá lâu, nên phải ping định kỳ. Mỗi lần deploy, mọi client của node cũ rớt cùng lúc. Cho client chờ ngẫu nhiên rồi mới nối lại, để node mới không nhận tất cả cùng lúc.

## Câu hỏi nối tiếp

- **Xác thực WebSocket thế nào?** Ở bước handshake, bằng cookie session hoặc token ngắn hạn.
- **Kiểm `Origin` để làm gì?** Để trang lạ không mở được WebSocket bằng cookie của người dùng.
- **Bẫy:** Chuyển hết REST sang WebSocket cho nhanh thì mất cache, status code, và phải tự viết phần ghép response với request.
