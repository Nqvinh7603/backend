---
title: "How do HTTP and HTTPS differ, and how does the TLS handshake work?"
level: junior
access: free
order: 120
subtopic: http-network
tags: [https, tls, security]
posts: [web-va-rest-api, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, l4-vs-l7-load-balancer]
quiz:
  question: "With TLS 1.3, where is the main cost of HTTPS compared with HTTP?"
  options:
    - "Asymmetric encryption on every request, making each request twice as slow"
    - "Encrypting every byte of data, since that takes a lot of CPU"
    - "A 1-RTT handshake when opening the connection; symmetric encryption after that is cheap"
    - "A 3-RTT handshake on every request, even with keep-alive"
  answer: 2
  why: "After the handshake, data uses a symmetric session key that modern CPUs encrypt almost for free. The cost is the handshake, so reuse connections (keep-alive, pools) to pay it once."
  wrong:
    - "Asymmetric crypto is only used in the handshake. After that, every request uses the symmetric session key."
    - "Symmetric ciphers like AES are hardware-accelerated by the CPU, so the per-byte cost is tiny."
    - "A TLS 1.3 handshake is 1 RTT, once per connection. Keep-alive reuses the connection, so there is no new handshake."
---

## Short answer

HTTPS is HTTP over TLS. Data is encrypted, changes made on the way are detected, and a certificate proves it is the right server. The TLS 1.3 handshake costs one round trip.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: ClientHello, key share, SNI
  S->>C: ServerHello, certificate, Finished
  Note over C: verify certificate, derive session key
  C->>S: Finished + encrypted HTTP request
  S->>C: encrypted HTTP response
```

**3 points to say:**

1. HTTP sends plain text.
2. The main cost is the handshake.
3. TLS ending at the LB: configure forwarded headers.

## 1. HTTP exposes the login cookie on the wire

Anyone capturing packets on the same Wi-Fi as an `http://` page can read the whole `Cookie` header, which is enough to log in as that user. With HTTPS the captured packets are encrypted, and the receiver rejects any that were altered.

## 2. The steps of a TLS 1.3 handshake

1. The client sends `ClientHello` with the algorithms it supports, its key share and the host name (SNI).
2. The server replies with `ServerHello`, its own key share and its certificate.
3. The client checks that a trusted CA issued the certificate, the host name matches and it hasn't expired.
4. Both sides derive the same session key and encrypt every request with it.

Say one round trip takes 40 ms: opening TCP costs 40 ms and TLS adds another 40 ms. After that, symmetric encryption is cheap because CPUs have dedicated AES instructions. So keep connections open with keep-alive or a connection pool, and many requests share the cost of one handshake.

## 3. TLS ending at the load balancer and `X-Forwarded-Proto`

The load balancer decrypts and calls the app over plain HTTP. The app thinks the user came in on `http`, so the redirect after login points to `http://`. The original details are in `X-Forwarded-Proto` and `X-Forwarded-For`; Spring Boot reads them once you set `server.forward-headers-strategy`. Trust these headers only from your own proxy, since any client can send them.

## Follow-up questions

- **What if the certificate expires?** Clients refuse to connect. Renew automatically with ACME or cert-manager.
- **What is forward secrecy?** Even if the private key leaks later, old traffic still can't be decrypted.
- **Trap:** HTTPS encrypts the path, headers and body, but the host name usually still shows in DNS and SNI. Don't claim it hides the whole URL.
