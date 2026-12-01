---
title: "HTTP và WebSocket khác nhau thế nào, và khi nào nên dùng WebSocket?"
level: junior
access: free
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
---

## Trả lời ngắn

**HTTP** là **request–response**: client hỏi, server trả lời, server không tự gửi được. **WebSocket** xin **nâng cấp** từ một request HTTP, server trả **`101 Switching Protocols`**, từ đó cùng kết nối TCP thành **kênh hai chiều sống lâu**.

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

1. HTTP: **client luôn mở lời**, mỗi request độc lập, tận dụng được **cache, CDN**.
2. WebSocket: handshake **`101`**, rồi **full-duplex** trên cùng TCP, frame header chỉ 2–14 byte; hợp chat, game, sửa tài liệu chung.
3. Chỉ cần server đẩy một chiều thì **SSE**; giá vận hành WebSocket là **pub/sub giữa node**, ping, reconnect.

## 1. Hai giao thức khác nhau ở đâu?

| Tiêu chí | HTTP | WebSocket |
|---|---|---|
| Ai mở lời | Luôn là client | Cả hai, sau handshake |
| Trạng thái | Mỗi request độc lập (stateless) | Kết nối giữ lâu (stateful) |
| Chi phí mỗi tin | Header vài trăm byte tới vài KB | Frame header 2–14 byte |
| Cache, CDN | Tận dụng được | Không |
| Cổng | 80/443 | Cũng 80/443 (`ws://`, `wss://`) |

## 2. Handshake trông thế nào?

```http
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==

HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

Sau đó không còn request/response nữa, chỉ có **frame** text, binary, ping/pong, close.

## 3. Khi nào dùng cái nào?

- **HTTP**: CRUD, form, tải trang và file tĩnh, mọi thứ hưởng lợi từ cache.
- **WebSocket**: chat, game nhiều người, bảng giá cập nhật liên tục kèm thao tác của người dùng, vị trí tài xế trực tiếp.
- **Chỉ server đẩy xuống** (thông báo, LLM trả lời từng chữ): **SSE** đơn giản hơn WebSocket.

## 4. Kết nối sống lâu gây khó gì khi vận hành?

- **Scale**: mỗi node giữ hàng chục nghìn kết nối; tin cho user ở node khác phải đi qua **pub/sub** (Redis, Kafka).
- **Load balancer** phải hỗ trợ Upgrade và có **idle timeout** (AWS ALB mặc định 60 giây) → gửi **ping** định kỳ.
- **Deploy**: kết nối bị cắt hàng loạt → client **reconnect có jitter**.

## Câu hỏi nối tiếp

- **Xác thực WebSocket thế nào?** Ở bước handshake: cookie phiên hoặc token ngắn hạn; API WebSocket của trình duyệt **không đặt được header tuỳ ý**, nên tránh để token dài hạn trong query string (lọt vào log).
- **Kiểm `Origin` để làm gì?** Chặn trang lạ mở WebSocket bằng cookie của người dùng (cross-site WebSocket hijacking).
- **Bẫy:** "WebSocket nhanh hơn nên thay REST bằng WebSocket." Mất cache, mất status code và công cụ quen thuộc, lại phải tự làm request–response trên một kênh.

::::deep[Vì sao frame client gửi lên phải được mask]
Mọi frame từ client lên server bị XOR với một khoá 4 byte ngẫu nhiên (vì thế header client dài hơn 4 byte). Mục đích không phải mã hoá mà là chống **cache poisoning** ở proxy trung gian đời cũ: kẻ tấn công không thể tạo ra luồng byte trông giống một request HTTP hợp lệ để lừa proxy lưu nhầm. Bảo mật nội dung vẫn là việc của TLS (`wss://`).
::::
