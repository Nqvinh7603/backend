---
title: "Web attacks and the OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "Five classic attacks seen from a Java backend: how they work and where the defenses belong (mTLS and replay protection, PreparedStatement and an ORDER BY allowlist, output encoding and nonce-based CSP, SameSite and CSRF tokens, rate limiting), the OWASP Top 10:2025 mapped to Spring Security 7, prompt injection in apps that call an LLM, and how to review AI-written security code."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [owasp-top-10, sql-injection, xss, csrf, ddos, spring-security]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · **3. Web attacks and the OWASP Top 10** · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  I["Input is just data"] --> I2["bind, allowlist, encode on output"]
  C["A cookie means intent"] --> C2["CSRF token, SameSite"]
  W["Nobody on the wire"] --> W2["verify certs, sign + nonce"]
  T["Traffic is normal"] --> T2["rate limits, a provider"]
```

- Most web vulnerabilities are code trusting the wrong thing: that input is data, a cookie is intent, the wire is clean.
- SQL injection: bind every value; column names and `ORDER BY` can't be bound, so they go through an allowlist.
- XSS: encode **on output, by context**, plus a nonce-based CSP. `HttpOnly` doesn't stop XSS.
- CSRF only happens when the browser **sends credentials by itself**; a signature doesn't stop replay without a timestamp and nonce.
- The OWASP Top 10:2025 is for awareness, ASVS for verification; don't switch off Spring Security 7's defaults.

**Read on if:** you write endpoints that take user input, log users in with cookies, or are about to review an AI-generated Spring Security config.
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

## 1. The real problem

A login form concatenates SQL: the username `' OR 1=1 --` matches 4 of 4 users and gets in without a password. In the same app, a comment holding a `<script>` runs on every viewer's machine, admins included. The functional tests are still green.

## 2. Why it happens

**Key idea:** every attack is a spot where the code **trusts the wrong thing**; the worst case is data being read as a command.

Picture the backend as a doorman who trusts a note saying "let me in" because it claims to come from the boss.

```mermaid
flowchart LR
  U["User input"] -->|"pasted into SQL"| S["Database runs it as a command"]
  U -->|"printed raw into HTML"| B["Browser runs it as script"]
  U -->|"stuffed into a prompt"| L["LLM follows it as an instruction"]
  K["Cookie the browser attaches"] -->|"sent by an evil page"| A["Backend assumes the user meant it"]
  R["Captured valid request"] -->|"sent again unchanged"| A
```

| Attack | What the code wrongly trusts | Outside Java |
| --- | --- | --- |
| **SQL injection** | that input is only data | Go, Node.js, PHP string-built SQL all suffer it |
| **XSS** (cross-site scripting) | that data printed into a page is just text | any non-escaping template, `innerHTML` |
| **CSRF** (cross-site request forgery) | that an attached cookie means the user sent it on purpose | any app that logs in with cookies |
| **MITM, replay** | that nobody is in the middle and a request arrives once | any API between two systems |
| **DDoS** | that traffic is always normal | every public endpoint |

Apps that call an LLM get one more attack with the same root: **prompt injection** (LLM01 in the OWASP Top 10 for LLM Applications 2025). An email or document fed into the prompt says "ignore previous instructions" and the model complies; there's no `PreparedStatement` for prompts.

## 3. Mental model

**Key idea:** keep data apart from commands, encode at the output, authenticate with something the browser doesn't send by itself, and cap everything the client controls.

| Defense | Use when | Don't use when |
| --- | --- | --- |
| Bound parameters (`?`, `:param`) | every value going into SQL, including values read from the DB | column names, `ORDER BY`: allowlist those |
| Encoding on output, by context | all data going into HTML, JavaScript, URLs | as a swap for filtering "dangerous characters" on input |
| Strict CSP (nonce + `strict-dynamic`) | as a second line after encoding | in place of encoding |
| CSRF token + SameSite | cookie or Basic auth logins | pure bearer-token APIs |
| mTLS or request signing + timestamp + nonce | backend-to-backend APIs | |
| Rate limiting before password hashing | login, search, export | L3/L4 floods: hand those to a provider |

