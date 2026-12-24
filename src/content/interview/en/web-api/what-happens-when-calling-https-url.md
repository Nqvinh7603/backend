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

The client **looks up DNS** for the IP, opens a **TCP connection** on port 443, does the **TLS handshake**, then sends the **HTTP request**. Each step can be slow on its own, so each needs **its own timeout**.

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

## 1. What are the steps in order?

Like sending a parcel: look up the address (DNS), call to check someone's home (TCP), check their ID (TLS), then hand it over (HTTP).

1. **Parse the URL**: `https`, host `api.example.com`, port 443, path `/orders`.
2. **DNS**: check the JVM/OS cache, then ask a DNS server.
3. **TCP**: a three-step handshake, one round trip.
4. **TLS**: check the certificate, agree on keys; TLS 1.3 takes one round trip.
5. **HTTP**: send the request, read the response.

## 2. Setting timeouts in Java?

```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))      // the TCP step
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5)).build();    // waiting for the response
```

## 3. Why does a connection pool matter?

Later requests reuse an open connection, so they **skip DNS, TCP and TLS** and only need one round trip for HTTP. Each call saves two round trips and the handshake CPU.

## Follow-up questions

- **When does a connect timeout happen?** The host is down or unreachable, a firewall drops packets, or the queue is full.
- **Is a read timeout enough?** No; a server dribbling one byte at a time holds the request forever, so add a total deadline.
- **Trap:** "A server is a machine." A server is a program listening on a port; one machine runs many servers.
