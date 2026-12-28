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
  why: "With a passkey the private key is never sent to the server. The server stores only the public key, which can only verify signatures. Without the private key nobody can sign a new challenge."
  wrong:
    - "The private key stays on the user's device; the server never receives it."
    - "A passkey is not a hash of a secret; there is nothing to crack."
    - "Expiring after 30 seconds describes a TOTP code. A passkey is a long-lived key pair."
---

## Short answer

A passkey replaces the password with a key pair: the device holds the private key, the server stores only the public key. Logging in means signing a challenge from the server. Spring Security supports it since 6.4.

| | Password | Passkey |
|---|---|---|
| Server stores | Password hash | Public key |
| DB leak | Can be cracked | Cannot log in |
| Fake site | Still accepts typing | Key is bound to the domain |

**3 points to say:**

1. The server never receives the private key.
2. Each login signs a fresh challenge.
3. The key is bound to the domain, stopping phishing.

## 1. Registration creates the key pair, login signs a challenge

When the user clicks "Create a passkey", the browser asks the server for options, which include a challenge, then calls `navigator.credentials.create`. The device generates a key pair, keeps the private key and sends the public key to the server.

At login the browser asks for options again and calls `navigator.credentials.get`. The user scans a fingerprint or types a PIN, the device signs the challenge, and the server checks the signature with the stored public key. Anyone who steals the credential table has only public keys and can't sign.

Passkeys can sync between the user's own devices through iCloud Keychain, for example, but the private key is still never sent to your server.

## 2. Turning on passkeys with `http.webAuthn` in Spring Security

```java
http.webAuthn(webAuthn -> webAuthn
    .rpId("example.com")
    .allowedOrigins("https://example.com"));
```

`rpId` is the domain the passkey is bound to, and `allowedOrigins` lists the web addresses that may use it. Spring Security ships a registration endpoint `/webauthn/register` and a login endpoint `/login/webauthn`.

## 3. The default `UserCredentialRepository` loses data on restart

The default keeps credentials in memory. Restart the app and every public key is gone, so users can't log in with their passkeys. In production, declare a `JdbcUserCredentialRepository` bean to store them in the DB.

## Follow-up questions

- **Why does it stop phishing?** The browser only uses a passkey for the domain it was registered on; a fake site on another domain cannot get a signature.
- **What is the challenge for?** It is a new value every time, so an old signature cannot be replayed.
- **Trap:** The fingerprint is never sent to the server; it only unlocks the private key on the device.
