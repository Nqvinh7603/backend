---
title: "What happens when your service calls https://api.example.com/orders?"
level: junior
access: free
order: 110
subtopic: http-network
tags: [http, dns, tcp, tls]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, web-va-rest-api]
related: [http-vs-https-tls-handshake, tcp-time-wait-connection-reset, timeout-budget-sync-service-calls]
quiz:
  question: "A second request to the same `https://api.example.com` reuses a connection from a keep-alive pool. Which steps are skipped?"
  options:
    - "DNS, the TCP handshake and the TLS handshake; only the HTTP request remains"
    - "Only DNS; the TCP and TLS handshakes still run per request"
    - "Only TLS; DNS and the TCP handshake still run per request"
    - "None; HTTPS requires a new handshake for every request"
  answer: 0
  why: "A pooled connection has already done DNS, TCP and TLS, so the next request costs about 1 RTT for HTTP. That is why pools and keep-alive cut latency so much compared with new connections."
  wrong:
    - "A pooled connection keeps both its TCP and its TLS session, so neither handshake is repeated."
    - "Reusing a connection means no new TCP is opened, so no DNS lookup or TCP handshake is needed."
    - "Handshakes are per connection, not per request. Keep-alive exists so many requests share one connection."
---

## Short answer

The client looks up DNS for the IP, opens a TCP connection to port 443, does the TLS handshake and only then sends the HTTP request. Any step can be slow, so you need both a connect timeout and a timeout for the response.

```mermaid
flowchart TD
  U["parse URL"] --> D["DNS to IP"]
  D --> T["TCP handshake, 1 RTT"]
  T --> S["TLS 1.3, 1 RTT"]
  S --> H["HTTP request, response"]
  P["connection pool"] -->|"later requests skip DNS, TCP, TLS"| H
```

**3 points to say:**

1. URL → DNS → TCP → TLS → HTTP.
2. A pool skips DNS, TCP and TLS.
3. Keep the connect timeout short.

## 1. Five steps from the URL to the HTTP response

The code has a single `client.send(...)` line, but the client has to finish four jobs before it can send the request:

1. Parse the URL: scheme `https`, host `api.example.com`, port 443, path `/orders`.
2. Look up DNS: JVM and OS caches, then a DNS server.
3. Open TCP: a three-way handshake, one round trip (RTT).
4. TLS handshake: check the certificate and agree on keys. TLS 1.3 takes 1 RTT.
5. Send the HTTP request and read the response, at least 1 more RTT.

## 2. Connect timeout and request timeout in `HttpClient`

```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))      // the TCP step
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5)).build();    // waiting for the response
```

If the host is down, `connectTimeout` fails the call after 2 seconds. If the connection works but the server never answers, `timeout` stops it at 5 seconds. Leave both out and the calling thread can wait a very long time.

## 3. A connection pool skips DNS, TCP and TLS for later requests

Say one RTT is 50 ms. The first call needs three, for TCP, TLS and HTTP, which is 150 ms before counting DNS and the server's own work. The next call takes an open connection from the pool, so it needs only 50 ms.

Java's `HttpClient` keeps this pool for you, as long as requests share one instance.

## Follow-up questions

- **When does a connect timeout happen?** When the host is down or unreachable, a firewall drops packets, or the server's connection queue is full.
- **Is a read timeout alone enough?** No. A server sending one byte at a time never lets the read timeout expire, so add a deadline for the whole call.
- **Trap:** If "server" only means a machine to you, port numbers are hard to explain. A server is a program listening on a port, and one machine can run many of them.
