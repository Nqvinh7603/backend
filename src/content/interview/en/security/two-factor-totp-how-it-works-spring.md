---
title: "How does TOTP two-factor authentication (Google Authenticator) work? How do you add it to a Spring app?"
level: mid
access: pro_only
order: 470
subtopic: spring-security-oauth
tier: extended
tags: [2fa, totp, mfa]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spring-security-userdetailsservice-passwordencoder-login-flow, password-storage-bcrypt-argon2, passkey-webauthn-how-it-works-spring-security]
quiz:
  question: "Why can the server check a TOTP code even though the authenticator app sent nothing to the server beforehand?"
  options:
    - "The authenticator app calls the server's API every 30 seconds"
    - "The server pushes the code to the phone, then compares"
    - "Both sides hold the same secret and compute the code from the current time"
    - "The code is signed with a private key held in the phone"
  answer: 2
  why: "TOTP (RFC 6238) computes the code from a shared secret and the current time step, 30 seconds per step by default. Server and app compute it separately and get the same code, so no channel is needed."
  wrong:
    - "An authenticator app works offline; it calls no server."
    - "A code sent by the server is SMS or email OTP, not TOTP."
    - "Signing with a private key is how passkeys (WebAuthn) work; TOTP uses a shared secret."
---

## Short answer

The server and the authenticator app hold the same **secret**. Both compute a code from that secret and the current time (RFC 6238, 30 seconds per step), so they get the same code with no network. The server recomputes and compares.

| Step | What happens |
|---|---|
| Enrol | Server creates a secret, shows a QR code to scan |
| Confirm | User types a first code to turn 2FA on |
| Log in | Password first, then the code |

**3 points to say:**

1. Code = HMAC(secret, time step).
2. No SMS and no network needed.
3. The app checks the TOTP code itself, usually with a library.

## 1. How is the code computed?

```text
T    = floor(unixTime / 30)
code = truncate(HMAC-SHA1(secret, T))   // usually 6 digits
```

Clocks drift, so the server usually accepts one neighbouring step as well.

## 2. How does it fit into a Spring app?

The Spring Security reference (7.2) does not describe a built-in TOTP mechanism. Its "one-time token" is a code the server creates and sends to the user (often a link by email), which is not TOTP. The app checks the code itself, usually with a TOTP library:

1. Password correct: no full session yet.
2. Ask for the code, recompute it from the user's secret, compare.
3. Only then issue the session or JWT.

## 3. How do you store the secret?

Encrypt it. It cannot be hashed like a password, because the server needs the original secret to compute codes.

## Follow-up questions

- **What if the phone is lost?** Give one-time recovery codes when 2FA is turned on.
- **How do you stop guessing?** Rate-limit attempts, and never accept a code that was already used.
- **Trap:** "Hash the TOTP secret like a password." Once hashed, the server can no longer compute the code.
