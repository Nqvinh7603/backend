---
title: "What's in the OWASP Top 10, and how do you apply it to a Spring Boot project?"
level: mid
access: free
order: 240
subtopic: web-attacks
tags: [owasp, ssrf, spring-boot]
posts: [tan-cong-web-va-owasp-top-10]
related: [idor-object-level-authorization, sql-injection-prevention-java, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
quiz:
  question: "A Spring Boot app exposes `/actuator/env` and `/actuator/heapdump` to the internet. What is the right fix?"
  options:
    - "Leave it, Actuator masks every sensitive value by default"
    - "Change the base path to `/manage` so it is harder to guess"
    - "Block only `heapdump`, since `env` is just configuration"
    - "Expose only `health`, `info`; keep the rest behind auth or an internal port"
  answer: 3
  why: "A heap dump contains secrets and tokens from memory, and `env` leaks configuration: this is Security Misconfiguration. Changing the path is only obscurity; expose just `health` and `info`."
---

## Short answer

The **OWASP Top 10** lists the **most common web risk categories**; it isn't a complete checklist. The current edition is **2025**, and **Broken Access Control** is still #1. In Spring Boot each item maps to **a coding habit** and **a pipeline tool**.

```mermaid
flowchart TD
  C["Write code"] -->|"ownership, PreparedStatement"| P["PR review"]
  P -->|"SAST"| B["Build"]
  B -->|"SCA: Dependency-Check, SBOM"| D["Deploy to staging"]
  D -->|"DAST: ZAP"| R["Production"]
  R -->|"logs, alerts"| C
```

**3 points to say:**

1. **A01 Broken Access Control** is #1 in both 2021 and 2025 and **now absorbs SSRF**: deny-by-default, `@PreAuthorize`, owner checks in the query.
2. New in 2025: **Software Supply Chain Failures** (A03) and **Mishandling of Exceptional Conditions** (A10, **fail closed**).
3. Spring habits: Actuator exposes only `health`, `info`; **parameterized queries**; Argon2/bcrypt; **never log tokens/PII**.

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

## Follow-up questions

- **Which items show up most in real projects?** A01 (IDOR) and A02 (Actuator, CORS, secrets in the repo).
- **DDoS against a public API?** Not solvable in the app alone: CDN/WAF at layers 3–7, gateway rate limits, timeouts and bulkheads, autoscaling with a cost cap.
- **A list closer to backends?** The OWASP API Security Top 10 (BOLA, mass assignment); apps calling LLMs also have the OWASP Top 10 for LLM Applications (led by prompt injection).
- **Trap:** "Passing the OWASP Top 10 means we're secure." It's minimum awareness; for verification use ASVS.
