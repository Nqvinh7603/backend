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
    - "Identity lives in the workload's certificate. A recreated pod gets a new IP, so an IP cannot serve as identity."
---

## Short answer

mTLS is two-way TLS: client and server both present a certificate signed by an internal CA. Traffic is encrypted and each side knows for sure who the other is. The hard part is issuing and rotating certificates.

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

## 1. mTLS adds the client's certificate to the TLS handshake

`order` opens a connection to `payment`. With plain TLS only `payment` presents a certificate, so `payment` has no idea who is calling.

With mTLS, `payment` also asks for `order`'s certificate, checks the CA signature and reads the identity inside. `order` must also sign the handshake data with its private key, so copying the certificate file without the key is not enough to pose as `order`.

## 2. API keys and JWTs still travel with the request

An API key is the easiest to set up, but it goes along with every request and usually lives for a long time. If a proxy logs the header, the key can be reused.

A JWT from client credentials is better, since it expires in minutes and can carry a `scope`, though it can be reused until then. mTLS sends no secret at all; in return you have to run a CA.

With few services, JWTs are enough. Pick mTLS when you already run a service mesh or need an identity per workload.

## 3. Istio and Linkerd rotate certificates for you

The mesh's proxies handle mTLS, so application code stays the same. Certificates live 24 hours by default and are rotated before they expire. You can write rules such as only `order` may call `payment`.

Istio defaults to `PERMISSIVE` mode, which still accepts unencrypted connections. To require mTLS, switch to `STRICT`.

## Follow-up questions

- **Why not authenticate by IP?** A recreated pod gets a new IP, and the old one may go to a different service.
- **What if a certificate expires?** Every call that uses it fails at the handshake. Automate rotation and alert before expiry.
- **Trap:** Skipping authentication because the service is only on the internal network. An attacker who takes over one pod can call every other service.
