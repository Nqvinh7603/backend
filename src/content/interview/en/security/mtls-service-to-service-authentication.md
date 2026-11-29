---
title: "How do services authenticate each other? What is mTLS, and how does it compare with API keys and JWT?"
level: mid
access: free
order: 340
subtopic: spring-security-oauth
tags: [mtls, service-to-service, zero-trust, spiffe]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, ma-hoa-hash-va-chu-ky-so]
related: [http-vs-https-tls-handshake, oauth2-vs-oidc-authorization-code-pkce, authentication-vs-authorization-401-403]
---

## Short answer

Internal calls have no user, so a service must prove **"I am service A"**. Three common ways: **API keys** (simple, weak), **JWT client credentials** (short-lived tokens from an authorisation server), and **mTLS**: **two-way** TLS where **both client and server present certificates** signed by an internal CA. mTLS gives strong cryptographic identity and encryption in transit at once; the hard part is **issuing and rotating certificates**, usually handed to a **service mesh**.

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

## Summary

- Internal calls need authentication too (zero trust).
- mTLS: both sides present certificates; identity per workload, not per IP.
- API keys are weak, JWT is in the middle, mTLS is strongest but needs a PKI.
- A mesh automates certificates and policies.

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
