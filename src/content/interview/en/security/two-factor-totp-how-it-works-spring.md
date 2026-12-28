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

The server and the authenticator app hold the same secret. Each computes a code from that secret and the current time (RFC 6238, 30 seconds per step), so both get the same code with no network.

| Step | What happens |
|---|---|
| Enrol | Server creates a secret, shows a QR code to scan |
| Confirm | User types a first code to turn 2FA on |
| Log in | Password first, then the code |

**3 points to say:**

1. Code = HMAC(secret, time step).
2. No SMS and no network needed.
3. The app checks the TOTP code itself, usually with a library.

## 1. A TOTP code comes from the secret and a 30-second step

From 09:00:00 to 09:00:29 the step number `T` stays the same, so the phone and the server get the same code. At 09:00:30 `T` goes up by one and the code changes.

```text
T    = floor(unixTime / 30)
code = truncate(HMAC-SHA1(secret, T))   // usually 6 digits
```

Clocks can be a few seconds apart, so the server usually accepts one neighbouring step as well.

## 2. Adding the TOTP check to a Spring login flow

The Spring Security reference (7.2) doesn't describe a built-in TOTP mechanism. Its "one-time token" is a code the server creates and sends to the user, often by email, which is not TOTP. Use a TOTP library and wire it into the login yourself:

1. Password correct: no full session yet, the user may only call the endpoint that takes the code.
2. Ask for the code, recompute it from the user's secret and compare.
3. Only a correct code gets the session or JWT.

## 3. Encrypt the TOTP secret, don't hash it

The server needs the original secret at every login to compute the code, so a one-way hash like the one used for passwords won't work. Keep the decryption key outside the DB, in a KMS for example, in case a DB backup leaks.

## Follow-up questions

- **What if the phone is lost?** Use one of the single-use recovery codes issued when 2FA was turned on.
- **How do you stop guessing?** Limit the attempts, and never accept a code that was already used.
- **Trap:** Issuing the full JWT right after the password and asking for the code later makes 2FA useless, because the client can already call the API.
