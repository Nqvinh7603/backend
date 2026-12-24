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

**HTTP** là **hỏi–đáp**, server không tự gửi được. **WebSocket** nâng cấp từ một request HTTP (**`101`**), rồi kết nối đó thành **kênh hai chiều sống lâu**.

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

## 1. Hai cách khác nhau ở đâu?

Giống gửi thư so với gọi điện: thư thì mỗi lần một lá, phải chờ hồi âm; điện thoại thì đường dây mở, hai bên nói lúc nào cũng được.

| | HTTP | WebSocket |
|---|---|---|
| Ai mở lời | Luôn là client | Cả hai |
| Kết nối | Mỗi request độc lập | Giữ lâu |
| Cache, CDN | Dùng được | Không |

## 2. Handshake trông thế nào?

```http
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
HTTP/1.1 101 Switching Protocols
```

Sau đó chỉ còn các **frame** (text, binary, ping, close).

## 3. Kết nối sống lâu gây khó gì?

- **Nhiều node**: tin cho user ở node khác phải qua **pub/sub** (Redis, Kafka).
- **Load balancer** cắt kết nối im lặng lâu, nên phải **ping** định kỳ.
- **Deploy** cắt kết nối hàng loạt, client phải **kết nối lại có độ trễ ngẫu nhiên**.

## Câu hỏi nối tiếp

- **Xác thực WebSocket thế nào?** Ở bước handshake, bằng cookie session hoặc token ngắn hạn.
- **Kiểm `Origin` để làm gì?** Chặn trang lạ mở WebSocket bằng cookie của người dùng.
- **Bẫy:** "WebSocket nhanh hơn nên thay hết REST." Mất cache, status code và công cụ quen thuộc.
