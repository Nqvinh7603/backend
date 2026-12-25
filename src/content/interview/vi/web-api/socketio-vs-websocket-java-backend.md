---
title: "Socket.IO khác WebSocket thế nào? Backend Java có dùng Socket.IO được không?"
level: mid
access: pro
order: 340
subtopic: protocols
tier: extended
tags: [socketio, websocket, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [http-vs-websocket, spring-websocket-stomp-how-it-works, realtime-push-websocket-sse]
quiz:
  question: "Frontend dùng `socket.io-client`. Backend Spring chỉ mở một endpoint WebSocket thuần. Kết nối có thành công không?"
  options:
    - "Có: Socket.IO chính là WebSocket"
    - "Không: Socket.IO dùng giao thức riêng, cần một server Socket.IO"
    - "Có, nhưng chỉ khi dùng HTTPS"
    - "Có, miễn là bật CORS"
  answer: 1
  why: "Socket.IO không phải một bản cài đặt WebSocket. Nó thêm metadata vào mỗi packet, nên client Socket.IO và server WebSocket thuần không hiểu nhau. Backend phải chạy một server Socket.IO."
  wrong:
    - "Socket.IO có thể dùng WebSocket làm đường truyền nhưng giao thức bên trên là của riêng nó."
    - "HTTPS không thay đổi giao thức; hai bên vẫn không hiểu nhau."
    - "CORS chỉ quyết định trình duyệt có được gọi hay không, không làm hai giao thức khớp nhau."
---

## Trả lời ngắn

WebSocket là giao thức chuẩn. **Socket.IO** là thư viện có giao thức riêng chạy bên trên, thêm tự kết nối lại, fallback long-polling và room. Client WebSocket thuần không nối được vào server Socket.IO.

| | WebSocket | Socket.IO |
|---|---|---|
| Là gì | Giao thức chuẩn | Thư viện, giao thức riêng |
| Tự kết nối lại | Tự viết | Có sẵn |
| Room, broadcast | Tự viết | Có sẵn |
| Trong Spring | Có sẵn | Thư viện cộng đồng |

**3 ý phải nói:**

1. Socket.IO không phải WebSocket thuần.
2. Hai đầu phải cùng nói Socket.IO.
3. Java có netty-socketio của cộng đồng.

## 1. Vì sao hai bên không nối chéo được?

Socket.IO thêm metadata của riêng nó vào mỗi packet. Server WebSocket thuần không hiểu các packet đó, và ngược lại.

## 2. Dùng Socket.IO với backend Java thế nào?

Dùng **netty-socketio**, một server Socket.IO viết bằng Java trên Netty, do cộng đồng duy trì. Nó chạy thành một server riêng bên cạnh app Spring:

```java
Configuration config = new Configuration();
config.setPort(9092);
SocketIOServer server = new SocketIOServer(config);
server.addEventListener("chat", String.class,
    (client, data, ack) -> server.getBroadcastOperations().sendEvent("chat", data));
server.start();
```

## 3. Chọn cái nào?

- Frontend đã dùng `socket.io-client`: chạy netty-socketio, hoặc một server Node.
- Dự án mới trên Spring: dùng WebSocket với STOMP, phần Spring hỗ trợ sẵn.

## Câu hỏi nối tiếp

- **Long-polling fallback để làm gì?** Khi kết nối WebSocket không mở được, Socket.IO chuyển sang HTTP long-polling.
- **Spring có fallback tương tự không?** Có SockJS.
- **Bẫy:** "Socket.IO chỉ là tên khác của WebSocket." Hai giao thức khác nhau; client bên này không nối được server bên kia.
