---
title: "How do services authenticate each other? What is mTLS, and how does it compare with API keys and JWT?"
level: mid
access: pro
order: 610
subtopic: service-to-service
tags: [mtls, service-to-service, zero-trust, spiffe]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, ma-hoa-hash-va-chu-ky-so]
related: [http-vs-https-tls-handshake, oauth2-vs-oidc-authorization-code-pkce, authentication-vs-authorization-401-403]
quiz:
  question: "Service `order` calls `payment` on the internal network; the team is torn between an API key and mTLS. What is the core strength of mTLS?"
  options:
    - "Encrypting the transport, which an API key over HTTPS cannot do"
    - "The private key never leaves the host, so requests carry no secret"
    - "It needs no CA or certificate issuing process"
    - "It identifies callers by the pod's source IP"
  answer: 1
  why: "An API key is a secret sent with every request, so leaking it in a log or proxy means reuse; mTLS proves identity with a private key that is never sent. The cost is PKI to issue and rotate certificates; identity is per workload, not per IP."
  wrong:
    - "HTTPS already encrypts the transport, so an API key over HTTPS has that too. It is not the difference."
    - "The opposite: mTLS needs an internal CA to issue and rotate certificates, which is exactly its cost."
    - "Identity lives in the workload's certificate. A pod's IP changes on every restart, so it cannot serve as identity."
---

## Short answer

**mTLS** is **two-way** TLS: **both client and server present certificates** signed by an internal CA. It gives **strong identity** and **encrypted traffic**; the hard part is **issuing and rotating certificates**.

```mermaid
sequenceDiagram
  participant A as Service order
  participant B as Service payment
  A->>B: ClientHello
  B-->>A: payment's certificate
  A->>B: order's certificate
  B->>B: Check CA signature, identity
  A->>B: Encrypted HTTP request
```

**3 points to say:**

1. Internal calls must authenticate too.
2. The private key never leaves the machine.
3. A service mesh issues and rotates certificates.

## 1. How does mTLS differ from plain TLS?

Like entering a building: plain TLS is you checking the guard's badge; mTLS is both sides checking each other's badges.

- Plain TLS: only the server proves its identity.
- mTLS: the client also presents a certificate, and the server checks the signing CA.

## 2. Compared with API keys and JWTs?

| Approach | Secret sent each request? | Strength |
|---|---|---|
| API key | yes, a log leak means reuse | weak |
| JWT client credentials | short-lived token | medium |
| mTLS | no, the private key stays put | strong, needs PKI |

## 3. What does a service mesh do?

Istio or Linkerd turn on mTLS between services, issue certificates that live a few hours and rotate them, and let you write rules like "only `order` may call `payment`".

## Follow-up questions

- **Why not authenticate by IP?** IPs change constantly in containers, and an attacker inside the network can spoof them.
- **What if a certificate expires?** Calls fail en masse; automate rotation and alert before expiry.
- **Trap:** "It's the internal network, so no authentication is needed." An attacker who gets in can call every service.
