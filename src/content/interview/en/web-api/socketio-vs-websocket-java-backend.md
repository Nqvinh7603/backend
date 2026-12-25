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

WebSocket is a standard protocol. **Socket.IO** is a library with its own protocol on top: it adds automatic reconnection, an HTTP long-polling fallback, rooms and acknowledgements. A plain WebSocket client cannot connect to a Socket.IO server.

| | WebSocket | Socket.IO |
|---|---|---|
| What it is | A standard protocol | A library, own protocol |
| Reconnection | Write it yourself | Built in |
| Rooms, broadcast | Write it yourself | Built in |
| In Spring | Built in | Community library |

**3 points to say:**

1. Socket.IO is not plain WebSocket.
2. Both ends must speak Socket.IO.
3. Java has netty-socketio, written by the community.

## 1. Why can the two not interconnect?

Socket.IO adds its own metadata to every packet. A plain WebSocket server does not understand those packets, and the other way round.

## 2. How do you use Socket.IO with a Java backend?

Use **netty-socketio**, a Socket.IO server written in Java on Netty and maintained by the community. It runs as its own server next to the Spring app:

```java
Configuration config = new Configuration();
config.setPort(9092);
SocketIOServer server = new SocketIOServer(config);
server.addEventListener("chat", String.class,
    (client, data, ack) -> server.getBroadcastOperations().sendEvent("chat", data));
server.start();
```

## 3. Which one do you pick?

- The frontend already uses `socket.io-client`: run netty-socketio, or a Node server.
- A new project on Spring: use WebSocket with STOMP, which Spring supports out of the box.

## Follow-up questions

- **What is the long-polling fallback for?** When the WebSocket connection cannot be opened, Socket.IO falls back to HTTP long-polling.
- **Does Spring have a similar fallback?** Yes, SockJS.
- **Trap:** "Socket.IO is just another name for WebSocket." They are different protocols; a client for one cannot connect to a server for the other.
