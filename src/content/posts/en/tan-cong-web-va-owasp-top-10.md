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

Most web vulnerabilities come from code that **trusts the wrong thing**: it trusts that a user-supplied string is just data (SQL injection, XSS), that a request carrying a valid cookie was sent on purpose (CSRF), that nobody sits on the wire (MITM), or that traffic will always look normal (DDoS). This post walks through those five attacks (how they work, where to defend, the usual mistakes), then the OWASP Top 10, a baseline Spring Security 6 configuration and a controller review case study.

Read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first for HMAC and TLS. The JDBC code was run on JDK 21 against H2; the Spring Security configuration follows the version 6 API but wasn't run inside a real application.

## 1. Man-in-the-middle

### 1.1. How it works and how far HTTPS gets you

An attacker sits between two parties (public Wi-Fi, poisoned DNS, a proxy) and reads or changes the traffic. TLS stops this as long as the client really validates the certificate. The slides claim that between two backends "HTTPS is not safe at all"; that's overstated. The real risks are elsewhere: code that turns off certificate validation, TLS that is **terminated in the middle** (a load balancer or gateway decrypts and forwards), and the fact that TLS only authenticates the **server**.

### 1.2. Between two backends: mTLS or signed requests

When you call a partner API, the questions become "**who** is calling me, and was the content changed while passing through proxies?". There are two mechanisms: **mTLS** (the client presents a certificate too) and **request signing** (an HMAC or digital signature over a canonical string of method, path, timestamp, nonce and body), which is what VNPay-style payment gateways do ([the VNPay integration post](/en/posts/tich-hop-cong-thanh-toan-vnpay)).

:::tradeoff[mTLS or HMAC request signing for backend-to-backend APIs]{level=senior}
- **mTLS**: no change to business code, the private key never leaves the client, revocation goes through the CA. But it only protects **each TLS hop**: behind a load balancer that terminates TLS, the app has to trust a header the proxy adds. Running a CA and rotating certificates takes effort.
- **Request signing**: the signature travels with the content end to end, survives proxies and can be stored as evidence. In exchange both sides must agree on how to canonicalize the signed string, and you build replay protection yourself.
- Financial partners often require both. Inside a cluster, a service mesh that issues mTLS automatically is the cheapest option.
:::

### 1.3. Replay protection

A signature does **not** prove this is the first time the request was sent. The slides suggest a "request id"; that's not enough, because the server would have to remember every id forever. The standard approach: put a **timestamp** inside the signed part and reject requests outside a window (5 minutes), and put a **nonce** inside the signed part and remember the nonces seen **within that window**.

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

