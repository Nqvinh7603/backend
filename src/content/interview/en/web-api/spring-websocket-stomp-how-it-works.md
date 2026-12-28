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

WebSocket only carries data both ways. STOMP adds message frames with a `destination`, so clients can SUBSCRIBE and SEND. Spring routes by prefix: `/app` goes to `@MessageMapping` methods, `/topic` and `/queue` go to the broker.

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

## 1. Configuring the `/ws` endpoint and the routing prefixes

`addEndpoint("/ws")` declares the URL where clients open the WebSocket connection. The last two lines decide which messages go to controllers and which go to the broker:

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

## 2. A message sent to `/app/chat` is broadcast on `/topic/chat`

```java
@Controller
class ChatController {
    @MessageMapping("/chat")
    public String handle(String text) { return text; }
}
```

1. The client SUBSCRIBEs to `/topic/chat`.
2. The client SENDs to `/app/chat`. Spring strips `/app`, and the rest matches `@MessageMapping("/chat")`.
3. The method runs and its return value goes to `/topic/chat` by default.
4. The broker sends it to every subscriber.

To send the result somewhere else, put `@SendTo` on the method.

## 3. Services send messages with `SimpMessagingTemplate`

Many messages don't start from a client, for example when an order changes status. Inject `SimpMessagingTemplate` into the service and call `convertAndSend("/topic/chat", msg)`.

For a single person, use `convertAndSendToUser(username, "/queue/notify", msg)`, and have that user's client SUBSCRIBE to `/user/queue/notify`.

## Follow-up questions

- **What is the simple broker?** A broker running in the app's memory, enough for one instance. Several instances need an external broker such as RabbitMQ.
- **Why use STOMP?** Plain WebSocket has no channels or subscriptions, so you would have to define the message format yourself.
- **Trap:** If the client sends to `/chat` because it saw `@MessageMapping("/chat")`, the method never runs. The right address is `/app/chat`; the annotation only holds the part after the prefix.
