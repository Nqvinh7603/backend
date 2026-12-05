---
title: "Web attacks and the OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "Five classic attacks seen from a Java backend: how they work and where the defenses belong (mTLS and replay protection, PreparedStatement and an ORDER BY allowlist, output encoding and nonce-based CSP, SameSite and CSRF tokens, rate limiting), the OWASP Top 10:2025 mapped to Spring Security 7, prompt injection in apps that call an LLM, and how to review AI-written security code."
date: 2026-11-18
area: security
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [owasp-top-10, sql-injection, xss, csrf, ddos, spring-security]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · **3. Web attacks and the OWASP Top 10** · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  I["Input is data"] --> I2["bind, whitelist, encode on output"]
  C["A cookie is the user's intent"] --> C2["CSRF token, SameSite"]
  W["Nobody in the middle"] --> W2["check certificates, sign + nonce"]
  T["Traffic is normal"] --> T2["rate limits, a provider"]
```

- Most web vulnerabilities are places where code **trusts the wrong thing**: input is just data, a cookie means the user's intent, the wire is clean.
- **SQL injection**: bind every value; column names and `ORDER BY` can't be bound, so whitelist them.
- **XSS**: encode **on output, per context**, plus a CSP nonce. `HttpOnly` doesn't stop XSS.
- **CSRF** only happens when the browser **sends credentials itself**; a signature doesn't stop replay without a timestamp and nonce.
- OWASP Top 10 (2025) raises awareness, **ASVS** is for verification; don't turn off Spring Security 7 defaults.

**Read on if:** you are about to review an endpoint taking input, or Spring Security config an AI generated.
:::

::::sheet
### Man-in-the-middle and replay
TLS stops a man in the middle if the client **verifies the certificate**. Between backends use mTLS or signed requests. A signature **doesn't stop replay**: sign a timestamp and a nonce too.

```mermaid
flowchart TD
  A["Partner request arrives"] --> B{"Timestamp off by > 5 min?"}
  B -->|"Yes"| X["Reject"]
  B -->|"No"| C{"Signature valid? constant-time"}
  C -->|"No"| X
  C -->|"Yes"| D{"Store nonce atomically, SET NX"}
  D -->|"Seen"| X
  D -->|"New"| E["Process"]
```

### SQL injection
Data mixed into the SQL string is parsed as **code**: `' OR 1=1 --` bypasses login. The main defence is **bind parameters**; column names and `ORDER BY` can't be bound, so use an **allowlist**.

```java
static final Map<String, String> SORTABLE =
    Map.of("name", "username",
           "created", "created_at");
String column = SORTABLE.get(sort);
if (column == null) throw badRequest();
// direction only accepts ASC or DESC
```

### XSS and CSP
XSS is injection into the **browser**: the attacker's script runs with the page's rights and can do anything the user can. Encode **on output, by context**.

- Thymeleaf `th:text` escapes; `th:utext` does not.
- User-authored HTML: an allowlist sanitizer.
- Second layer: strict CSP with a nonce and `strict-dynamic`.
- `HttpOnly` only hides the cookie; it doesn't stop XSS.

### CSRF
The browser **attaches cookies automatically** to every request to a domain, whichever page created it. CSRF only works when authentication is something the browser sends by itself.

| Defence | Effect |
| --- | --- |
| GET never changes state | An `<img>` tag does no harm |
| SameSite `Lax` | No cookie on cross-site POST |
| CSRF token | The evil page can't read it |

### DDoS and the OWASP Top 10
DDoS can only be **mitigated**: L3/L4 goes to a scrubbing provider, L7 is yours. The OWASP Top 10 is an awareness document; the verifiable standard is **ASVS**.

| Layer | Who handles it, how |
| --- | --- |
| L3/L4: floods, amplification | Cloudflare, AWS Shield |
| L7: expensive endpoints | CDN cache, rate limits, `429` |
| OWASP A01 | Broken Access Control: check ownership |

### Remember
- With XSS, CSRF tokens are useless: the script reads them.
- Rate-limit login before hashing the password.
- Cap everything the client controls: body, `size`, lengths.
- Spring Security 7 defaults are fairly safe: don't turn them off.
### Interview points
- XSS vs CSRF? → XSS runs script in the page; CSRF abuses auto-sent cookies.
- When may you disable CSRF? → Only for pure bearer-token APIs, no cookies.
- Injection despite PreparedStatement? → `ORDER BY`, column names, concatenated queries, second-order.
### Common mistakes
- `csrf.disable()` because AJAX got a 403, which means CSRF works.
- Storing the nonce before checking the signature: attackers burn others' nonces.
- Filtering "dangerous characters" on input instead of encoding on output.
::::

## 1. The problem

A login form builds SQL by concatenation: username `' OR 1=1 --` matches **4 of 4** users and logs in without a password. In the same app, a comment containing `<script>` runs on every viewer's machine, admins included. Functional tests stay green.

## 2. Key idea

Every attack is a place where code trusts the wrong thing. The worst case is **data interpreted as commands**.

| Attack | What the code wrongly trusts | Main defense |
| --- | --- | --- |
| **SQL injection** | input is only data | bind `?`; whitelist column names, `ORDER BY` |
| **XSS** | data printed on a page is just text | encode on output; strict CSP nonce as a second layer |
| **CSRF** | an attached cookie means the user meant to send it | CSRF token + SameSite |
| **MITM, replay** | nobody is in the middle, a request arrives once | check certificates; mTLS or sign + timestamp + nonce |
| **DDoS** | traffic is always normal | L3/L4 to a provider; L7 rate limits |
| **Prompt injection** | content fed to an LLM is only data | treat it as untrusted, least-privilege tools |

### 2.1 Which defense, where?