When a protection throws an error (a CSRF 403, a PKIX error, a CORS preflight failure), fix the caller, **don't switch it off**. Use the OWASP Top 10 to prioritize; use **ASVS** to verify.

## 4. In Java and Spring

**Key idea:** each defense is a few lines; Spring Security 7 turns on the rest, so don't turn it off.

```java
// SQL: values bound with ?, identifiers through an allowlist
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");
String column = SORTABLE.get(sort);
if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort); // answer 400
jdbc.query("SELECT username FROM users WHERE id = ? ORDER BY " + column, mapper, id);

// XSS: Thymeleaf th:text escapes; th:utext does not

// Spring Security 7 (Spring Boot 4): lambda DSL only, and() is gone
@Bean
SecurityFilterChain app(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/admin/**").hasRole("ADMIN")
            .requestMatchers("/api/**").authenticated()
            .anyRequest().denyAll())        // deny by default
        .csrf(csrf -> csrf.spa())           // SPA reads the XSRF-TOKEN cookie, sends an X-XSRF-TOKEN header
        .build();
}
```

Other stacks: Go has `database/sql` and `html/template`, which encodes by context; Node.js `pg` binds with `$1`; C# has `SqlParameter` and anti-forgery tokens. The JDBC code ran on JDK 21 against H2; the Spring Security configuration wasn't run inside a real application.

::::deep[Man-in-the-middle: how far HTTPS gets you, mTLS or request signing, replay protection]
TLS stops a man-in-the-middle as long as the client validates the certificate; between two backends use mTLS or signed requests, plus replay protection.

The real risks with HTTPS in place: code that **turns off certificate validation**, and TLS **terminated in the middle** (a load balancer or gateway decrypts and forwards). Also, TLS only authenticates the **server** and doesn't know who the client is.

An attacker sits in the middle (public Wi-Fi, poisoned DNS, a proxy) and reads or changes traffic. You often hear that between two backends "HTTPS is not safe at all"; that's overstated, the real risks are the three points above.

Between two backends: **mTLS** (the client presents a certificate too) or **request signing** with an HMAC over method, path, timestamp, nonce and body, as [VNPay](/en/posts/tich-hop-cong-thanh-toan-vnpay) does. Request signing can use an HMAC or a digital signature over a canonical string.

A signature **doesn't** stop a valid request from being sent again unchanged. Sign a **timestamp** too (reject anything more than 5 minutes off) and a **nonce** (you only remember nonces seen **within that window**). A replay is capturing a valid request and sending it again unchanged. A common suggestion is a "request id"; that's not enough, because the server would have to remember every id forever. The timestamp bounds the window; the nonce (a number used once) blocks repeats inside it.

