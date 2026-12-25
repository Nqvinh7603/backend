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

The simple broker keeps subscriptions in each instance's memory, so a message sent on instance A never reaches a client on instance B. The fix: a **broker relay** that passes messages through an external broker such as RabbitMQ.

| | Simple broker | Broker relay |
|---|---|---|
| Runs in | The app's memory | An external broker |
| Several instances | No | Yes |
| STOMP features | A subset | Full |

**3 points to say:**

1. The simple broker is for one instance only.
2. Several instances: relay to RabbitMQ or ActiveMQ.
3. Clients must reconnect when an instance stops.

## 1. How do you configure the broker relay?

```java
public void configureMessageBroker(MessageBrokerRegistry registry) {
    registry.enableStompBrokerRelay("/topic", "/queue");
    registry.setApplicationDestinationPrefixes("/app");
}
```

Each instance opens TCP connections to the broker, forwards messages to it and receives messages from it to push to its own clients. All instances share one broker, so everyone gets the message.

## 2. What about a message for one user?

A send to `/user/...` may find no user because they are connected to another instance. Turn on `userDestinationBroadcast` in `MessageBrokerRegistry` so the other instances get a chance to deliver it.

## 3. What if you do not use STOMP?

The same idea: every instance subscribes to a shared pub/sub channel (Redis, for example) and pushes messages to the clients connected to it.

## Follow-up questions

- **What happens to connections on a deploy?** They are closed. The client must reconnect and subscribe again.
- **How many connections can one instance hold?** It depends on memory and the file descriptor limit; only a load test tells.
- **Trap:** "Add instances behind the load balancer and you are done." With the simple broker, users on different instances do not see each other's messages.
