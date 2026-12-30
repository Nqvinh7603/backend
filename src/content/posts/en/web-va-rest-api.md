---
title: "Where one HTTP request travels: DNS, TLS, methods, status codes, HTTP/2, HTTP/3 and CORS"
description: "A customer taps the order button once and ends up with two orders. We follow the request from the phone to the server to see what happens when the network drops, which requests can be sent again, why you need timeouts, and why Postman works while the browser reports a CORS error."
date: 2026-11-17
area: api-web
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, tls, http2, cors]
---

> **Web and REST APIs** series: **1. The web and HTTP** · [2. REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot)

:::summary
When no answer comes back, the client can't tell whether the server did the work. GET, PUT and DELETE can be sent again, while POST needs a code that prevents duplicates (an Idempotency-Key). Every outgoing call needs a timeout, and the status code tells you whether to fix the request or wait and try again.
:::

::::sheet
### An HTTP request goes through DNS, TCP and TLS
The browser asks DNS for the IP, opens a TCP connection, does a TLS handshake and then sends the HTTP request.

```mermaid
flowchart TD
  A["Type a URL"] --> B["DNS: domain to IP"]
  B --> C["TCP handshake, port 443"]
  C --> D["TLS handshake, check certificate"]
  D --> E["HTTP request: GET /courses"]
  E --> F["200 OK + JSON"]
```

### HTTPS and Web APIs that return JSON
HTTPS is HTTP over TLS, so data is encrypted and a certificate proves who the server is. A Web API returns JSON, and the client draws the UI.

- Enable only TLS 1.2 and 1.3, because SSL is insecure
- TLS is usually decrypted at the load balancer or ingress
- `X-Forwarded-Proto` tells the app the original scheme
- One backend can serve web apps, mobile apps and partners

### Safe and idempotent HTTP methods
A **safe** method doesn't change data on the server. An **idempotent** method leaves the same final state after one call or many, so you can retry it.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD, OPTIONS | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST | No | No |
| PATCH | No | Not guaranteed |

### 4xx and 5xx status codes and when to retry
2xx means success, 3xx a redirect, 4xx a request error and 5xx a server error. Monitoring, retries and caches rely on these codes.

| Code | Meaning | Retry? |
| --- | --- | --- |
| 401 / 403 | Not authenticated / not allowed | No |
| 409, 422 | Data conflict, business rule broken | No |
| 429 | Too many calls (rate limit) | Yes, per `Retry-After` |
| 502, 503, 504 | Temporary server failure | Yes, with backoff |

### HTTP/2, HTTP/3 and HTTP client timeouts
HTTP/2 sends many requests over one TCP connection, so one lost packet makes them all wait. HTTP/3 uses QUIC, so only the affected request waits.

```java
// Build once, share it: the client keeps a pool
HttpClient client = HttpClient.newBuilder()
    .version(HttpClient.Version.HTTP_2)
    .connectTimeout(Duration.ofSeconds(2))
    .build();
// per request: .timeout(Duration.ofSeconds(5))
```

### CORS and the browser's same-origin policy
Under the **same-origin policy**, the browser stops JavaScript from reading responses from another origin. **CORS** is how a server allows an origin to read them.

- An origin is the scheme, host and port
- Requests with JSON, `Authorization` or PUT/PATCH/DELETE need a preflight `OPTIONS`
- With Spring Security, enable `http.cors(...)` so preflights aren't blocked
- CORS doesn't replace authentication

### Remember
- A GET API must not change or delete data.
- Retrying POST is safe with an Idempotency-Key and a UNIQUE constraint.
- A second DELETE returning 404 is still idempotent.
- `HttpURLConnection` defaults to timeout 0, meaning wait forever.
### Interview points
- PUT vs PATCH? → PUT replaces the record and is idempotent, PATCH changes part of it.
- 401 vs 403? → 401 means not authenticated, 403 means not allowed.
- Postman works, browser shows a CORS error? → Only browsers enforce CORS.
### Common mistakes
- Returning 200 with `{"success": false}` for every error.
- Creating a new HTTP client per request, so connections are never reused.
- Allowing any incoming `Origin` to make a CORS error go away.
::::

