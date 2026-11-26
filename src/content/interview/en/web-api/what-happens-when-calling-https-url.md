---
title: "What happens when your service calls https://api.example.com/orders?"
level: junior
access: free
order: 10
tags: [http, dns, tcp, tls]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, web-va-rest-api]
related: [http-vs-https-tls-handshake, tcp-time-wait-connection-reset, timeout-budget-sync-service-calls]
---

## Short answer

The client (a program, not a machine) parses the URL, resolves the host via DNS, opens a TCP connection to port 443, performs a TLS handshake, then sends the HTTP request and reads the response. Each step can be slow or fail on its own, so you need separate timeouts: a connect timeout for TCP and a read timeout for waiting on data.

## Deep dive

### The steps
1. **Parse the URL**: scheme `https`, host `api.example.com`, default port 443, path `/orders`. A URL is a kind of URI (an identifier plus how to reach it); URI is broader, e.g. `urn:isbn:...` is a URI but not a URL.
2. **DNS**: JVM/OS cache, then the resolver. The JVM caches lookups per `networkaddress.cache.ttl` — caching too long is why a service fails to follow an IP change.
3. **TCP 3-way handshake**: SYN → SYN-ACK → ACK, one RTT. The connect timeout bounds this step.
4. **TLS handshake**: negotiate ciphers, server presents its certificate, client verifies the chain and hostname (SNI), keys are exchanged. TLS 1.3 takes one RTT.
5. **HTTP**: send request line, headers, body; the server processes; the client reads the response. The read (socket) timeout is the maximum gap between received bytes, not the total request time.
6. **Connection reuse**: keep-alive / connection pools keep the connection for later requests, skipping steps 2–4.

### Timeouts in Java
```java
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(2))
    .build();
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5)) // bounds waiting for the response
    .build();
```

Keep the connect timeout short (a few hundred ms to 2s) because a live host answers SYN almost instantly; size the read timeout from the API's real latency (p99).

## Tips & follow-ups

- Count the RTTs: TCP 1 + TLS 1.3 1 + HTTP 1 — this explains why connection pooling matters for service-to-service calls.
- Follow-up: when does a connect timeout happen? Unknown host route, firewall dropping SYN, full backlog. "Connection refused" returns immediately (nobody listening on the port).
- Senior point: a read timeout is not an overall deadline; a server trickling one byte at a time can hold the request forever — add a total deadline.
- **Common misconception:** a "server" is a machine. A server is a program listening on a port; one machine runs many, and a service is both server and client when it calls others.