:::pitfall[Recording the nonce before checking the signature lets an attacker burn other clients' nonces]{level=senior}
If the server writes the nonce into its "seen" store before verifying the signature, an attacker can send junk requests carrying the nonce a real client is about to use, and the real request gets rejected. The right order: check the timestamp (cheap), verify the signature with a constant-time comparison, and only then record the nonce with an atomic operation (`putIfAbsent`, `SET NX`).
:::

## 2. SQL injection

### 2.1. How it works

The slide example is a login screen that concatenates username and password straight into the SQL string. Enter the username `' OR 1=1 --`: the quote closes the string, `OR 1=1` is always true, and `--` comments out the password check. Run against H2 with 4 users, the concatenated version counts 4 rows (login succeeds) and the `PreparedStatement` version counts 0.

The essence: **data gets interpreted as code**, because the value was mixed into the string before it reached the parser. Beyond logins, attackers use `UNION SELECT` to read other tables and blind injection to extract data bit by bit through response timing.

### 2.2. The main defense: keep code and data apart

`PreparedStatement` sends the SQL with `?` placeholders and the values **separately**: the database parses the statement first, and values are only ever bound as data. In Spring: `JdbcTemplate` with `?`, `NamedParameterJdbcTemplate`, JPQL with `:param`, the Criteria API and derived queries all bind parameters. Injection still happens when you concatenate into JPQL or native queries, or build `ORDER BY` or column names from input.

:::pitfall[Column names and sort direction can't be bound as parameters]{level=mid}
A `?` placeholder only replaces a **value**, not an identifier (column or table name) or a keyword (`ASC`/`DESC`). So a `sort` parameter often gets pasted straight into `ORDER BY`, and that's where injection survives longest in code that "already uses PreparedStatement everywhere". The fix: map through an allowlist (`name` → `username`, `created` → `created_at`), answer unknown values with 400, and accept only two sort directions.
:::

```java
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");

static String orderBy(String sort, String dir) {
    String column = SORTABLE.get(sort);
    if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort);
    return " ORDER BY " + column + ("desc".equalsIgnoreCase(dir) ? " DESC" : " ASC");
}
```

:::pitfall[A bound LIKE parameter still carries the user's wildcards]{level=mid}
`WHERE username LIKE ?` with `"%" + term + "%"` isn't injectable, but `term = "_"` matches every username and `%` matches everything: wrong results plus a user-controlled full table scan. Escape `\`, `%` and `_`, then declare `ESCAPE '\'`; in the demo, searching for `_` after escaping returns only `an_nguyen`. A `%term%` pattern can't use a B-tree index, so large tables need `pg_trgm` or full-text search.
:::

Extra layers: allowlist input validation (Bean Validation) as defense in depth; a **least-privilege** database account for the app (no DDL, no superuser, migrations run under a different account); and never return raw SQL errors to the client ([error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)).

:::til[Second-order SQL injection: clean when stored, toxic when used]{level=mid}
The username `admin'--` is stored safely with a `PreparedStatement`. Months later, a reporting job reads it from the database and **concatenates** it into another query because "data from our own DB is trustworthy". The rule: every value that goes into SQL is bound, whether it came from a request, the database, a file or a queue.
:::

## 3. XSS (cross-site scripting)

### 3.1. How it works

XSS is injection into the **browser**: a trusted page returns a script written by the attacker, and the victim's browser runs it with the full privileges of that origin. Three variants: **stored** (the script is saved in the DB and shown to everyone, the most dangerous), **reflected** (a script in a URL parameter is echoed into the page), and **DOM-based** (client-side JavaScript writes data into `innerHTML`).

The slides say the goal is stealing the session cookie. That undersells it: the script **can do anything the user can do**, and it can read any token kept in `localStorage`.

:::pitfall[An HttpOnly cookie doesn't stop XSS, it only stops reading the cookie]{level=mid}
`HttpOnly` hides the session cookie from `document.cookie`, so a malicious script can't ship the cookie off. But the script can still call `fetch('/api/transfer', {method: 'POST', credentials: 'include'})` and the browser attaches the cookie for it. Keep HttpOnly on (it beats a token in `localStorage`), but the XSS defense has to be output encoding and CSP.
:::

### 3.2. The main defense: context-aware encoding on output

Data is encoded **when it's written out**, according to the **context** it lands in, rather than "filtering dangerous characters on input".

| Context | Example | Encoding |
| --- | --- | --- |
| HTML body | `<p>${comment}</p>` | `<` → `&lt;`, `&` → `&amp;`, quotes → entities |
| JavaScript | `<script>var x = '${v}'</script>` | avoid entirely, pass data via `data-*` or JSON |
| URL | `<a href="${url}">` | `URLEncoder` for values, forbid the `javascript:` scheme |

Thymeleaf's `th:text` escapes by default and `th:utext` doesn't; React escapes everything except `dangerouslySetInnerHTML`. User-authored HTML must go through an **allowlist-based sanitizer** (OWASP Java HTML Sanitizer, jsoup `Safelist`).

### 3.3. Content Security Policy

CSP is a header telling the browser which scripts may run: the second line of defense when encoding misses a spot. The slides describe CSP as a list of allowed URLs; that's the old style, and it's easy to bypass. What's recommended today is a **strict CSP** based on nonces:

```text
Content-Security-Policy: script-src 'nonce-R4nd0mPerResponse' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

Each response gets a fresh nonce, placed in the header and in the `nonce` attribute of legitimate `<script>` tags; an inline script injected by an attacker has no nonce, so it doesn't run.

:::tradeoff[Domain allowlist CSP or nonce-based strict CSP]{level=senior}
- **Domain allowlist**: easy to write, but bypassable if an allowed domain hosts JSONP endpoints or libraries with script gadgets.
- **Nonce + `strict-dynamic`**: blocks every inline script without the nonce. The cost is generating a nonce per response; for pages cached statically on a CDN, use hashes (`'sha256-...'`) instead.
:::

## 4. CSRF (cross-site request forgery)

### 4.1. How it works

CSRF exploits the fact that **the browser attaches cookies automatically** to every request to a domain, no matter which page created the request.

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

The attacker can't read the response; they only need a request **with a side effect**, and it only works when authentication rides on something the browser sends by itself (cookies, Basic auth). An API that uses an `Authorization: Bearer` header attached by JavaScript can't be forged from another page.

### 4.2. Defenses

- **GET never changes state** (the slides call this "stateless GET"): if `GET /delete?id=5` deletes data, an `<img>` tag is enough.
- **SameSite cookies**: `Lax` (Chrome's default) doesn't send the cookie on cross-site POSTs; `Strict` blocks it even when the user clicks a link.
- **CSRF tokens**: a random token tied to the session (synchronizer token) or stored in a cookie and echoed back in a header (double-submit); the malicious page can't read it.
- **Extra layers**: check the `Origin` header, and re-prompt for the password or an OTP on sensitive actions, as the slides suggest.

:::tradeoff[Rely on SameSite alone or keep CSRF tokens]{level=senior}
- **SameSite=Lax only**: no extra code, stops most form-POST CSRF. But "site" means eTLD+1: `evil.example.com` and `app.example.com` are the **same site**, so a compromised subdomain still gets the cookie sent; GET with side effects stays exposed; older WebViews may not implement it correctly.
- **CSRF tokens**: stop same-site attacks too and don't depend on the browser. The cost is that the SPA has to fetch the token and attach it as a header.
- With session cookies: keep both, the token as the main defense and SameSite as an extra layer.
:::

### 4.3. Spring Security 6 and CSRF

Spring Security enables CSRF protection by default for POST, PUT, PATCH and DELETE. Since version 6 the token is loaded **lazily** and the value sent out is masked with XOR (against BREACH), so the SPA setup differs from version 5:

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

:::pitfall[Disabling CSRF while still logging in with a session cookie]{level=mid}
The `csrf.disable()` found in many tutorials is only correct for a **pure bearer-token** API. If the application still uses `formLogin` or keeps the JWT in a cookie, the browser attaches the cookie automatically and CSRF is back. The test question: "does the browser send anything for authentication on its own?". If yes, keep CSRF on.
:::

## 5. DDoS and rate limiting

DDoS uses a **botnet** (hijacked PCs, phones, IoT cameras) to send traffic from thousands of IPs. The slides are right: you can't prevent it, only mitigate it.

- **Network layer (L3/L4)**: floods and amplification measured in Gbps to Tbps; only a large provider's scrubbing (Cloudflare, AWS Shield) can absorb that. Blackhole routing takes the attacked service offline completely.
- **Application layer (L7)**: legitimate-looking HTTP requests aimed at expensive endpoints (search, export, login). This is the part the backend owns.

L7 defenses: **CDN caching** for public content; **rate limiting** in Nginx (`limit_req`) and in the app (Bucket4j, Resilience4j, Redis) with a token bucket or sliding window, answering `429` with `Retry-After`; **caps on everything the client controls** (body size, maximum page `size`, search string length); **timeouts and bulkheads** so a hammered endpoint can't eat every thread ([web and REST APIs](/en/posts/web-va-rest-api)).

:::pitfall[The login endpoint is the cheapest DoS target because password hashing is slow on purpose]{level=senior}
Bcrypt or Argon2 is tuned so each hash costs around 100 ms of CPU, which is good against offline cracking, but 100 junk logins per second then eat 10 cores. Defend with rate limits per IP **and** per username before hashing, a CAPTCHA after a few failures, a separate thread pool for authentication, and a dummy hash when the user doesn't exist so response time doesn't reveal which users are real.
:::

:::tradeoff[Rate limiting per IP or per user/API key]{level=mid}
- **Per IP**: works for unauthenticated requests and can be done right in Nginx. But many people behind one NAT (offices, mobile CGNAT) get blocked unfairly, while a botnet spreads itself across tens of thousands of IPs.
- **Per user/API key**: fair, and maps to service plans. Only possible after authentication, and needs a shared counter (Redis).
- In practice use both: IP at the edge for public endpoints, user/key inside the app.
:::

## 6. The OWASP Top 10 mapped to Java/Spring

The slides don't name the OWASP Top 10, but interviews ask about it constantly. The 2021 edition with backend controls:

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

The 2025 edition is out: as far as I know, Broken Access Control is still first (now absorbing SSRF) and the software supply chain gets its own item; check owasp.org before quoting it.

:::til[The OWASP Top 10 is an awareness document; ASVS is the verification standard]{level=mid}
The Top 10 ranks common **risk categories** to raise awareness; "we've handled the Top 10" doesn't mean the application is secure. The checkable list of requirements is **ASVS** (Application Security Verification Standard): three levels and several hundred concrete requirements such as "all queries are parameterized" or "session cookies are Secure and HttpOnly".
:::

## 7. Spring Security 6: a baseline configuration

Spring Security 6 (Spring Boot 3) removed `WebSecurityConfigurerAdapter`; you configure a `SecurityFilterChain` bean with the lambda DSL:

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

Out of the box Spring Security already turns on CSRF, `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, HSTS over HTTPS and a new session id after login. The main job is **not turning them off**.

:::pitfall[requestMatchers are evaluated in order and the first match wins]{level=mid}
Put `.requestMatchers("/api/**").permitAll()` before `.requestMatchers("/api/admin/**").hasRole("ADMIN")` and the admin rule is never reached: `/api/admin/users` is open to everyone. Write rules from specific to general and end with `anyRequest().denyAll()` or `.authenticated()`, so a new endpoint someone forgot to declare starts closed.
:::

## 8. Case study: reviewing a controller with three vulnerabilities

A product comments page, logged in through `formLogin` (session cookie). The code submitted for review (trimmed):

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // the template prints body with th:utext to keep line breaks
}
// SecurityConfig: http.csrf(c -> c.disable()) "because the AJAX form got a 403"
```

**Findings**:

1. **SQL injection through `sort`**: an expression like `CASE WHEN (SELECT substr(password_hash,1,1) FROM users ...) = '$' THEN author ELSE body END` extracts data one character at a time through the result order.
2. **Stored XSS**: `body` is rendered with `th:utext`, so a comment containing `<script>` runs in every viewer's browser, admins included.
3. **CSRF**: session cookie with CSRF disabled, so an outside page can post comments as the victim. Combined with finding 2, that's a self-spreading XSS worm.

**Fix**: `sort` through an allowlist (`newest`, `oldest`, anything else is a 400), `id` bound with `?`; `th:text` plus CSS `white-space: pre-line`; CSRF back on, with the token sent in an `X-CSRF-TOKEN` header; a CSP nonce and `@Size(max = 2000)`.

:::pitfall[Fixing a security symptom by switching off the protection: disabling CSRF because of a 403]{level=mid}
In the case study, CSRF was disabled because an AJAX request got a 403, which means the protection was **working correctly** and the "fix" removed it instead of attaching the token. The pattern repeats: disabling certificate checks because of a PKIX error, CORS `*` because of a preflight error. In review, any line that turns off a protection needs a concrete technical reason and should be caught by a static analysis rule.
:::

## Exercises

### Exercise 1: A safe user search endpoint

Task (paraphrased): find users by a substring of the username, sortable by name or creation date in either direction, using JDBC; it must resist injection in both the filter and the sort, and handle user-typed `%` and `_` correctly.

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

### Exercise 2: Replay protection for a partner API

Task: a partner calls `POST /partner/orders` with an HMAC signature; a captured request must not be replayable, and modified or stale requests must be rejected. The solution is the `verify` method in section 1.3; the four cases produce exactly `ACCEPT`, `replayed nonce`, `bad signature` and `stale timestamp`. In production, give each partner its own key with a `key_id` header so keys can be rotated without downtime.

## Interview questions

### Junior

:::interview[What is SQL injection and what's the main defense?]{level=junior}
User input concatenated into SQL gets interpreted by the database as code, for example `' OR 1=1 --` bypassing a login. The main defense is parameterization (`PreparedStatement`, named parameters in JPA): the statement is parsed first and values are only data. Extras: an allowlist for sort columns and a least-privilege DB account.
:::

:::interview[How is XSS different from CSRF?]{level=junior}
XSS runs the attacker's script inside a trusted page, so it can read and do anything the user can. CSRF tricks the browser into sending a request with side effects using cookies it attaches automatically, and can't read the response. XSS is stopped by output encoding and CSP, CSRF by tokens and SameSite. With XSS present, CSRF tokens are useless because the script can read them.
:::

:::interview[Why shouldn't GET change data?]{level=junior}
An `<img src="/delete?id=5">` on any page is enough for CSRF, SameSite=Lax still sends cookies on top-level GET navigation, Spring Security doesn't require a CSRF token for GET, and GET parameters end up in logs.
:::

### Mid

:::interview[We use PreparedStatement everywhere. Where can SQL injection still happen?]{level=mid}
Wherever binding isn't possible: `ORDER BY`, column or table names built from input; concatenated JPQL or native queries; dynamic SQL inside stored procedures; and second-order injection, where data read from the DB is concatenated into another query. The fix: allowlist identifiers and bind every value regardless of its source.
:::

:::interview[When is it OK to disable CSRF in Spring Security?]{level=mid}
When the browser sends no credentials by itself: only an `Authorization: Bearer` header the client attaches, no session cookie, no token in a cookie. With `formLogin` or a JWT in a cookie, keep CSRF; for an SPA use `CookieCsrfTokenRepository` and send the token in a header.
:::

:::interview[What is CSP and how do you configure it effectively?]{level=mid}
A header telling the browser where scripts may come from, the second line of defense against XSS. Domain allowlists are easy to bypass, so use `script-src 'nonce-...' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'none'`, and `frame-ancestors` against clickjacking. Roll it out in Report-Only mode first.
:::

### Senior

:::interview[How do you protect a webhook or partner API against replay?]{level=senior}
A signature doesn't prevent replay. Sign a timestamp and a nonce too; reject timestamps outside the window, remember nonces for that window with an atomic operation (Redis `SET NX EX`), and verify the signature before recording the nonce. At the business level, add idempotency keyed on the transaction id.
:::

:::interview[How would you design DDoS protection for a public API?]{level=senior}
L3/L4 goes to a scrubbing provider or a large CDN. For L7: cache public content; rate-limit per IP at the edge and per user/API key in the app; cap body size and page size; make expensive endpoints asynchronous with quotas; use timeouts and bulkheads; autoscale with a ceiling; and have a 429-rate dashboard plus an emergency runbook.
:::

:::interview[You're reviewing a PR that disables CSRF, sets CORS to `*` and adds `th:utext`. What do you say?]{level=senior}
Each line removes a protection. CSRF can only be disabled for a pure bearer-token API. CORS `*` opens the API to every origin; it needs an explicit origin list. `th:utext` on user data is stored XSS. Together they make a self-spreading XSS worm. I'd also propose security tests in CI and static analysis rules that block these patterns.
:::

:::interview[What's in the OWASP Top 10 2021 and how do you apply it to a Spring project?]{level=senior}
Broken Access Control, Cryptographic Failures, Injection, Insecure Design, Security Misconfiguration, Vulnerable Components, Authentication Failures, Integrity Failures, Logging and Monitoring Failures, SSRF. Applying it: deny by default with ownership checks, bound parameters, dependency scanning in CI, no exposed actuator, security event logging, and host allowlists for user-supplied URLs. For checkable requirements, use ASVS.
:::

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

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
