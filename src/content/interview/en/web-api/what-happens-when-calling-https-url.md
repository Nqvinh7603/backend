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
---

## Short answer

The client (a **program**) parses the URL, **resolves DNS** to an IP, opens a **TCP connection** to port 443, does the **TLS handshake**, then sends the **HTTP request** and reads the response. Each step can be slow or fail on its own, so each needs **its own timeout**.

```mermaid
flowchart TD
  U["parse URL"] --> D["DNS to IP"]
  D --> T["TCP handshake, 1 RTT"]
  T --> S["TLS 1.3, 1 RTT"]
  S --> H["HTTP request, response"]
  P["connection pool"] -->|"later requests skip DNS, TCP, TLS"| H
```

**3 points to say:**

1. **URL → DNS → TCP → TLS → HTTP**: TCP 1 RTT + TLS 1.3 1 RTT + HTTP 1 RTT.
2. A **connection pool / keep-alive** keeps the connection, so later requests skip DNS, TCP and TLS.
3. A short **connect timeout** for the TCP step, a **read timeout** from p99 while waiting for data, plus an **overall deadline**.

## 1. What are the steps, in order?

1. **Parse the URL**: scheme `https`, host `api.example.com`, default port 443, path `/orders`.
2. **DNS**: check the JVM/OS cache, then the resolver. The JVM caches per `networkaddress.cache.ttl`; caching too long is why services miss IP changes.
3. **TCP 3-way handshake**: SYN → SYN-ACK → ACK, **1 RTT**. The connect timeout bounds this step.
4. **TLS handshake**: agree on a cipher, the server sends its certificate, the client verifies the chain and hostname (SNI), keys are exchanged. TLS 1.3 takes **1 RTT**.
5. **HTTP**: send the request line, headers, body; the server processes; the client reads the response.
6. **Connection reuse**: keep-alive / a connection pool keeps the connection, so later requests skip steps 2–4.

## 2. How do you set timeouts in Java?

```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))       // the TCP step
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5))              // bound the wait for the response
    .build();
```

- **Connect timeout** short (a few hundred ms to 2s): a live host answers SYN-ACK very quickly.
- **Read timeout** from the API's real latency (p99). A read (socket) timeout is the maximum time **between two chunks of data**, not the total request time.

## 3. How does a URL differ from a URI?

A **URL** is a kind of **URI** (a resource identifier) that also says how to access it. URI is broader: `urn:isbn:...` is a URI but not a URL.

## Follow-up questions

- **When do connect timeouts happen?** The host doesn't exist, a firewall drops SYNs, the backlog is full. "Connection refused" returns immediately (nothing listens on the port).
- **Is a read timeout enough?** No: a server trickling one byte at a time can hold the request forever; add an overall deadline.
- **Why do connection pools matter?** They save 2 RTTs (TCP + TLS) and handshake CPU on every service-to-service call.
- **Trap:** "A server is a machine." A server is a program listening on a port; one machine runs many servers, and a service is both server and client when it calls others.
