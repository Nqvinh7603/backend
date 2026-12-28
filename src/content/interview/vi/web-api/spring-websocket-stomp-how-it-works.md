---
title: "Spring WebSocket với STOMP hoạt động thế nào? @MessageMapping, /app và /topic là gì?"
level: mid
access: pro
order: 330
subtopic: protocols
tags: [websocket, stomp, spring]
posts: [giao-tiep-realtime-va-message-broker]
related: [http-vs-websocket, realtime-push-websocket-sse, websocket-scale-multiple-instances-broker-relay]
quiz:
  question: "Cấu hình có `setApplicationDestinationPrefixes(\"/app\")` và controller có `@MessageMapping(\"/chat\")`. Client phải SEND tới destination nào để method đó chạy?"
  options:
    - "`/app/chat`"
    - "`/chat`"
    - "`/topic/chat`"
    - "`/user/chat`"
  answer: 0
  why: "Tin có destination bắt đầu bằng `/app` được đưa tới controller. Spring bỏ tiền tố `/app`, phần còn lại `/chat` khớp với `@MessageMapping(\"/chat\")`."
  wrong:
    - "Thiếu tiền tố `/app` thì tin không được đưa tới method `@MessageMapping`."
    - "`/topic/...` đi thẳng tới broker để phát cho subscriber, không qua controller."
    - "`/user/...` là destination riêng cho từng user, không phải đường vào controller."
---

## Trả lời ngắn

WebSocket chỉ truyền dữ liệu hai chiều. STOMP thêm khung tin nhắn có `destination` để client SUBSCRIBE và SEND. Spring định tuyến theo tiền tố: `/app` vào method `@MessageMapping`, `/topic` và `/queue` vào broker.

| Destination | Đi đâu |
|---|---|
| `/app/...` | Method `@MessageMapping` |
| `/topic/...` | Broker, phát cho mọi subscriber |
| `/queue/...` | Broker, thường cho một người nhận |
| `/user/queue/...` | Riêng một user |

**3 ý phải nói:**

1. STOMP thêm destination lên trên WebSocket.
2. `/app` vào controller, `/topic` vào broker.
3. Broker phát tin cho mọi subscriber.

## 1. Cấu hình endpoint `/ws` và các tiền tố định tuyến

`addEndpoint("/ws")` khai báo URL để client mở kết nối WebSocket. Hai dòng cuối quyết định tin nào vào controller, tin nào vào broker:

```java
@Configuration
@EnableWebSocketMessageBroker
class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws");
    }
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.setApplicationDestinationPrefixes("/app");
        config.enableSimpleBroker("/topic", "/queue");
    }
}
```

## 2. Tin gửi tới `/app/chat` được phát ra `/topic/chat`

```java
@Controller
class ChatController {
    @MessageMapping("/chat")
    public String handle(String text) { return text; }
}
```

1. Client SUBSCRIBE `/topic/chat`.
2. Client SEND tới `/app/chat`. Spring bỏ tiền tố `/app`, phần còn lại khớp với `@MessageMapping("/chat")`.
3. Method chạy, giá trị trả về mặc định được gửi tới `/topic/chat`.
4. Broker phát tin đó cho mọi subscriber.

Muốn gửi kết quả tới destination khác thì đặt `@SendTo` trên method.

## 3. Service gửi tin bằng `SimpMessagingTemplate`

Nhiều tin không bắt đầu từ client, chẳng hạn khi đơn hàng đổi trạng thái. Lúc đó inject `SimpMessagingTemplate` vào service và gọi `convertAndSend("/topic/chat", msg)`.

Gửi riêng một người thì dùng `convertAndSendToUser(username, "/queue/notify", msg)`, còn client của người đó SUBSCRIBE `/user/queue/notify`.

## Câu hỏi nối tiếp

- **Simple broker là gì?** Broker chạy trong bộ nhớ của app, đủ cho một instance. Nhiều instance thì cần broker ngoài như RabbitMQ.
- **Vì sao cần STOMP?** WebSocket thuần không có kênh hay subscribe, bạn phải tự định nghĩa định dạng tin.
- **Bẫy:** Client gửi tới `/chat` vì thấy `@MessageMapping("/chat")` thì method không chạy. Địa chỉ đúng là `/app/chat`, annotation chỉ ghi phần sau tiền tố.
