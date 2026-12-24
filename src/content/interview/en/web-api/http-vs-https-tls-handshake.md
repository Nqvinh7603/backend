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
    - "Encrypting every byte of data, since that eats a lot of CPU"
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

**HTTPS is HTTP over TLS**: data is **encrypted**, **can't be altered unnoticed**, and the server is **verified by a certificate**. The TLS 1.3 handshake costs **one round trip**.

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

## 1. How does the TLS 1.3 handshake go?

Like two strangers meeting: check ID (the certificate), agree on a shared code, then talk in that code.

1. **ClientHello**: version, ciphers, key share, host name (SNI).
2. **ServerHello + Certificate**: the server sends its certificate and key share.
3. **The client checks the certificate** (trusted CA, right name, not expired); both derive the same session key.
4. Data is then encrypted with a **symmetric key**, which is very fast.

## 2. What does TLS give you?

- **Confidentiality**: outsiders can't read it.
- **Integrity**: tampering on the way is detected.
- **Authentication**: it really is that server.

## 3. What if TLS ends at the load balancer?

The app sees `http` from the LB's IP, so it must read **`X-Forwarded-Proto`, `X-Forwarded-For`** (configure forward headers in Spring Boot) and **trust only your own proxy**. Without it, redirects go to `http://`.

## Follow-up questions

- **What if the certificate expires?** Clients refuse to connect; renew automatically (cert-manager, ACME).
- **What is forward secrecy?** A private key leaked later still can't decrypt old traffic.
- **Trap:** "HTTPS hides the URL." The host name leaks via SNI and DNS; only path, headers and body are encrypted.
