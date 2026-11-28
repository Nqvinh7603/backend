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

The **OWASP Top 10** is a list of the **most common web risk categories**, not a complete checklist. The current edition is **2025** (replacing 2021): **Broken Access Control** stays on top, followed by Security Misconfiguration, Software Supply Chain Failures, Cryptographic Failures, Injection… and a new entry, **Mishandling of Exceptional Conditions**. In Spring Boot each item maps to a concrete habit: ownership checks, parameterized queries, Actuator configuration, dependency scanning.

## 1. The ten items and how to apply them?

| 2025 (2021 position) | Applying it in Spring Boot |
|---|---|
| A01 Broken Access Control (A01; absorbs SSRF, formerly A10) | Deny-by-default, `@PreAuthorize`, owner checks in queries (IDOR), validating user-supplied URLs |
| A02 Security Misconfiguration (A05) | Actuator exposes only `health`, `info`; no stack traces; CORS whitelist |
| A03 Software Supply Chain Failures (expands A06) | Dependabot/Renovate, OWASP Dependency-Check, SBOMs, pinned CI actions |
| A04 Cryptographic Failures (A02) | TLS, Argon2/bcrypt, AES-GCM, secrets in Vault/KMS |
| A05 Injection (A03) | `PreparedStatement`, JPA parameters, `ORDER BY` whitelists; XSS lives here |
| A06 Insecure Design (A04) | Threat modeling, rate limits on sensitive flows (OTP, password reset) |
| A07 Authentication Failures (A07) | MFA, lockout after failures, session fixation, correct JWT validation |
| A08 Software or Data Integrity Failures (A08) | No deserialization of untrusted data; signed artifacts |
| A09 Security Logging and Alerting Failures (A09) | Log logins/denials, never tokens/PII, with alerts |
| A10 Mishandling of Exceptional Conditions (new) | Fail closed: an exception during an authorization check must not let the request through; error handlers leak no details |

Versus 2021: Misconfiguration rose to #2, Supply Chain and Exceptional Conditions are new, SSRF merged into Broken Access Control. Source: [top10.owasp.org/2025](https://top10.owasp.org/2025).

## 2. How do you prevent SSRF?

An "import image from URL" feature or user-supplied webhook URL → the attacker points it at `http://169.254.169.254/` (cloud metadata, leaking IAM credentials) or `http://localhost:8080/actuator`.

- **Whitelist** domains/schemes.
- **Resolve DNS, then block** private/loopback/link-local IPs; re-check after every redirect (or disable redirects).
- **Defeat DNS rebinding**: connect to exactly the IP you checked.
- **Restricted egress** for the fetcher; on AWS enable **IMDSv2**.

## 3. DDoS against a public API?

Not solvable in the application alone: **CDN/WAF** at layers 3–7, **rate limits** per IP/API key at the gateway, timeouts and bulkheads in services, autoscaling with a cost cap.

## Summary

- The current OWASP Top 10 is the 2025 edition; Broken Access Control is #1.
- New: Supply Chain Failures, Mishandling of Exceptional Conditions; SSRF folded into A01.
- Each item ties to a coding habit and a pipeline tool.
- The Top 10 is minimum awareness, not a verification standard.

## Follow-up questions

- **Which items show up most in real projects?** A01 (IDOR) and A02 (Actuator, CORS, secrets in the repo).
- **Bringing it into the pipeline?** SAST, DAST (ZAP), SCA for dependencies, rather than just reading the list.
- **A list closer to backends?** The OWASP API Security Top 10 (BOLA, mass assignment); apps calling LLMs also have the OWASP Top 10 for LLM Applications (led by prompt injection).
- **Trap:** "Passing the OWASP Top 10 means we're secure." It's minimum awareness; for verification use ASVS.