:::pitfall[Recording the nonce before checking the signature lets an attacker burn other clients' nonces]{level=senior}
The right order: check the timestamp (cheap), verify the signature with a constant-time comparison, and only then record the nonce atomically (`putIfAbsent`, `SET NX`).
:::

Record the nonce before verifying the signature, and an attacker can send junk requests carrying the nonce a real client is about to use, so the real request gets rejected.

:::tradeoff[mTLS or HMAC request signing for backend-to-backend APIs]{level=senior}
- **mTLS**: no change to business code, the private key never leaves the client, revocation goes through the CA. But it only protects **each TLS hop**: behind a load balancer that terminates TLS, the app has to trust a header the proxy adds. Running a CA and rotating certificates takes effort.
- **Request signing**: the signature travels with the content end to end, survives proxies and can be stored as evidence. In exchange both sides must agree on how to canonicalize the signed string, and you build replay protection yourself.
- Financial partners often require both. Inside a cluster, a service mesh that issues mTLS automatically is the cheapest option.
:::

```java
String verify(String method, String path, long ts, String nonce, String body, String signature) throws Exception {
    Instant now = clock.instant();
    if (Duration.between(Instant.ofEpochSecond(ts), now).abs().compareTo(window) > 0) return "REJECT: stale timestamp";
    String expected = hmacHex(key, method + "\n" + path + "\n" + ts + "\n" + nonce + "\n" + body);
    if (!MessageDigest.isEqual(expected.getBytes(US_ASCII), signature.getBytes(US_ASCII))) return "REJECT: bad signature";
    seenNonces.values().removeIf(t -> t.isBefore(now.minus(window.multipliedBy(2))));
    if (seenNonces.putIfAbsent(nonce, now) != null) return "REJECT: replayed nonce";
    return "ACCEPT";
}
```

Test run: the first request is `ACCEPT`, the resend `replayed nonce`, a changed amount `bad signature`, a resend 10 minutes later `stale timestamp`. With several instances the nonce store moves to Redis: `SET nonce 1 NX EX 600`.
::::

::::deep[SQL injection: how it works, what's already bound and what still leaks]
Data mixed into the SQL string gets read by the parser as code; bind parameters, and where binding isn't possible (column names, `ORDER BY`) use an allowlist.

Username `' OR 1=1 --`: the quote closes the string, `OR 1=1` is always true, `--` comments out the password check. On H2 with 4 users: concatenation counts 4 rows (login succeeds), `PreparedStatement` counts 0. Besides bypassing login, attackers use `UNION SELECT` to read other tables, and blind injection to extract data bit by bit through response timing.

| Already bound | Still injectable |
| --- | --- |
| `JdbcTemplate` with `?`, `NamedParameterJdbcTemplate` | Concatenation into JPQL, native queries |
| JPQL `:param`, the Criteria API, derived queries | `ORDER BY`, column names, even values read back from the DB |

:::pitfall[Column names and sort direction can't be bound as parameters]{level=mid}
`?` only replaces a **value**, not an identifier or a keyword (`ASC`/`DESC`): allowlist `sort`, unknown values get a 400.
:::

```java
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");

static String orderBy(String sort, String dir) {
    String column = SORTABLE.get(sort);
    if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort);
    return " ORDER BY " + column + ("desc".equalsIgnoreCase(dir) ? " DESC" : " ASC");
}
```

`PreparedStatement` sends the SQL with `?` placeholders and the values **separately**: the database parses the statement first, and values are only data. Like a printed form: whatever you write in the blanks can't change the form itself. Stored procedures are injectable too when they build dynamic SQL by concatenation inside.

`sort` often gets pasted straight into `ORDER BY`: where injection survives longest in code that "already uses PreparedStatement everywhere". The allowlist: `name` → `username`, `created` → `created_at`; only two sort directions are accepted.

Extra layers:

- Allowlist input validation (Bean Validation), only as defense in depth.
- A **least-privilege** DB account: no DDL, no superuser, migrations under a different account.
- Never return raw SQL errors to the client ([error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)).
- Bind values read from the DB too (second-order, just below).

**Probing through `ORDER BY`** (the hole in Exercise 1, section 6): put `CASE WHEN (SELECT substr(password_hash,1,1) FROM users ...) = '$' THEN author ELSE body END` into `sort` and you can extract data one character at a time through the result order.

:::til[Second-order SQL injection: clean when stored, toxic when used]{level=mid}
The username `admin'--` is stored safely with a `PreparedStatement`. Months later, a reporting job reads it from the database and **concatenates** it into another query because "data from our own DB is trustworthy". The rule: every value that goes into SQL is bound, whether it came from a request, the database, a file or a queue.
:::

:::pitfall[A bound LIKE parameter still carries the user's wildcards]{level=mid}
`WHERE username LIKE ?` with `"%" + term + "%"` isn't injectable, but `term = "_"` matches every username and `%` matches everything: wrong results plus a user-controlled full table scan. Escape `\`, `%` and `_`, then declare `ESCAPE '\'`; in the demo, searching for `_` after escaping returns only `an_nguyen`. A `%term%` pattern can't use a B-tree index, so large tables need `pg_trgm` or full-text search.
:::
::::

::::deep[XSS: three variants, context-aware encoding and CSP nonces]
XSS is injection into the browser; the main defense is context-aware encoding on output, with CSP as the second line.

Three variants: **stored** (in the DB, the most dangerous), **reflected** (a URL parameter), **DOM-based** (client-side `innerHTML`). The script runs with the origin's privileges: it **can do anything the user can do**. Stored XSS is saved in the DB and shown to everyone; reflected sits in a URL parameter and is echoed into the page; DOM-based is client-side JavaScript writing data into `innerHTML`.

:::pitfall[An HttpOnly cookie doesn't stop XSS, it only stops reading the cookie]{level=mid}
The script can still call `fetch('/api/transfer', {method: 'POST', credentials: 'include'})` and the browser attaches the cookie for it.
:::

| Context | Example | Encoding |
| --- | --- | --- |
| HTML body | `<p>${comment}</p>` | `<` → `&lt;`, `&` → `&amp;`, quotes → entities |
| JavaScript | `<script>var x = '${v}'</script>` | avoid entirely, pass data via `data-*` or JSON |
| URL | `<a href="${url}">` | `URLEncoder` for values, forbid the `javascript:` scheme |

Thymeleaf's `th:text` escapes by default, `th:utext` doesn't. User-authored HTML must go through an **allowlist-based sanitizer**. The second line is a **strict CSP** based on nonces:

```text
Content-Security-Policy: script-src 'nonce-R4nd0mPerResponse' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

Don't "filter dangerous characters on input": at input time you don't know whether the data will land in HTML, JavaScript or a URL. You often hear that the goal of XSS is stealing the session cookie; that undersells it, since the script can do anything the user can and read tokens in `localStorage`.

- `HttpOnly` hides the session cookie from `document.cookie`. Keep it on (it beats a token in `localStorage`), but the XSS defense has to be output encoding and CSP.
- React escapes everything except `dangerouslySetInnerHTML`.
- Sanitizers: OWASP Java HTML Sanitizer, jsoup `Safelist`.
- Uploads are an attack channel too: an HTML/SVG file served from your origin is XSS, and the client's filename pasted into a path is path traversal.

CSP (Content Security Policy) is a header telling the browser which scripts may run. The old style is a list of allowed URLs. With a strict CSP each response gets a fresh nonce, in the header and in the `nonce` attribute of legitimate `<script>` tags; an injected script has no nonce, so it doesn't run.

:::tradeoff[Domain allowlist CSP or nonce-based strict CSP]{level=senior}
- **Domain allowlist**: easy to write, but bypassable if an allowed domain hosts JSONP endpoints or libraries with script gadgets.
- **Nonce + `strict-dynamic`**: blocks every inline script without the nonce. The cost is a nonce per response; static pages cached on a CDN use hashes (`'sha256-...'`).
:::
::::

::::deep[CSRF: how it works, SameSite or tokens, the SPA setup]
The browser attaches cookies to every request to a domain, whichever page created it; the main defense is a CSRF token, with SameSite as an extra layer.

```mermaid
sequenceDiagram
    actor V as Victim
    participant E as Malicious page
    participant B as bank.example
    V->>B: Log in, receive session cookie
    V->>E: Open a link from an email
    E-->>V: Page with a hidden auto-submitting form
    V->>B: POST /transfer with the cookie
    B-->>V: Transfer succeeded
```

It only works when authentication rides on something the browser sends by itself (cookies, Basic auth); an `Authorization: Bearer` header attached by JavaScript can't be forged from another page.

| Defense | Effect |
| --- | --- |
| GET never changes state | If `GET /delete?id=5` deletes data, an `<img>` tag is enough |
| SameSite `Lax` / `Strict` | `Lax` doesn't send the cookie on cross-site POSTs; `Strict` blocks it even on a clicked link |
| CSRF token | The malicious page can't read it |

Spring Security turns CSRF on by default for POST, PUT, PATCH and DELETE, in both version 6 and version 7.

:::pitfall[Disabling CSRF while still logging in with a session cookie]{level=mid}
`csrf.disable()` is only correct for a **pure bearer-token** API; if the browser sends anything for authentication on its own, keep CSRF on.
:::

- The attacker can't read the response; they only need a request **with a side effect**.
- "GET never changes state" is sometimes called "stateless GET". `Lax` is Chrome's default.
- CSRF tokens are tied to the session (synchronizer token), or stored in a cookie and echoed in a header (double-submit).
- Extra layers: check the `Origin` header; re-prompt for the password/OTP on sensitive actions.
- Since version 6 the token is loaded **lazily** and masked with XOR (against BREACH), so the SPA setup differs from version 5. JavaScript only sees the raw value in the cookie, so an SPA needs its own request handler.
- In server-rendered forms Thymeleaf's `th:action` adds the hidden token for you.
- `csrf.disable()` shows up in many tutorials. With `formLogin` or a JWT kept in a cookie, the browser attaches the cookie automatically and CSRF is back.

:::tradeoff[Rely on SameSite alone or keep CSRF tokens]{level=senior}
- **SameSite=Lax only**: no extra code, stops most form-POST CSRF. But "site" means eTLD+1: `evil.example.com` and `app.example.com` are the **same site**, so a compromised subdomain still gets the cookie sent; GET with side effects stays exposed; older WebViews may not implement it correctly.
- **CSRF tokens**: stop same-site attacks too and don't depend on the browser. The cost is that the SPA has to fetch the token and attach it as a header.
- With session cookies: keep both, the token as the main defense and SameSite as an extra layer.
:::

Spring Security 7 packs the SPA setup into one line, `csrf.spa()` (as in the code above). On version 6 you wire it yourself:

```java
@Bean
SecurityFilterChain web(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf
            .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse()) // SPA reads the cookie, sends X-XSRF-TOKEN
            .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))   // no XOR masking
        .build();
}
```

With this manual setup, because the token is lazy, the SPA needs an initial request (for example `GET /api/csrf` taking a `CsrfToken` parameter) to make Spring issue the cookie. The token cookie is also cleared after a successful login and logout, so the SPA has to fetch a fresh one.
::::

::::deep[DDoS and rate limiting: network layer, application layer, the login endpoint]
You can only mitigate a DDoS; the network layer goes to a provider, the application layer is yours.

| Layer | Attack | Who handles it |
| --- | --- | --- |
| Network (L3/L4) | floods, amplification, Gbps to Tbps | scrubbing (Cloudflare, AWS Shield); blackhole routing takes the service fully offline |
| Application (L7) | legitimate-looking HTTP at expensive endpoints (search, export, login) | the backend |

L7 defenses: CDN caching for public content, rate limiting (`429` with `Retry-After`), caps on everything the client controls, timeouts and bulkheads.

:::pitfall[The login endpoint is the cheapest DoS target because password hashing is slow on purpose]{level=senior}
Each hash costs ~100 ms of CPU on purpose: rate-limit per IP **and** per username **before** hashing.
:::

A DDoS uses a botnet (hijacked PCs, phones, IoT cameras) to send traffic from thousands of IPs.

- Rate limiting in Nginx (`limit_req`) and in the app (Bucket4j, Resilience4j, Redis), token bucket or sliding window: five algorithms compared and a token bucket on Redis in [the rate limiting post](/en/posts/rate-limiting-thuat-toan-va-redis).
- Caps on input: body size, page `size`, search string length.
- Bulkheads (splitting resources into separate compartments) so a hammered endpoint can't eat every thread ([web and REST APIs](/en/posts/web-va-rest-api)).

Bcrypt or Argon2 is tuned so each hash costs around 100 ms of CPU (against offline cracking), so 100 junk logins per second eat 10 cores. Also defend with a CAPTCHA after a few failures and a separate thread pool for authentication. Still hash a dummy value when the user doesn't exist, so response time doesn't reveal which users are real.

:::tradeoff[Rate limiting per IP or per user/API key]{level=mid}
- **Per IP**: works for unauthenticated requests and can be done right in Nginx. But many people behind one NAT (offices, mobile CGNAT) get blocked unfairly, while a botnet spreads itself across tens of thousands of IPs.
- **Per user/API key**: fair, and maps to service plans. Only possible after authentication, and needs a shared counter (Redis).
- In practice use both: IP at the edge for public endpoints, user/key inside the app.
:::
::::

::::deep[The OWASP Top 10:2025 mapped to Java/Spring, compared with 2021]
The OWASP Top 10 ranks ten common web risk categories. The **2025** edition replaces 2021: Broken Access Control stays first, Security Misconfiguration rises to second, and Software Supply Chain Failures becomes its own item.

:::til[The OWASP Top 10 is an awareness document; ASVS is the verification standard]{level=mid}
"We've handled the Top 10" doesn't mean the application is secure; **ASVS** (Application Security Verification Standard) is the checkable list of requirements.
:::

| 2025 item | 2021 item | Controls in Java/Spring |
| --- | --- | --- |
| A01 Broken Access Control | A01, now absorbing A10 Server-Side Request Forgery | Deny by default, `@PreAuthorize`, **ownership** checks in the service layer ([part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2)); SSRF: allowlist target hosts, block internal IPs after DNS resolution |
| A02 Security Misconfiguration | A05 | Don't expose `/actuator`, no stack traces in responses, security headers |
| A03 Software Supply Chain Failures | extends A06 Vulnerable and Outdated Components | Dependabot/Renovate, OWASP Dependency-Check or Trivy in CI, an SBOM |
| A04 Cryptographic Failures | A02 | TLS everywhere, AES-GCM, bcrypt/Argon2 ([part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)) |
| A05 Injection | A03 | Bound parameters, identifier allowlists, output encoding |
| A06 Insecure Design | A04 | Threat modeling, business limits (transfer caps, attempt counts) |
| A07 Authentication Failures | A07 Identification and Authentication Failures | Rate limiting, MFA, new session id after login ([part 4](/en/posts/xac-thuc-session-cookie-va-jwt)) |
| A08 Software or Data Integrity Failures | A08 Software and Data Integrity Failures | No Java serialization of untrusted data, signed artifacts |
| A09 Security Logging and Alerting Failures | A09 Security Logging and Monitoring Failures | Log authentication events and access denials, alert, never log secrets |
| A10 Mishandling of Exceptional Conditions | new | Fail closed: an exception inside an access check never lets the request through; don't swallow exceptions; the global error handler leaks no details |

A memory hook for Spring with the 2025 numbers: A01 ownership checks and host allowlists, A02 don't expose actuator, A03 dependency scanning in CI, A05 bound parameters, A10 fail closed. With the old 2021 numbers: A01 ownership checks, A03 bound parameters, A05 don't expose actuator, A06 dependency scanning in CI, A10 host allowlists.

A common access-control bug is mass assignment: binding the request straight onto the entity, so a client that adds `role=ADMIN` gets it written; the fix is a form DTO.

ASVS has three levels and several hundred requirements such as "all queries are parameterized" or "session cookies are Secure and HttpOnly".

Apps that call an LLM have their own list: the OWASP Top 10 for LLM Applications 2025. It opens with LLM01 Prompt Injection, followed by items such as Sensitive Information Disclosure, Supply Chain and Excessive Agency (an agent granted too much power). Defending against prompt injection:

- Treat any outside content fed into a prompt as untrusted data.
- Give the agent's tools least privilege; actions with side effects need a human to confirm.
- Treat model output like user input: encode before printing, bind before it goes into SQL.
::::

::::deep[Spring Security 7: the defaults, what changed from 6, a full configuration]
Spring Security 7 ships with Spring Boot 4 (November 2025). `WebSecurityConfigurerAdapter` was already removed in version 6 (Spring Boot 3); you configure a `SecurityFilterChain` bean with the lambda DSL. Version 7 also removes `and()` from the `HttpSecurity` DSL, removes `authorizeRequests` (use `authorizeHttpRequests`), replaces `AntPathRequestMatcher` and `MvcRequestMatcher` with `PathPatternRequestMatcher`, and adds `csrf.spa()` and multi-factor authentication. The defaults are fairly safe, so the main job is **not turning them off**.

| On by default | You add |
| --- | --- |
| CSRF, `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store` | Deny by default (the first matching rule wins) |
| HSTS over HTTPS, a new session id after login | CSP, HSTS for subdomains |

```java
@Configuration
@EnableMethodSecurity
class SecurityConfig {
    @Bean
    SecurityFilterChain app(HttpSecurity http) throws Exception {
        return http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/login", "/css/**", "/actuator/health").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll())                                   // deny by default
            .headers(h -> h
                .contentSecurityPolicy(csp -> csp.policyDirectives(
                    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"))
                .httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31_536_000))
                .frameOptions(f -> f.deny()))
            .formLogin(Customizer.withDefaults())
            .build();
    }
}
```

:::pitfall[requestMatchers are evaluated in order and the first match wins]{level=mid}
Put `.requestMatchers("/api/**").permitAll()` before `.requestMatchers("/api/admin/**").hasRole("ADMIN")` and the admin rule is never reached: `/api/admin/users` is open to everyone. Write rules from specific to general and end with `anyRequest().denyAll()` or `.authenticated()`, so a new endpoint someone forgot to declare starts closed.
:::
::::

## 5. Working with AI

**Key idea:** AI tends to produce outdated Spring Security configs and to "fix" a 403 by switching the protection off. What you check yourself is every spot where data could become a command.

**Give to AI:** generating attack tests (`' OR 1=1 --`, `<script>`, a cross-site POST without a token, a replayed request). Summarizing dependency scan reports, drafting a CSP header, porting an old config to the lambda DSL.

**Check yourself in AI-written code:**

- [ ] No SQL or JPQL string concatenates a value with `+`; `ORDER BY` and column names go through an allowlist.
- [ ] No `th:utext`, `dangerouslySetInnerHTML` or `innerHTML` with user data.
- [ ] No `csrf.disable()` while the app still logs in with cookies.
- [ ] No disabled certificate validation, no CORS `*` with credentials.
- [ ] The config uses `SecurityFilterChain` and the lambda DSL, no `and()`, no `WebSecurityConfigurerAdapter`; the last rule is `anyRequest().denyAll()` or `.authenticated()`.
- [ ] Login and expensive endpoints are rate-limited, and inputs have length caps.
- [ ] Outside content fed into an LLM prompt is treated as untrusted; the agent's tools have least privilege.

**Sample prompt:**

```text
Here are the controller and SecurityConfig of a comments page (Spring Boot 4, Spring Security 7, login with a session cookie).
1. List every place user input reaches SQL, HTML, a URL or a header; say whether it is bound/encoded.
2. Point out every place a protection is disabled or loosened (csrf, CORS, certificates, permitAll) and whether the reason still holds.
3. Map each issue to an OWASP Top 10:2025 item.
4. Write a MockMvc test for each issue; each test must fail against the current code.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** practice judgment, not typing.

### Exercise 1: Review an AI-written controller

A comments page (`formLogin`, session cookie). AI produced the code below with the note "fixed the AJAX form's 403; the query uses `JdbcTemplate`, so it's safe". Find the vulnerabilities and say how to fix them.

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // the template prints body with th:utext to keep line breaks
}
// SecurityConfig: http.csrf(c -> c.disable()) "because the AJAX form got a 403"
```

::::deep[Solution to Exercise 1: three holes that add up to an XSS worm]
The page holds SQL injection, stored XSS and CSRF at once, and together they make a self-spreading XSS worm.

| Vulnerability | Why | Fix |
| --- | --- | --- |
| SQL injection through `sort` | pasted straight into `ORDER BY`, can extract `password_hash` character by character | allowlist (`newest`, `oldest`, anything else is a 400), `id` bound with `?` |
| Stored XSS | `th:utext`: a `<script>` runs for every viewer, admins included | `th:text` + CSS `white-space: pre-line` |
| CSRF | session cookie with CSRF off: an outside page posts comments as the victim | CSRF back on, token in an `X-CSRF-TOKEN` header |

Also add a CSP nonce and `@Size(max = 2000)`.

:::pitfall[Fixing a security symptom by switching off the protection: disabling CSRF because of a 403]{level=mid}
A 403 means CSRF protection is **working correctly**: attach the token, don't remove the protection.
:::

The root cause of all three holes: removing or bypassing a protection. The pattern repeats: disabling certificate checks because of a PKIX error, CORS `*` because of a preflight error. Any line that turns off a protection needs a concrete technical reason, and should be caught by a static analysis rule.
::::

### Exercise 2: Choose between two replay-protection designs

A partner calls `POST /partner/orders` with an HMAC signature; a captured request must not be replayable, and modified or stale requests must be rejected. AI offers two designs:

- **(A)** Each request carries a "request id"; the server records the id as soon as the request arrives, then checks the signature.
- **(B)** Sign a timestamp and a nonce too; check the timestamp, then the signature, and only then record the nonce.

Pick one, explain why, and say what changes when you run three instances.

::::deep[Solution to Exercise 2]
Pick **B**. A is wrong twice: the server would have to remember every id forever (there's no time window), and recording the id before checking the signature lets an attacker burn a real client's ids.

The solution is the `verify` method in section 4 (the MITM fold); the four cases produce exactly `ACCEPT`, `replayed nonce`, `bad signature` and `stale timestamp`. With three instances the nonce store moves to Redis: `SET nonce 1 NX EX 600`. In production, give each partner its own key with a `key_id` header so keys can be rotated without downtime.
::::

### Exercise 3: Pick one of three SQL queries AI suggested

An endpoint finds users by a substring of the username, sortable by name or creation date in either direction, using JDBC. AI offers three versions:

```text
(a) "SELECT username FROM users WHERE username LIKE '%" + term + "%' ORDER BY " + sort
(b) "SELECT username FROM users WHERE username LIKE ? ORDER BY " + sort   with "%" + term + "%"
(c) "SELECT username FROM users WHERE username LIKE ? ESCAPE '\\'" + orderBy(sort, dir)   escaping %, _
```

Which one do you pick, and why reject the other two? What does each return when the user types `%` or `_`?

::::deep[Solution to Exercise 3]
Pick **(c)**. (a) is injectable in both the filter and the sort. (b) is safe in the `LIKE` but still pastes `sort` into `ORDER BY`, and `_` matches every username.

```java
static String escapeLike(String s) {
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
}

static List<String> search(Connection c, String term, String sort, String dir) throws SQLException {
    String sql = "SELECT username FROM users WHERE username LIKE ? ESCAPE '\\'" + orderBy(sort, dir);
    List<String> out = new ArrayList<>();
    try (PreparedStatement ps = c.prepareStatement(sql)) {
        ps.setString(1, "%" + escapeLike(term) + "%");
        try (ResultSet rs = ps.executeQuery()) { while (rs.next()) out.add(rs.getString(1)); }
    }
    return out;
}
```

Run on H2: `search("an", "name", "desc")` returns `[anh, an_nguyen]`; `search("_", ...)` returns `[an_nguyen]`; `sort = "username; DROP TABLE users"` is rejected (the controller answers 400). A senior would also cap the length of `term` and add a `LIMIT`.
::::

## References

- [OWASP Top 10:2025](https://top10.owasp.org/2025)
- [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llm-top-10/)
- [Spring Security 7.0: What's New](https://docs.spring.io/spring-security/reference/7.0/whats-new.html)
- [Spring Security: CSRF](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)
- [Spring Boot 4.0.0 available now](https://spring.io/blog/2025/11/20/spring-boot-4-0-0-available-now/)

## Remember

- [ ] Replay protection: check timestamp → signature → nonce.
- [ ] Even with `PreparedStatement`, allowlist `ORDER BY` and column names.
- [ ] `HttpOnly` doesn't stop XSS; encode on output + a CSP nonce.
- [ ] Only disable CSRF for a pure bearer-token API.
- [ ] DDoS: L3/L4 goes to a provider; at L7, rate-limit before hashing passwords.
- [ ] The OWASP Top 10 (2025 edition) is for awareness; ASVS is the verification standard.
- [ ] Review AI-written security code with the checklist in section 5.
- [ ] Recognize prompt injection as a new kind of injection whenever the app feeds outside content into an LLM.

Further reading for the AI era: [Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm), when untrusted input reaches an LLM with tools.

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
