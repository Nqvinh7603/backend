---
title: "How do passkeys (WebAuthn) work? How does Spring Security support them?"
level: senior
access: pro_only
order: 500
subtopic: spring-security-oauth
tier: extended
tags: [passkey, webauthn, passwordless]
posts: [xac-thuc-session-cookie-va-jwt]
related: [two-factor-totp-how-it-works-spring, password-storage-bcrypt-argon2, oauth2-vs-oidc-authorization-code-pkce]
quiz:
  question: "A site that uses passkeys leaks its whole credential table. Can the attacker log in as the users?"
  options:
    - "Yes: that table holds the users' private keys"
    - "No: the server stores only public keys and cannot sign a challenge"
    - "Yes: they only need to crack the passkey hash"
    - "No: because a passkey expires after 30 seconds"
  answer: 1
  why: "With a passkey the private key never leaves the user's device. The server stores only the public key, which can only verify signatures. Without the private key nobody can sign a new challenge."
  wrong:
    - "The private key stays on the user's device; the server never receives it."
    - "A passkey is not a hash of a secret; there is nothing to crack."
    - "Expiring after 30 seconds describes a TOTP code. A passkey is a long-lived key pair."
---

## Short answer

A passkey replaces the password with a key pair. The **private key** stays on the device; the server stores only the **public key**. Logging in means signing a challenge from the server. Spring Security supports it since 6.4.

| | Password | Passkey |
|---|---|---|
| Server stores | Password hash | Public key |
| DB leak | Can be cracked | Cannot log in |
| Fake site | Still accepts typing | Key is bound to the domain |

**3 points to say:**

1. The private key never leaves the device.
2. Each login signs a fresh challenge.
3. The key is bound to the domain, stopping phishing.

## 1. What are the two flows?

- **Registration:** the browser calls `navigator.credentials.create`, the device creates a key pair, the public key goes to the server.
- **Login:** the browser calls `navigator.credentials.get`, the device signs the challenge, the server verifies with the public key.

Both start by asking the server for options, which carry the challenge.

## 2. How do you configure Spring Security?

```java
http.webAuthn(webAuthn -> webAuthn
    .rpId("example.com")
    .allowedOrigins("https://example.com"));
```

`rpId` is the site's domain. Spring Security ships a registration endpoint `/webauthn/register` and a login endpoint `/login/webauthn`.

## 3. Where are credentials stored?

In a `UserCredentialRepository`. The default is in-memory and lost on restart; production uses the JDBC one.

## Follow-up questions

- **Why does it stop phishing?** The browser only uses a passkey for the domain it was registered on; a fake site on another domain cannot get a signature.
- **What is the challenge for?** It is a new value every time, so an old signature cannot be replayed.
- **Trap:** "The fingerprint is sent to the server." The fingerprint only unlocks the private key on the device.
