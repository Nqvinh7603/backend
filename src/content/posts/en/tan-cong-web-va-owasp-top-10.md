---
title: "Web attacks and the OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "Five classic attacks seen from a Java backend: how they work and where the defenses belong (mTLS and replay protection, PreparedStatement and an ORDER BY allowlist, output encoding and nonce-based CSP, SameSite and CSRF tokens, rate limiting), the OWASP Top 10 mapped to Spring Security 6, and a controller review case study."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [owasp-top-10, sql-injection, xss, csrf, ddos, spring-security]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · **3. Web attacks and the OWASP Top 10** · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

Most web vulnerabilities come from code that **trusts the wrong thing**: that input is just data (SQL injection, XSS), that a cookie means the user sent the request on purpose (CSRF), that nobody sits on the wire (MITM), that traffic always looks normal (DDoS). After this post you can explain how these five attacks work and how to stop them, map the OWASP Top 10 to Spring Security 6, and review a vulnerable controller. Read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first for HMAC and TLS (the JDBC code ran on JDK 21 against H2; the Spring Security 6 configuration wasn't run inside a real application).

:::summary
- A signature doesn't stop replay: sign a timestamp + nonce too.
- SQL injection: bind every value; column names and `ORDER BY` can't be bound, so they go through an allowlist.
- XSS: encode **on output, by context**, plus a nonce-based CSP. `HttpOnly` doesn't stop XSS.
- CSRF only happens when the browser **sends credentials by itself** (cookies). Defense: CSRF token + SameSite.
- DDoS can only be mitigated: L3/L4 goes to a provider, L7 is yours (caching, rate limits, input caps).
- The OWASP Top 10 is an awareness document; the verifiable standard is ASVS.
- Trap #1: switching a protection off because it threw an error (`csrf.disable()` after a 403), when the error means it's working.

**Picture it:** the backend is a doorman; each attack is a spot where the doorman trusts the wrong thing, like a note saying "let me in" that claims to come from the boss.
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
- Spring Security 6 defaults are fairly safe: don't turn them off.
### Interview points
- XSS vs CSRF? → XSS runs script in the page; CSRF abuses auto-sent cookies.
- When may you disable CSRF? → Only for pure bearer-token APIs, no cookies.
- Injection despite PreparedStatement? → `ORDER BY`, column names, concatenated queries, second-order.
### Common mistakes
- `csrf.disable()` because AJAX got a 403, which means CSRF works.
- Storing the nonce before checking the signature: attackers burn others' nonces.
- Filtering "dangerous characters" on input instead of encoding on output.
::::

## 1. Man-in-the-middle

**Key idea:** TLS stops a man-in-the-middle as long as the client validates the certificate. Between two backends the real question is "who is calling me, and was the content changed by a proxy?": use mTLS or signed requests, plus replay protection.

### 1.1. How it works and how far HTTPS gets you

An attacker sits in the middle (public Wi-Fi, poisoned DNS, a proxy) and reads or changes traffic. You often hear that between two backends "HTTPS is not safe at all"; that's overstated. The real risks:

- Code that **turns off certificate validation**.
- TLS **terminated in the middle**: a load balancer or gateway decrypts and forwards.
- TLS only authenticates the **server**; it doesn't know who the client is.

### 1.2. Between two backends: mTLS or signed requests

- **mTLS** (mutual TLS — the client presents a certificate too).
- **Request signing**: an HMAC or digital signature over a canonical string (method, path, timestamp, nonce, body), as VNPay-style payment gateways do ([the VNPay integration post](/en/posts/tich-hop-cong-thanh-toan-vnpay)).

### 1.3. Replay protection

A replay is capturing a valid request and sending it again unchanged; a signature **doesn't** stop it. A common suggestion is a "request id"; that's not enough, because the server would have to remember every id forever.

The standard approach, signing both:

- **Timestamp**: reject requests outside a window (5 minutes).
- **Nonce** (a number used once): you only remember nonces seen **within that window**.

::::deep[mTLS vs request signing, the verify method and its four test cases]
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

:::pitfall[Recording the nonce before checking the signature lets an attacker burn other clients' nonces]{level=senior}
Record the nonce before verifying the signature, and an attacker can send junk requests carrying the nonce a real client is about to use, so the real request gets rejected. The right order: check the timestamp (cheap), verify the signature with a constant-time comparison, and only then record the nonce atomically (`putIfAbsent`, `SET NX`).
:::

## 2. SQL injection

**Key idea:** data mixed into the SQL string gets read by the parser as code. The main defense is bound parameters; where binding isn't possible (column names, `ORDER BY`), use an allowlist.

### 2.1. How it works

The classic example is a login screen that concatenates username and password into the SQL. Enter the username `' OR 1=1 --`:

- the quote closes the string;
- `OR 1=1` is always true;
- `--` comments out the password check.

On H2 with 4 users: concatenation counts 4 rows (login succeeds), `PreparedStatement` counts 0. Attackers also use `UNION SELECT` to read other tables, and blind injection to extract data bit by bit through response timing.

### 2.2. The main defense: keep code and data apart

`PreparedStatement` sends the SQL with `?` placeholders and the values **separately**: the database parses the statement first, and values are only data. Like a printed form: whatever you write in the blanks can't change the form itself.

- **Already bound**: `JdbcTemplate` with `?`, `NamedParameterJdbcTemplate`, JPQL `:param`, the Criteria API, derived queries.
- **Still injectable** when you concatenate into JPQL, native queries, `ORDER BY` or column names, including values read back from the DB. Stored procedures are no exception when they build dynamic SQL by concatenation inside.
- Extra layers: a least-privilege DB account, no raw SQL errors in responses.

:::pitfall[Column names and sort direction can't be bound as parameters]{level=mid}
`?` only replaces a **value**, not an identifier (column, table) or a keyword (`ASC`/`DESC`). So `sort` often gets pasted straight into `ORDER BY`: where injection survives longest in code that "already uses PreparedStatement everywhere". The fix: an allowlist (`name` → `username`, `created` → `created_at`), unknown values get a 400, and only two sort directions are accepted.
:::

```java
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");

static String orderBy(String sort, String dir) {
    String column = SORTABLE.get(sort);
    if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort);
    return " ORDER BY " + column + ("desc".equalsIgnoreCase(dir) ? " DESC" : " ASC");
}
```

::::deep[Extra layers and hard-to-spot injection: second-order, LIKE, ORDER BY]
Extra layers:

- Allowlist input validation (Bean Validation), only as defense in depth.
- A **least-privilege** DB account: no DDL, no superuser, migrations under a different account.
- Never return raw SQL errors to the client ([error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)).
- Bind values read from the DB too (second-order, just below).

**Probing through `ORDER BY`** (the hole in the section 8 case study): put `CASE WHEN (SELECT substr(password_hash,1,1) FROM users ...) = '$' THEN author ELSE body END` into `sort` and you can extract data one character at a time through the result order.

:::til[Second-order SQL injection: clean when stored, toxic when used]{level=mid}
The username `admin'--` is stored safely with a `PreparedStatement`. Months later, a reporting job reads it from the database and **concatenates** it into another query because "data from our own DB is trustworthy". The rule: every value that goes into SQL is bound, whether it came from a request, the database, a file or a queue.
:::

:::pitfall[A bound LIKE parameter still carries the user's wildcards]{level=mid}
`WHERE username LIKE ?` with `"%" + term + "%"` isn't injectable, but `term = "_"` matches every username and `%` matches everything: wrong results plus a user-controlled full table scan. Escape `\`, `%` and `_`, then declare `ESCAPE '\'`; in the demo, searching for `_` after escaping returns only `an_nguyen`. A `%term%` pattern can't use a B-tree index, so large tables need `pg_trgm` or full-text search.
:::
::::

## 3. XSS (cross-site scripting)

**Key idea:** XSS is injection into the browser: a trusted page returns the attacker's script. The main defense is context-aware encoding on output; CSP is the second line.

### 3.1. How it works

Three variants:

- **Stored**: saved in the DB and shown to everyone. The most dangerous.
- **Reflected**: sits in a URL parameter and is echoed into the page.
- **DOM-based**: client-side JavaScript writes data into `innerHTML`.

You often hear that the goal is stealing the session cookie. That undersells it: the script runs with the origin's privileges, **can do anything the user can do**, and can read tokens in `localStorage`.

:::pitfall[An HttpOnly cookie doesn't stop XSS, it only stops reading the cookie]{level=mid}
`HttpOnly` hides the session cookie from `document.cookie`. But the script can still call `fetch('/api/transfer', {method: 'POST', credentials: 'include'})` and the browser attaches the cookie for it. Keep it on (it beats a token in `localStorage`), but the XSS defense has to be output encoding and CSP.
:::

### 3.2. The main defense: context-aware encoding on output

Don't "filter dangerous characters on input": at input time you don't know whether the data will land in HTML, JavaScript or a URL.

| Context | Example | Encoding |
| --- | --- | --- |
| HTML body | `<p>${comment}</p>` | `<` → `&lt;`, `&` → `&amp;`, quotes → entities |
| JavaScript | `<script>var x = '${v}'</script>` | avoid entirely, pass data via `data-*` or JSON |
| URL | `<a href="${url}">` | `URLEncoder` for values, forbid the `javascript:` scheme |

- Thymeleaf's `th:text` escapes by default, `th:utext` doesn't. React escapes everything except `dangerouslySetInnerHTML`.
- User-authored HTML must go through an **allowlist-based sanitizer** (OWASP Java HTML Sanitizer, jsoup `Safelist`).
- Uploads are an attack channel too: an HTML/SVG file served from your origin is XSS, and the client's filename pasted into a path is path traversal.

### 3.3. Content Security Policy

CSP (Content Security Policy) is a header telling the browser which scripts may run. It's often described as a list of allowed URLs: the old style. Use a **strict CSP** based on nonces:

```text
Content-Security-Policy: script-src 'nonce-R4nd0mPerResponse' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

Each response gets a fresh nonce, in the header and in the `nonce` attribute of legitimate `<script>` tags; an injected script has no nonce, so it doesn't run.

:::tradeoff[Domain allowlist CSP or nonce-based strict CSP]{level=senior}
- **Domain allowlist**: easy to write, but bypassable if an allowed domain hosts JSONP endpoints or libraries with script gadgets.
- **Nonce + `strict-dynamic`**: blocks every inline script without the nonce. The cost is a nonce per response; static pages cached on a CDN use hashes (`'sha256-...'`).
:::

## 4. CSRF (cross-site request forgery)

**Key idea:** the browser attaches cookies to every request to a domain, whichever page created the request; CSRF exploits that. The main defense is a CSRF token, with SameSite as an extra layer.

### 4.1. How it works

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

- The attacker can't read the response; they only need a request **with a side effect**.
- It only works when authentication rides on something the browser sends by itself (cookies, Basic auth); an `Authorization: Bearer` header attached by JavaScript can't be forged from another page.

### 4.2. Defenses

- **GET never changes state** (sometimes called "stateless GET"): if `GET /delete?id=5` deletes data, an `<img>` tag is enough.
- **SameSite cookies**: `Lax` (Chrome's default) doesn't send the cookie on cross-site POSTs; `Strict` blocks it even on a clicked link.
- **CSRF tokens**: tied to the session (synchronizer token), or stored in a cookie and echoed in a header (double-submit). The malicious page can't read it.
- **Extra layers**: check the `Origin` header; re-prompt for the password/OTP on sensitive actions.

### 4.3. Spring Security 6 and CSRF

CSRF is on by default for POST, PUT, PATCH and DELETE. Since version 6 the token is loaded **lazily** and masked with XOR (against BREACH), so the SPA setup differs from version 5. In server-rendered forms Thymeleaf's `th:action` adds the hidden token for you.

::::deep[SameSite vs CSRF tokens, and the CSRF setup for an SPA]
:::tradeoff[Rely on SameSite alone or keep CSRF tokens]{level=senior}
- **SameSite=Lax only**: no extra code, stops most form-POST CSRF. But "site" means eTLD+1: `evil.example.com` and `app.example.com` are the **same site**, so a compromised subdomain still gets the cookie sent; GET with side effects stays exposed; older WebViews may not implement it correctly.
- **CSRF tokens**: stop same-site attacks too and don't depend on the browser. The cost is that the SPA has to fetch the token and attach it as a header.
- With session cookies: keep both, the token as the main defense and SameSite as an extra layer.
:::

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

Because the token is lazy, the SPA needs an initial request (for example `GET /api/csrf` taking a `CsrfToken` parameter) to make Spring issue the cookie.
::::

:::pitfall[Disabling CSRF while still logging in with a session cookie]{level=mid}
The `csrf.disable()` in many tutorials is only correct for a **pure bearer-token** API. With `formLogin` or a JWT kept in a cookie, the browser attaches the cookie automatically and CSRF is back. The test question: "does the browser send anything for authentication on its own?". If yes, keep CSRF on.
:::

## 5. DDoS and rate limiting

**Key idea:** DDoS uses a botnet (hijacked PCs, phones, IoT cameras) to send traffic from thousands of IPs. You can only mitigate it; the network layer goes to a provider, the application layer is yours.

| Layer | Attack | Who handles it |
| --- | --- | --- |
| Network (L3/L4) | floods, amplification, Gbps to Tbps | scrubbing (Cloudflare, AWS Shield); blackhole routing takes the service fully offline |
| Application (L7) | legitimate-looking HTTP at expensive endpoints (search, export, login) | the backend |

L7 defenses:

- **CDN caching** for public content.
- **Rate limiting** in Nginx (`limit_req`) and in the app (Bucket4j, Resilience4j, Redis), token bucket or sliding window, answering `429` with `Retry-After` (five algorithms compared and a token bucket on Redis in [the rate limiting post](/en/posts/rate-limiting-thuat-toan-va-redis)).
- **Caps on everything the client controls**: body size, page `size`, search string length.
- **Login endpoint**: rate-limit before hashing the password, since each hash costs ~100 ms of CPU on purpose.
- **Timeouts and bulkheads** (splitting resources into separate compartments) so a hammered endpoint can't eat every thread ([web and REST APIs](/en/posts/web-va-rest-api)).

::::deep[The login endpoint as a cheap DoS target; rate limiting per IP or per user]
:::pitfall[The login endpoint is the cheapest DoS target because password hashing is slow on purpose]{level=senior}
Bcrypt or Argon2 is tuned so each hash costs around 100 ms of CPU (against offline cracking), so 100 junk logins per second eat 10 cores. Defend with rate limits per IP **and** per username before hashing, a CAPTCHA after a few failures, a separate thread pool for authentication. Still hash a dummy value when the user doesn't exist, so response time doesn't reveal which users are real.
:::

:::tradeoff[Rate limiting per IP or per user/API key]{level=mid}
- **Per IP**: works for unauthenticated requests and can be done right in Nginx. But many people behind one NAT (offices, mobile CGNAT) get blocked unfairly, while a botnet spreads itself across tens of thousands of IPs.
- **Per user/API key**: fair, and maps to service plans. Only possible after authentication, and needs a shared counter (Redis).
- In practice use both: IP at the edge for public endpoints, user/key inside the app.
:::
::::

## 6. The OWASP Top 10 mapped to Java/Spring

**Key idea:** the OWASP Top 10 ranks ten common web risk categories; interviews ask about it constantly. The 2021 edition opens with Broken Access Control, Cryptographic Failures, Injection.

A memory hook for Spring: A01 ownership checks, A03 bound parameters, A05 don't expose actuator, A06 dependency scanning in CI, A10 host allowlists. A common access-control bug is mass assignment: binding the request straight onto the entity, so a client that adds `role=ADMIN` gets it written; the fix is a form DTO.

::::deep[The full OWASP Top 10 (2021) with Java/Spring controls]
| Item (2021) | Controls in Java/Spring |
| --- | --- |
| A01 Broken Access Control | Deny by default, `@PreAuthorize`, **ownership** checks in the service layer ([part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2)) |
| A02 Cryptographic Failures | TLS everywhere, AES-GCM, bcrypt/Argon2 ([part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)) |
| A03 Injection | Bound parameters, identifier allowlists, output encoding |
| A04 Insecure Design | Threat modeling, business limits (transfer caps, attempt counts) |
| A05 Security Misconfiguration | Don't expose `/actuator`, no stack traces in responses, security headers |
| A06 Vulnerable and Outdated Components | Dependabot/Renovate, OWASP Dependency-Check or Trivy in CI |
| A07 Identification and Authentication Failures | Rate limiting, MFA, new session id after login ([part 4](/en/posts/xac-thuc-session-cookie-va-jwt)) |
| A08 Software and Data Integrity Failures | No Java serialization of untrusted data, signed artifacts |
| A09 Security Logging and Monitoring Failures | Log authentication events and access denials, alert, never log secrets |
| A10 Server-Side Request Forgery | Allowlist target hosts, block internal IPs after DNS resolution |
::::

The 2025 edition is out: as far as I know, Broken Access Control is still first (now absorbing SSRF) and the software supply chain gets its own item; check owasp.org before quoting it.

:::til[The OWASP Top 10 is an awareness document; ASVS is the verification standard]{level=mid}
"We've handled the Top 10" doesn't mean the application is secure. The checkable list of requirements is **ASVS** (Application Security Verification Standard): three levels and several hundred requirements such as "all queries are parameterized" or "session cookies are Secure and HttpOnly".
:::

## 7. Spring Security 6: a baseline configuration

**Key idea:** Spring Security 6 (Spring Boot 3) removed `WebSecurityConfigurerAdapter`; you configure a `SecurityFilterChain` bean with the lambda DSL. The defaults are already fairly safe, so the main job is **not turning them off**.

On by default: CSRF, `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, HSTS over HTTPS, a new session id after login. You add: deny by default (the first matching rule wins), CSP, HSTS for subdomains.

::::deep[The full SecurityFilterChain configuration]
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

## 8. Case study: reviewing a controller with three vulnerabilities

**Key idea:** one small controller holds SQL injection, stored XSS and CSRF at once, and together they make a self-spreading XSS worm. The root cause: removing or bypassing a protection.

A comments page, logged in through `formLogin` (session cookie):

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // the template prints body with th:utext to keep line breaks
}
// SecurityConfig: http.csrf(c -> c.disable()) "because the AJAX form got a 403"
```

| Vulnerability | Why | Fix |
| --- | --- | --- |
| SQL injection through `sort` | pasted straight into `ORDER BY`, can extract `password_hash` character by character | allowlist (`newest`, `oldest`, anything else is a 400), `id` bound with `?` |
| Stored XSS | `th:utext`: a `<script>` runs for every viewer, admins included | `th:text` + CSS `white-space: pre-line` |
| CSRF | session cookie with CSRF off: an outside page posts comments as the victim | CSRF back on, token in an `X-CSRF-TOKEN` header |

Also add a CSP nonce and `@Size(max = 2000)`.

:::pitfall[Fixing a security symptom by switching off the protection: disabling CSRF because of a 403]{level=mid}
An AJAX request getting a 403 means CSRF protection is **working correctly**; the "fix" removed it instead of attaching the token. The pattern repeats: disabling certificate checks because of a PKIX error, CORS `*` because of a preflight error. Any line that turns off a protection needs a concrete technical reason, and should be caught by a static analysis rule.
:::

## Exercises

### Exercise 1: A safe user search endpoint

Task: find users by a substring of the username, sortable by name or creation date in either direction, using JDBC; it must resist injection in both the filter and the sort, and handle user-typed `%` and `_` correctly.

::::deep[Solution to exercise 1]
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

### Exercise 2: Replay protection for a partner API

Task: a partner calls `POST /partner/orders` with an HMAC signature; a captured request must not be replayable, and modified or stale requests must be rejected.

::::deep[Solution to exercise 2]
The solution is the `verify` method in section 1.3; the four cases produce exactly `ACCEPT`, `replayed nonce`, `bad signature` and `stale timestamp`. In production, give each partner its own key with a `key_id` header so keys can be rotated without downtime.
::::

## Remember

- Explain why a signature doesn't stop replay, and the check order timestamp → signature → nonce.
- Point out where SQL injection survives even with `PreparedStatement` everywhere.
- Tell XSS from CSRF, and explain why `HttpOnly` doesn't stop XSS.
- Know when it's OK to disable CSRF.
- List the DDoS defense layers at L3/L4 and L7, and why the login endpoint is a cheap target.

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
