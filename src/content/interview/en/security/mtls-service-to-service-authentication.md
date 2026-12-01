---
title: "How do services authenticate each other? What is mTLS, and how does it compare with API keys and JWT?"
level: mid
access: free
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
---

## Short answer

Internal calls still have to prove **"I am service A"**. **mTLS** is **two-way** TLS: **both client and server present certificates** signed by an internal CA, giving strong identity and transport encryption at once; the hard part is **issuing and rotating certificates**, usually handed to a **service mesh**.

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

1. Zero trust: internal calls authenticate too; identity is per **workload** (certificate), **not per IP**.
2. **API keys** are weak (secret sent on every request), **JWT client credentials** sit in the middle, **mTLS** is strongest because the **private key never leaves the machine**, but it needs a PKI.
3. A **service mesh** (Istio, Linkerd) does mTLS for you, issues **SPIFFE** certificates that live a few hours and rotate automatically, and lets you write policies like "only `order` may call `payment`".

## 1. How does mTLS differ from ordinary TLS?

| | Ordinary TLS (HTTPS) | mTLS |
|---|---|---|
| Who presents a certificate | Only the server | Both sides |
| Server knows who the client is | No, it relies on tokens | Yes, from the certificate |
| Used for | Browser → website | Service → service |

During the handshake the server sends a `CertificateRequest`; the client sends its certificate and **proves it holds the private key**. Identity is tied to the certificate, **not to an IP**, which suits Kubernetes where pod IPs change constantly.

## 2. Compared with API keys and JWT?

| | API key | JWT (client credentials) | mTLS |
|---|---|---|---|
| Shared secret | Yes, sent on every request | A client secret to obtain tokens | No; the private key never leaves the machine |
| Expiry | Usually none | Minutes | Short-lived certificates (hours, days) |
| Encryption in transit | Needs TLS separately | Needs TLS separately | Built in |
| Operations | Easiest | Needs an authorisation server | Needs a PKI, automatic rotation |

## 3. What does a service mesh do for mTLS?

- Sidecars or per-node proxies (Istio, Linkerd) **do mTLS on the application's behalf**; the app still calls plain HTTP.
- Certificates are issued automatically following **SPIFFE** (`spiffe://cluster/ns/shop/sa/order`), live a few hours, and rotate themselves.
- You can write policies: "only `order` may call `payment`".

## Follow-up questions

- **Does mTLS tell you which user is calling?** No, only which **service**. User identity travels as a JWT from the gateway; in practice you often use **both**.
- **What without a mesh?** Spring Boot uses an **SSL bundle** (`spring.ssl.bundle.*`) and `server.ssl.client-auth=need`; certificates are issued and rotated by cert-manager or Vault PKI.
- **Trap:** "The internal network is safe, plain HTTP is fine." One compromised pod can then read and forge every call in the cluster.

::::deep[Common mTLS errors and how to read them]
- `PKIX path building failed`: the truststore lacks the CA that signed the other side's certificate.
- `bad_certificate` / `certificate_required`: the server demands a certificate the client didn't send (wrong keystore, wrong alias).
- Mass expiry at the same moment: manual rotation was forgotten; short-lived, automatically rotated certificates exist precisely to avoid this.
- A valid certificate is still rejected: the SAN doesn't match the host name being called.

`openssl s_client -connect payment:8443 -cert client.pem -key client.key` shows the certificate chain and the specific handshake error.
::::
