---
title: "How does Spring WebSocket with STOMP work? What are @MessageMapping, /app and /topic?"
level: mid
access: pro
order: 330
subtopic: protocols
tags: [websocket, stomp, spring]
posts: [giao-tiep-realtime-va-message-broker]
related: [http-vs-websocket, realtime-push-websocket-sse, websocket-scale-multiple-instances-broker-relay]
quiz:
  question: "The config has `setApplicationDestinationPrefixes(\"/app\")` and a controller has `@MessageMapping(\"/chat\")`. Which destination must the client SEND to so that method runs?"
  options:
    - "`/app/chat`"
    - "`/chat`"
    - "`/topic/chat`"
    - "`/user/chat`"
  answer: 0
  why: "Messages whose destination starts with `/app` are routed to controllers. Spring strips the `/app` prefix and the rest, `/chat`, matches `@MessageMapping(\"/chat\")`."
  wrong:
    - "Without the `/app` prefix the message is not routed to a `@MessageMapping` method."
    - "`/topic/...` goes straight to the broker for subscribers, not through a controller."
    - "`/user/...` is a per-user destination, not the way into a controller."
---

## Short answer

WebSocket is only a two-way pipe. **STOMP** adds message frames with a `destination`, so clients can SUBSCRIBE and SEND. Spring routes by prefix: `/app` to `@MessageMapping` methods, `/topic` and `/queue` to the broker.

| Destination | Goes to |
|---|---|
| `/app/...` | A `@MessageMapping` method |
| `/topic/...` | The broker, sent to every subscriber |
| `/queue/...` | The broker, usually one receiver |
| `/user/queue/...` | One user only |

**3 points to say:**

1. STOMP adds destinations on top of WebSocket.
2. `/app` goes to controllers, `/topic` to the broker.
3. The broker sends to every subscriber.

## 1. How do you configure it?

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

## 2. How does one message travel?

```java
@Controller
class ChatController {
    @MessageMapping("/chat")
    public String handle(String text) { return text; }
}
```

1. The client SUBSCRIBEs to `/topic/chat`.
2. The client SENDs to `/app/chat`.
3. The method runs; its return value goes to `/topic/chat` by default.
4. The broker sends it to every subscriber.

## 3. How do you send from a service?

Inject `SimpMessagingTemplate`: `convertAndSend("/topic/chat", msg)`, or `convertAndSendToUser(username, "/queue/notify", msg)` for one user.

## Follow-up questions

- **What is the simple broker?** A broker that lives in the app's memory, enough for one instance.
- **Why STOMP at all?** Plain WebSocket has no channels or subscriptions; you would design the message format yourself.
- **Trap:** "`@MessageMapping("/chat")` receives messages sent to `/chat`." The client must send to `/app/chat`.
