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

WebSocket chỉ là ống truyền hai chiều. **STOMP** thêm khung tin nhắn có `destination` để client SUBSCRIBE và SEND. Spring định tuyến theo tiền tố: `/app` vào method `@MessageMapping`, `/topic` và `/queue` vào broker.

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

## 1. Cấu hình thế nào?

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

## 2. Một tin nhắn đi thế nào?

```java
@Controller
class ChatController {
    @MessageMapping("/chat")
    public String handle(String text) { return text; }
}
```

1. Client SUBSCRIBE `/topic/chat`.
2. Client SEND tới `/app/chat`.
3. Method chạy; giá trị trả về mặc định được gửi tới `/topic/chat`.
4. Broker phát cho mọi subscriber.

## 3. Gửi từ service thế nào?

Inject `SimpMessagingTemplate`: `convertAndSend("/topic/chat", msg)`, hoặc `convertAndSendToUser(username, "/queue/notify", msg)` cho một user.

## Câu hỏi nối tiếp

- **Simple broker là gì?** Broker chạy trong RAM của app, đủ cho một instance.
- **Vì sao cần STOMP?** WebSocket thuần không có khái niệm kênh hay subscribe; bạn phải tự định dạng tin.
- **Bẫy:** "`@MessageMapping("/chat")` nhận tin gửi tới `/chat`." Client phải gửi tới `/app/chat`.
