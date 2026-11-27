---
title: "What's in the OWASP Top 10, and how do you apply it to a Spring Boot project?"
level: mid
access: free
order: 160
tags: [owasp, ssrf, spring-boot]
posts: [tan-cong-web-va-owasp-top-10]
related: [idor-object-level-authorization, sql-injection-prevention-java, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
---

## Short answer

The OWASP Top 10 lists the most common categories of web risk; it's not a complete checklist. The current edition is **2025** (replacing 2021): Broken Access Control is still first, then Security Misconfiguration, Software Supply Chain Failures, Cryptographic Failures, Injection, Insecure Design, Authentication Failures, Software or Data Integrity Failures, Security Logging and Alerting Failures, and the new Mishandling of Exceptional Conditions. In Spring Boot each item maps to a concrete habit: ownership checks, parameterized queries, Actuator configuration, dependency scanning.

## Deep dive

| 2025 (2021 position) | Applying it in Spring Boot |
|---|---|
| A01 Broken Access Control (A01; absorbs SSRF, formerly A10) | Deny by default, `@PreAuthorize`, ownership in the query (IDOR), validate user-supplied URLs |
| A02 Security Misconfiguration (A05) | Expose only Actuator `health`, `info`; no stack traces in errors; CORS whitelist |
| A03 Software Supply Chain Failures (extends A06 Vulnerable Components) | Dependabot/Renovate, OWASP Dependency-Check, SBOM, pin CI actions |
| A04 Cryptographic Failures (A02) | TLS, Argon2/bcrypt, AES-GCM, secrets in Vault/KMS |
| A05 Injection (A03) | `PreparedStatement`, JPA parameters, `ORDER BY` whitelist; XSS lives here |
| A06 Insecure Design (A04) | Threat modeling, rate-limiting sensitive flows (OTP, password reset) |
| A07 Authentication Failures (A07) | MFA, lockout on repeated failures, session fixation, proper JWT validation |
| A08 Software or Data Integrity Failures (A08) | Don't deserialize untrusted data; sign artifacts |
| A09 Security Logging and Alerting Failures (A09) | Log logins/access denials, never log tokens/PII, alert on them |
| A10 Mishandling of Exceptional Conditions (new) | Fail closed: an exception inside an access check must not let the request through; the global error handler leaks no details |

Compared with 2021: Security Misconfiguration rises to #2, Software Supply Chain Failures and Mishandling of Exceptional Conditions are added, and SSRF folds into Broken Access Control. Source: [top10.owasp.org/2025](https://top10.owasp.org/2025).

### SSRF

A "fetch image from URL" feature or user-supplied webhook URL → the attacker points it at `http://169.254.169.254/` (cloud metadata, leaking IAM credentials) or `http://localhost:8080/actuator`. Defences: whitelist domains/schemes, resolve DNS and block private/loopback/link-local IPs, re-check after every redirect (or disable redirects), defeat DNS rebinding by connecting to the exact IP you checked, run the fetcher in a restricted egress network; on AWS enable IMDSv2.

### DDoS on a public API

Not solved in the application alone: CDN/WAF at layers 3–7, rate limiting per IP/API key at the gateway, timeouts and bulkheads in services, autoscaling with a cost cap.

## Tips & follow-ups

- Follow-up: "Which items do you hit most in real projects?" → A01 (IDOR) and A02 (Actuator, CORS, secrets in the repo).
- Strong point: tie each item to pipeline tooling — SAST, DAST (ZAP), SCA — instead of just reciting the list.
- Mention the OWASP API Security Top 10 (BOLA, mass assignment), which fits REST backends more closely; if the app calls an LLM, there's also the OWASP Top 10 for LLM Applications, led by prompt injection.
- **Common misconception:** "Passing the OWASP Top 10 means we're secure" — it's an awareness baseline, not a verification standard (use ASVS for that).
