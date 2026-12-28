---
title: "How does Socket.IO differ from WebSocket? Can a Java backend use Socket.IO?"
level: mid
access: pro
order: 340
subtopic: protocols
tier: extended
tags: [socketio, websocket, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [http-vs-websocket, spring-websocket-stomp-how-it-works, realtime-push-websocket-sse]
quiz:
  question: "The frontend uses `socket.io-client`. The Spring backend only exposes a plain WebSocket endpoint. Does the connection work?"
  options:
    - "Yes: Socket.IO is WebSocket"
    - "No: Socket.IO speaks its own protocol and needs a Socket.IO server"
    - "Yes, but only over HTTPS"
    - "Yes, as long as CORS is enabled"
  answer: 1
  why: "Socket.IO is not a WebSocket implementation. It adds metadata to every packet, so a Socket.IO client and a plain WebSocket server do not understand each other. The backend must run a Socket.IO server."
  wrong:
    - "Socket.IO can use WebSocket as its transport, but the protocol on top is its own."
    - "HTTPS does not change the protocol; the two sides still do not understand each other."
    - "CORS only decides whether the browser may call; it does not make two protocols match."
---

## Short answer

WebSocket is a standard protocol. Socket.IO is a library with its own protocol, which can run over WebSocket. A Java backend can use it, but it has to run a Socket.IO server.

| | WebSocket | Socket.IO |
|---|---|---|
| What it is | A standard protocol | A library, own protocol |
| Reconnection | Write it yourself | Built in |
| Rooms, broadcast | Write it yourself | Built in |
| In Spring | Built in | Community library |

**3 points to say:**

1. Socket.IO has its own protocol.
2. Both ends must speak Socket.IO.
3. Java has netty-socketio, written by the community.

## 1. A Socket.IO client cannot connect to a Spring WebSocket endpoint

The Spring app's log keeps showing 404 for `/socket.io/?EIO=4&transport=polling`. That is `socket.io-client` doing its own handshake: by default it opens with HTTP long-polling and upgrades to WebSocket afterwards. The app only has a plain WebSocket endpoint, so nothing answers that path.

Forcing the client straight to WebSocket doesn't help either. Socket.IO adds metadata to every packet, such as the packet type, and expects replies in the same format. It fails the other way round too: a plain WebSocket client cannot talk to a Socket.IO server.

## 2. Running netty-socketio on its own port next to Spring

netty-socketio is a Socket.IO server written in Java on Netty and maintained by the community. This code opens port 9092, receives `chat` events and sends them on to every client:

```java
Configuration config = new Configuration();
config.setPort(9092);
SocketIOServer server = new SocketIOServer(config);
server.addEventListener("chat", String.class,
    (client, data, ack) -> server.getBroadcastOperations().sendEvent("chat", data));
server.start();
```

This server doesn't go through Spring's servlet container, so Spring Security filters do not run for it. You have to check the token yourself when a client connects.

## 3. A new Spring project should use WebSocket with STOMP

Spring supports STOMP out of the box, with topics for sending to many people and Spring Security integration. Pick netty-socketio, or a Node server, only when the frontend already uses `socket.io-client` and is hard to change.

## Follow-up questions

- **What is long-polling for?** It keeps messages flowing when a proxy or network blocks WebSocket.
- **Does Spring have a similar fallback?** Yes, SockJS.
- **Trap:** Enabling CORS or moving to HTTPS won't fix this connection error. The two ends still speak different protocols.
