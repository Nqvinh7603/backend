---
title: "How do HTTP and HTTPS differ, and how does the TLS handshake work?"
level: junior
access: free
order: 20
tags: [https, tls, security]
posts: [web-va-rest-api, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, l4-vs-l7-load-balancer]
---

## Short answer

HTTPS is HTTP over TLS: the same request/response semantics, but data is encrypted, integrity-protected, and the server is authenticated by a certificate. The TLS handshake negotiates algorithms, verifies the certificate, then derives symmetric session keys; TLS 1.3 needs just one RTT. Plain HTTP is cleartext, so anyone on the path can read and modify it.

## Deep dive

### TLS 1.3 handshake
1. **ClientHello**: version, supported cipher suites, key share (ECDHE), SNI with the hostname.
2. **ServerHello + Certificate + Finished**: the server picks a cipher, sends its key share, certificate and a signature proving it holds the private key.
3. The client verifies the chain up to a trusted CA, the hostname and validity; both sides derive the same session key from ECDHE (forward secrecy: leaking the private key later does not decrypt old traffic).
4. Application data is encrypted with symmetric keys (AES-GCM, ChaCha20) — cheap, so TLS's main cost is the handshake, not the encryption.

### TLS termination at the load balancer
Usually the LB/ingress holds the certificate and decrypts, then forwards HTTP (or re-encrypted TLS) to the app. Consequences:
- The app sees scheme `http` and the LB's IP → it must trust `X-Forwarded-Proto` and `X-Forwarded-For` (Spring Boot: `server.forward-headers-strategy=framework`; since Boot 4.2, `server.request.header.forwarded.strategy`), otherwise redirects go to `http://` and `Secure` cookies break.
- Trust those headers only from known proxies, or clients can spoof their IP.
- The LB → app hop is cleartext; for sensitive data or zero-trust, re-encrypt or use mTLS (service mesh).

## Tips & follow-ups

- Separate the three guarantees: confidentiality, integrity, server authentication. Mutual TLS adds client authentication.
- Follow-up: what if the certificate expires? Clients reject the handshake — alert on expiry and automate renewal (cert-manager, ACME).
- Senior point: TLS 1.3 session resumption / 0-RTT cuts latency, but 0-RTT data can be replayed — use it only for idempotent requests.
- **Common misconception:** HTTPS hides the URL. The hostname still leaks via SNI/DNS; only path, query, headers and body are encrypted.