A customer taps "Place order" on their phone. The server saves the order, then the 4G signal drops and the answer never reaches the phone. The app sends it again by itself, and the next morning the shop has two orders of 1,250,000 VND.

## An HTTP request goes through DNS, TCP and TLS

**From the app, "the server never got it" and "the server did it but the answer was lost" look exactly the same.**

```mermaid
flowchart LR
  U["Client"] --> D["DNS"] --> T["TCP / QUIC"] --> S["TLS"] --> H["HTTP request"]
  H --> R{"Response?"}
  R -->|"Yes"| C["Read the status code"]
  R -->|"Timeout"| Q["Did the server<br/>do it or not?"]
```

| Step | What it does |
| --- | --- |
| DNS | Turns `api.example.com` into an IP address |
| TCP | Opens the connection and resends any lost packet |
| TLS | The server shows a certificate, and data is encrypted from here on |
| HTTP | Sends the method, path, headers and body. Receives a status code and JSON |

## Retrying requests safely with an Idempotency-Key

**Only send again when sending twice gives the same result as sending once. This property is called idempotent.**

| Method | Safe to send again? | Why |
| --- | --- | --- |
| `GET` | Yes | It only reads |
| `PUT` | Yes | It overwrites the whole record |
| `DELETE` | Yes | The second one returns 404, the data is still deleted |
| `PATCH` | Depends | Setting a new name is fine, "add 1" is not |
| `POST` | No | Two calls are two orders |

To make `POST` safe to send again:

1. The app generates a code for each tap of the button and sends it in the `Idempotency-Key` header. A resend uses the same code.
2. The server stores the code in a column with a `UNIQUE` constraint, so the database refuses duplicates.
3. When it sees an old code, it returns the earlier result.

## 4xx and 5xx status codes and when to retry

**4xx means the request is wrong and will fail again unchanged, except 429. 5xx is a server-side error, so you can try again.**

| Code | Meaning | What to do |
| --- | --- | --- |
| 401 | Not logged in | Log in again |
| 403 | Not allowed | Stop |
| 409 | Clashes with existing data | Read the data again, then fix the request |
| 429 | Calling too often | Wait as long as `Retry-After` says |
| 502, 503, 504 | Temporary server error | Try again, waiting longer each time (backoff) |

When you write an API yourself, don't return 200 with `{"success": false}`. Monitoring tools only look at the status code, and on 200 they report that all is well.

## Setting connect and read timeouts on an HTTP client

**Without a timeout, one service that hangs can hang your whole site.**

The payment service hangs for 40 seconds on every call. The server has 200 threads, and one by one all 200 end up waiting. Even the product pages, which have nothing to do with payments, stop responding.

```java
// Build once (a bean) and share it: the client keeps a connection pool
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)      // falls back to HTTP/1.1 if the server can't do it
        .connectTimeout(Duration.ofSeconds(2))   // max time to open a connection
        .build();

HttpRequest request = HttpRequest.newBuilder(URI.create("https://example.com/"))
        .timeout(Duration.ofSeconds(5))          // max time to wait for a response; unset means forever
        .GET()
        .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.version() + " " + response.statusCode());   // HTTP_2 200
```

- `connectTimeout`: the longest to wait for the connection to open.
- `timeout`: the longest to wait for the answer.
- Create the client once and share it, because it keeps open connections ready for reuse.

::::deep[Timeouts for Spring's RestClient]
In Spring, use `RestClient`. `RestTemplate` has been deprecated since Spring Framework 7.1. If you choose `SimpleClientHttpRequestFactory`, set both timeouts, because its default is 0, which means wait forever.

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(2));
    factory.setReadTimeout(Duration.ofSeconds(5));
    return builder.baseUrl("https://payments.internal").requestFactory(factory).build();
}
```
::::

## CORS errors when the browser calls an API on another origin

**The browser stops JavaScript from reading an answer from another origin unless the server allows it. CORS is how the server allows it.**

| Called from `https://app.example.com` | CORS error? |
| --- | --- |
| The browser calls `https://api.example.com` | Yes, if the server hasn't allowed it |
| Postman or curl calls it | No, because they don't check |

