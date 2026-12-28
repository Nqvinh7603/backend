---
title: "Web attacks and the OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "An afternoon of breaking our own app: getting in without a password, planting a script in a comment, borrowing a logged-in user, sending an old request again. How each one works, where to fix it in Spring Security 7, and what the OWASP Top 10 is for."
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
Bind every value in your SQL, and for column names and `ORDER BY`, which can't be bound, accept only names from your own list. Encode user data when you print it on a page, and keep CSRF tokens for as long as people log in with a cookie. Requests between two backends need a signed timestamp and a one-time code, because a valid signature is still valid the second time.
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

In the username box, type `' OR 1=1 --`. Type anything in the password box. Click, and you're in. The SQL behind it matches all 4 users in the table, and the app takes that as a correct login. On the product page of the same app, a comment containing `<script>` runs on the machine of everyone who opens the page, admins included.

The tests are still green, because tests only type what decent people type. Let's walk around the app like someone who wants to break it, and fix things as we go.

## The login box accepts commands

The code glues the username into an SQL string. The quote in the input closes the string early and the rest becomes a command. Everyone knows the fix: put a `?` there and pass the value separately, so the database never reads it as a command.

What gets missed comes after that. Column names and `ORDER BY` can't be bound with `?`, so a screen with a sort button often still glues strings together:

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

The user sends `created` and the code looks up `created_at` itself. Anything outside the list gets a 400. The lower half of this block is the Spring Security part, which we need in a moment.

## A comment that runs

When data printed on a page is understood by the browser as code, that is XSS. Fix it at the moment of printing: Thymeleaf's `th:text` turns `<` into `&lt;` for you, while `th:utext` leaves it alone. Filtering odd characters on input can't replace this, because a string that is harmless in HTML can become code inside a piece of JavaScript. If users may write HTML, run it through a sanitizer that keeps only the tags you allow.

The second layer is a CSP header with a nonce: a script that doesn't carry the code the server just issued won't run. The `HttpOnly` flag only hides the cookie. A foreign script can still call your API with the victim's session, without ever reading it.

## Another site clicks for the user

The victim is logged in to your app and opens a different site in the next tab. That site has a form that sends a `POST` to your app by itself. The browser attaches the cookie, and the server sees a perfectly valid request. This is CSRF.

Spring Security has CSRF tokens on by default to stop it: the form must include a code that a foreign site can't read. The trouble starts when an AJAX form gets a 403 and the first advice online is `csrf.disable()`. That 403 means it is doing its job. Send the token in a header instead. Turn it off only when the API is purely bearer tokens with no cookies. `SameSite=Lax` helps a bit more.

While we're here, look at the configuration above again: rules are checked from top to bottom. If `/api/**` with permit all comes before `/api/admin/**`, the admin line is never reached.

## Sending the same old request again

A partner calls `POST /partner/orders` over HTTPS. TLS stops someone in the middle, provided the caller checks the certificate. If you hit a PKIX error, add the CA to the truststore and leave the check on. To be sure who is calling, use mTLS or make them sign requests with an HMAC.

Even signed, there is one hole left. Anyone who gets hold of a signed request, from a log for example, can send it again unchanged and the signature is still right. So the timestamp and a one-time code (a nonce) have to be signed too. The receiver rejects requests more than 5 minutes off and only has to remember the nonces from that window. The order of the checks matters as well, and exercise 2 asks about exactly that.

## Choking the login page

Your app can't absorb a flood of packets at the network level, so leave that to Cloudflare or AWS Shield. Your part is the expensive endpoints. Hashing a password takes about 100 ms of CPU, so ten logins a second already use up a whole core. The limit on attempts has to come before the hashing, with a 429 beyond it.

## What the OWASP Top 10 is for

It is a list of ten common groups of bugs, and the current edition is from 2025. At the top is Broken Access Control: you are logged in, but you can read someone else's order. No library fixes that group for you, see [the authorization post](https://steelreed.com/en/posts/phan-quyen-rbac-sso-va-oauth2/).

I use the list to decide what to worry about first. When you need something to check item by item, use ASVS, also from OWASP. If your app calls an LLM, there is one more kind of attack, covered in [the prompt injection post](https://steelreed.com/en/posts/prompt-injection-va-bao-mat-ung-dung-llm/).

## Exercises

### Exercise 1: A comment controller written by AI

The app uses `formLogin` with a session cookie. The AI notes "fixed the 403 on the AJAX form; the query uses `JdbcTemplate`, so it's safe":

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // the template prints body with th:utext to keep line breaks
}
// SecurityConfig: http.csrf(c -> c.disable())
```

How many holes are there, and what can an attacker do by combining them?

::::deep[Solution to Exercise 1]
The `sort` parameter is glued straight into `ORDER BY`. `JdbcTemplate` doesn't help once the string has been glued, and from there someone can work out even `password_hash` character by character. Use a list of allowed names, return 400 for anything else, and bind `id` with `?`.

`th:utext` makes a `<script>` in a comment run on the reader's machine. Change it to `th:text`, and add the CSS `white-space: pre-line` to keep line breaks.

CSRF is off while the app uses cookies, so an outside site can post comments as the victim. Turn it back on and send the token in an `X-CSRF-TOKEN` header. The original 403 was CSRF working correctly.

Combined: an outside page posts a comment with a script from the victim's account, and everyone who views that comment posts another one. It spreads by itself.
::::

### Exercise 2: Two designs against replays

A partner calls `POST /partner/orders` with an HMAC signature. The AI offers two designs. (A) Each request carries a "request id"; the server records the id on arrival and then checks the signature. (B) The timestamp and nonce are signed too; the server checks the timestamp, then the signature, and only then records the nonce. Which do you choose, and what changes with three instances?

::::deep[Solution to Exercise 2]
Choose B. With A, the server has to remember every id forever, because there is no window after which it may forget. Worse, it records the id before checking the signature, so an outsider can send a random id and the real request with that id is rejected.

In B, the timestamp comes first because it is the cheapest, the signature follows with `MessageDigest.isEqual`, and only genuine requests get their nonce recorded.

With three instances the nonces need a shared place, for example Redis with `SET nonce 1 NX EX 600`, so that writing and checking happen in one step. Add a `key_id` header so you can change keys later without stopping.
::::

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
