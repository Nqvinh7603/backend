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

WebSocket là giao thức chuẩn. Socket.IO là thư viện có giao thức riêng, có thể chạy trên WebSocket. Backend Java dùng được, nhưng phải chạy một server Socket.IO.

| | WebSocket | Socket.IO |
|---|---|---|
| Là gì | Giao thức chuẩn | Thư viện, giao thức riêng |
| Tự kết nối lại | Tự viết | Có sẵn |
| Room, broadcast | Tự viết | Có sẵn |
| Trong Spring | Có sẵn | Thư viện cộng đồng |

**3 ý phải nói:**

1. Socket.IO có giao thức riêng.
2. Hai đầu phải cùng nói Socket.IO.
3. Java có netty-socketio của cộng đồng.

## 1. Client Socket.IO không nối được vào endpoint WebSocket của Spring

Log của app Spring liên tục báo 404 cho `/socket.io/?EIO=4&transport=polling`. Đó là `socket.io-client` đang bắt tay theo cách của nó: mặc định mở bằng HTTP long-polling trước, rồi mới nâng lên WebSocket. App không có gì ở đường dẫn này.

Ép client dùng thẳng WebSocket cũng không xong. Socket.IO thêm metadata vào mỗi packet, ví dụ loại packet, và chờ server trả lời đúng định dạng đó. Client WebSocket thuần cũng không nói chuyện được với server Socket.IO.

## 2. Chạy netty-socketio ở cổng riêng cạnh app Spring

netty-socketio là server Socket.IO viết bằng Java trên Netty, do cộng đồng duy trì. Đoạn dưới mở cổng 9092, nhận sự kiện `chat` rồi phát lại cho mọi client:

```java
Configuration config = new Configuration();
config.setPort(9092);
SocketIOServer server = new SocketIOServer(config);
server.addEventListener("chat", String.class,
    (client, data, ack) -> server.getBroadcastOperations().sendEvent("chat", data));
server.start();
```

Server này không đi qua servlet container của Spring, nên filter của Spring Security không chạy cho nó. Bạn phải tự kiểm token lúc client kết nối.

## 3. Dự án Spring mới nên dùng WebSocket với STOMP

Spring hỗ trợ sẵn STOMP, có topic để phát tin cho nhiều người và tích hợp được với Spring Security. Chỉ chọn netty-socketio, hoặc một server Node, khi frontend đã dùng `socket.io-client` và khó đổi.

## Câu hỏi nối tiếp

- **Long-polling để làm gì?** Để vẫn trao đổi được khi proxy hay mạng chặn WebSocket.
- **Spring có fallback tương tự không?** Có SockJS.
- **Bẫy:** Bật CORS hay đổi sang HTTPS không sửa được lỗi kết nối này. Hai đầu vẫn nói hai giao thức khác nhau.