| Defense | Use when | Don't use when |
| --- | --- | --- |
| CSRF token | cookie or Basic auth logins | pure bearer-token APIs |
| Rate limit before password hashing | login, search, export | L3/L4 floods |
| Signed requests + timestamp + nonce | APIs between two backends | |

### 2.2 Common traps

- `HttpOnly` only blocks **reading** the cookie. An XSS script can still `fetch` with `credentials: 'include'`.
- A CSRF 403, a PKIX error or a CORS preflight failure means fix the caller, **not** disable the protection.
- `requestMatchers` match in order: `/api/**` permitAll before `/api/admin/**` means the admin rule is never checked.
- The login endpoint is the cheapest DoS target: each password hash costs ~100 ms of CPU.

## 3. In Java

```java
// SQL: values bound with ?, identifiers through a whitelist
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");
String column = SORTABLE.get(sort);
if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort); // 400
jdbc.query("SELECT username FROM users WHERE id = ? ORDER BY " + column, mapper, id);
// sort = "username; DROP TABLE users" -> 400; ' OR 1=1 -- -> 0 rows

// Spring Security 7: keep CSRF, deny by default
http.csrf(Customizer.withDefaults())
    .authorizeHttpRequests(a -> a
        .requestMatchers("/api/admin/**").hasRole("ADMIN")   // specific first
        .requestMatchers("/login", "/css/**").permitAll()
        .anyRequest().authenticated());
```

Templates: Thymeleaf `th:text` encodes; `th:utext` doesn't. Other languages: Go's `html/template` encodes per context; Node.js `pg` binds with `$1`.

::::deep[Stopping replay between two backends]
TLS stops a man in the middle if the client **checks certificates**. Real risks: code that disables certificate checks, TLS terminating at the load balancer, TLS not knowing who the client is. Between two backends use **mTLS** or sign requests with HMAC over method, path, timestamp, nonce and body.

A signature doesn't stop a valid request being resent. Also sign a **timestamp** (reject skew over 5 minutes) and a **nonce** (remembered only within that window). Check order: timestamp (cheap) → signature (`MessageDigest.isEqual`, constant time) → store the nonce atomically (`SET nonce 1 NX EX 600`). Storing the nonce before checking the signature lets an attacker burn a real client's nonces.
::::

## 4. Working with AI

**Give the AI:** attack tests (`' OR 1=1 --`, `<script>`, cross-site POST without a token, resent requests), dependency scans, a draft CSP header.

**Check in AI-written code:**

- [ ] No SQL/JPQL concatenates values with `+`; `ORDER BY` and column names go through a whitelist.
- [ ] No `th:utext`, `innerHTML` or `dangerouslySetInnerHTML` with user data.
- [ ] No `csrf.disable()` while logins still use cookies.
- [ ] No disabled certificate checks, no CORS `*` with credentials.
- [ ] The last rule is `anyRequest().denyAll()` or `.authenticated()`.

## 5. Exercises

### Exercise 1: An AI-written comments controller

A `formLogin` app with session cookies. The AI notes "fixed the AJAX form's 403; the query uses `JdbcTemplate` so it's safe":

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // the template prints body with th:utext to keep line breaks
}
// SecurityConfig: http.csrf(c -> c.disable())
```

Find the vulnerabilities and fix them.

::::deep[Solution to Exercise 1]
| Vulnerability | Why | Fix |
| --- | --- | --- |
| SQL injection via `sort` | concatenated into `ORDER BY`; `password_hash` can be extracted char by char | whitelist, unknown values get 400; bind `id` with `?` |
| Stored XSS | `th:utext` runs `<script>` on the admin's machine | `th:text` + CSS `white-space: pre-line` |
| CSRF | cookies with CSRF off: another site posts comments as the victim | turn it back on, send the token in an `X-CSRF-TOKEN` header |

Together they make a self-spreading XSS worm. The original 403 meant CSRF was **working correctly**.
::::

### Exercise 2: Two replay defenses

A partner calls `POST /partner/orders` with an HMAC signature. The AI offers: (A) each request carries a "request id", stored on arrival before the signature check; (B) sign a timestamp and nonce, check the timestamp, then the signature, then store the nonce. Pick one and say what changes with three instances.

::::deep[Solution to Exercise 2]
Pick **B**. A must remember every id forever (no time window), and storing the id before checking the signature lets an attacker burn a real client's ids. With three instances the nonce store moves to Redis `SET NX EX`. Add a `key_id` header so keys can rotate without downtime.
::::

## Summary

- Bind every value; whitelist column names and `ORDER BY`.
- Encode on output per context; `HttpOnly` doesn't stop XSS.
- Disable CSRF only for pure bearer-token APIs.
- Replay defense: timestamp → signature → nonce.
- OWASP Top 10 sets priorities, ASVS is for verification.

Read more: [Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm).

## Useful phrases for interviews

- "The root cause of injection is data being interpreted as code, so the fix is to keep them apart with bound parameters."
- "Identifiers can't be bound, so sort columns go through an allowlist and anything else is a 400."
- "We encode on output, according to the context, rather than trying to filter dangerous characters on input."
- "CSP is our second line of defense; we use a nonce-based policy rather than a domain allowlist."
- "CSRF only matters when the browser sends credentials by itself, which is why a pure bearer-token API can turn it off."
- "SameSite is a useful extra layer, but the CSRF token stays our main defense."
- "A signature proves who sent the request, not that it's the first time; for that we add a timestamp and a nonce."
- "You can't prevent a DDoS, you can only absorb and shed it: scrubbing at L3/L4, caching and rate limits at L7."
- "The OWASP Top 10 is for awareness; when we need verifiable requirements we use ASVS."
- "We treat retrieved documents as untrusted input, because prompt injection is just injection aimed at the model."
