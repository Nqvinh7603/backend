---
title: "How do you scale WebSocket across several instances? How do the simple broker and the broker relay differ?"
level: senior
access: pro_only
order: 360
subtopic: protocols
tier: extended
tags: [websocket, stomp, scaling]
posts: [giao-tiep-realtime-va-message-broker]
related: [spring-websocket-stomp-how-it-works, realtime-push-websocket-sse, http-vs-websocket]
quiz:
  question: "A chat app uses Spring's simple broker and runs 2 instances behind a load balancer. User A is on instance 1, user B on instance 2, both subscribed to `/topic/room1`. A sends a message. Does B get it?"
  options:
    - "Yes: the load balancer forwards it to instance 2"
    - "Yes: the simple broker syncs between instances"
    - "Yes, but a few seconds late"
    - "No: the simple broker on instance 1 only knows its own subscribers"
  answer: 3
  why: "The simple broker keeps subscriptions in each instance's memory and is not suitable for clustering. A's message is handled on instance 1, which holds no subscription from B."
  wrong:
    - "A load balancer only spreads connections; it does not understand or resend STOMP messages."
    - "The simple broker has no way to sync between instances."
    - "The message is not late; it never reaches instance 2."
---

## Short answer

The simple broker keeps subscriptions in each instance's memory, so messages never cross to another instance. With several instances, use a broker relay, which passes messages through an external broker.

| | Simple broker | Broker relay |
|---|---|---|
| Runs in | The app's memory | An external broker |
| Several instances | No | Yes |
| STOMP features | A subset | Full |

**3 points to say:**

1. The simple broker is for one instance only.
2. Several instances: relay to RabbitMQ or ActiveMQ.
3. Clients must reconnect when an instance stops.

## 1. The simple broker only reaches clients on its own instance

An and Binh both have the chat room `/topic/room1` open, but the load balancer put An on instance 1 and Binh on instance 2. An sends a message. Instance 1 looks through the subscribers in its own memory and doesn't find Binh. Binh gets nothing, and no error shows up in the log.

## 2. The broker relay sends messages through RabbitMQ to every instance

```java
public void configureMessageBroker(MessageBrokerRegistry registry) {
    registry.enableStompBrokerRelay("/topic", "/queue");
    registry.setApplicationDestinationPrefixes("/app");
}
```

Each instance opens TCP connections to the broker, `127.0.0.1:61613` by default, and forwards both subscriptions and messages to it. The broker knows Binh subscribed through instance 2, so it sends the message there.

RabbitMQ needs the `rabbitmq_stomp` plugin enabled, and the app needs the `reactor-netty` library. When the broker stops, chat stops too.

## 3. Messages to `/user/...` when the user is on another instance

Each instance only knows the users connected to it, so a private message for Binh sent from instance 1 may find no recipient. Call `setUserDestinationBroadcast(...)` on the relay configuration with a shared topic, so the other instances can try to deliver it.

## 4. Redis pub/sub when you don't use STOMP

Every instance subscribes to one shared Redis channel and pushes what it receives to its own clients. Redis pub/sub does not store messages, so write anything you need to keep to the DB first.

## Follow-up questions

- **What happens to connections on a deploy?** They are closed. Clients must reconnect and subscribe again.
- **How many connections can one instance hold?** It depends on memory and the file descriptor limit; only a load test tells.
- **Trap:** Turning on sticky sessions and calling it scaled. An and Binh are still on two instances and still don't see each other's messages.
