---
title: "How do HTTP and HTTPS differ, and how does the TLS handshake work?"
level: junior
access: free
order: 120
subtopic: http-network
tags: [https, tls, security]
posts: [web-va-rest-api, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, l4-vs-l7-load-balancer]
---

## Short answer

**HTTPS is HTTP over TLS**: the same request/response semantics, but data is **encrypted**, **integrity-protected**, and the server is **authenticated by a certificate**. The TLS handshake agrees on algorithms, verifies the certificate and derives a **symmetric session key**; TLS 1.3 takes just **1 RTT** (one round trip). HTTP sends plaintext, so anyone on the path can read and modify it.

## 1. What does the TLS 1.3 handshake involve?

1. **ClientHello**: version, cipher suites, key share (ECDHE), **SNI** with the hostname.
2. **ServerHello + Certificate + Finished**: the server picks a cipher, sends its key share, certificate and a signature proving it holds the private key.
3. **Client verifies**: chain to a trusted CA, hostname, validity; both sides derive the same session key from ECDHE.
4. **Data** is encrypted with a symmetric key (AES-GCM, ChaCha20): fast, so the main cost is the handshake.

**Forward secrecy**: leaking the private key later still can't decrypt past traffic.

## 2. What does TLS give you?

- **Confidentiality**: outsiders can't read it.
- **Integrity**: tampering in transit is detected.
- **Authentication**: it really is that server. **Mutual TLS** adds client authentication.

## 3. TLS terminated at the load balancer: what must the app handle?

The LB/ingress holds the certificate, decrypts, and forwards HTTP to the app:

- The app sees scheme `http` and the LB's IP, so it must trust **`X-Forwarded-Proto`, `X-Forwarded-For`**. Spring Boot: `server.forward-headers-strategy=framework` (from Boot 4.2, `server.request.header.forwarded.strategy`). Without it, redirects go to `http://` and `Secure` cookies break.
- **Trust those headers only from known proxies**, so clients can't spoof IPs.
- The LB → app hop is plaintext; for sensitive data or zero trust, re-encrypt or use **mTLS** (service mesh).

## Summary

- HTTPS = HTTP + TLS: encryption, integrity, server authentication.
- TLS 1.3: 1 RTT, ECDHE, forward secrecy.
- The main cost is the handshake, not the encryption.
- TLS at the LB: configure forwarded headers, trust only proxies.

## Follow-up questions

- **An expired certificate?** Clients refuse the handshake; alert on expiry and renew automatically (cert-manager, ACME).
- **Any risk with TLS 1.3 0-RTT?** 0-RTT data can be replayed; use it only for idempotent requests.
- **What is session resumption for?** It skips part of the handshake for repeat connections, cutting latency.
- **Trap:** "HTTPS hides the URL." The hostname still leaks via SNI/DNS; only path, query, headers and body are encrypted.