List each allowed origin explicitly. The API still has to verify logins itself, because CORS doesn't do that.

::::deep[Configuring CORS in Spring]
For a request with JSON, with an `Authorization` header, or using `PUT`, `PATCH` or `DELETE`, the browser first sends an `OPTIONS` request to ask for permission, called a preflight. Only if it is allowed does the real request go out.

```java
registry.addMapping("/api/**")
        .allowedOrigins("https://app.example.com")
        .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
        .allowedHeaders("Authorization", "Content-Type", "Idempotency-Key")
        .allowCredentials(true)
        .maxAge(3600);   // the browser caches the preflight result for 1 hour
```

With Spring Security, also turn on `http.cors(Customizer.withDefaults())`. The preflight carries no token, so without this line it is blocked with 401 or 403, and the browser still reports a CORS error.

You can't use `*` together with `allowCredentials(true)`. Some people get around that by sending back whatever `Origin` arrives, and then any page can read the data of a logged-in user.
::::

[Part 2](https://steelreed.com/en/posts/thiet-ke-rest-api-spring-boot/) designs an API of its own with Spring Boot.

## Exercises

### Exercise 1: Find the bug in Idempotency-Key duplicate protection

An AI writes this. Send two identical requests one second apart and you do get a single order. Find the case that still creates two, write a test for it, then fix it.

```java
@Transactional
public OrderResponse createOnce(String key, CreateOrderRequest req) {
    return keys.findByKey(key)
            .map(k -> k.response())
            .orElseGet(() -> {
                OrderResponse r = orders.create(req);
                keys.save(new IdempotencyRecord(key, r));
                return r;
            });
}
```

::::deep[Solution to Exercise 1]
Two requests with the same key arrive at the same moment. Both look for the key, neither finds it, and both create an order. `@Transactional` doesn't prevent this, because at the default level (Read Committed in PostgreSQL) one transaction can't see what the other hasn't committed yet.

Test: have two threads call `createOnce("k1", req)`, use a `CountDownLatch` so they start together, and run it on a real database with Testcontainers. Count the orders and you get 2.

Fix: put `UNIQUE` on the `key` column, and insert the row with the key before creating the order, in the same transaction. The second request has to wait on its insert until the first one finishes, and then gets a duplicate error. Catch that error outside the transaction, read the stored result in a new transaction, and return it to the client.
::::

### Exercise 2: Find why /checkout went from 300 ms to 30 seconds

`/checkout` normally takes 300 ms and now takes 30 seconds. `tomcat.threads.busy` shows 200/200. A thread dump (a record of where each thread is standing) shows 190 threads stopped in `SocketInputStream.read`, all calling `payments.internal`. What is happening, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
The payment service hangs, the call to it has no read timeout, and each customer holds a thread until there are none left.

For now, switch payments off or have `/checkout` return 503 immediately, so the other pages come back, and tell the payments team. Restarting the server won't help while the other side still hangs.

For the long run, set a read timeout, 5 seconds for example. Add a circuit breaker, a part that stops calling by itself when the other side keeps failing, and an alert for when the number of busy threads gets high. The details are in [Timeouts, retries and circuit breakers](https://steelreed.com/en/posts/timeout-retry-va-circuit-breaker/).
::::

## Useful phrases for interviews

- "The key property here is idempotency: if the client retries after a timeout, we don't want to charge the customer twice."
- "I'd return a 409 Conflict rather than a 400, because the request is well-formed but clashes with the current state."
- "We terminate TLS at the load balancer and rely on forwarded headers to reconstruct the original scheme."
- "4xx means the client has to change the request; 5xx may be transient, so that's where retries with backoff make sense."
- "HTTP/2 removes head-of-line blocking at the HTTP layer, but TCP still has it; HTTP/3 fixes that by moving to QUIC."
- "CORS is enforced by the browser, so it protects users, not the API; we still authenticate every request on the server."
- "We create the HTTP client once and share it, so connections are reused instead of paying for a TLS handshake on every call."
- "No outbound call goes out without a timeout; otherwise one slow dependency can exhaust our thread pool."
