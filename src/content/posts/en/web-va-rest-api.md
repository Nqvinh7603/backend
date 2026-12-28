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
### Where a request travels
Type a URL and the browser asks **DNS** for the IP, opens **TCP** (a reliable connection), does the **TLS** handshake (encryption), then sends the HTTP request.

```mermaid
flowchart TD
  A["Type a URL"] --> B["DNS: domain to IP"]
  B --> C["TCP handshake, port 443"]
  C --> D["TLS handshake, check certificate"]
  D --> E["HTTP request: GET /courses"]
  E --> F["200 OK + JSON"]
```

### HTTPS and the Web API model
**HTTPS** is HTTP over TLS: confidentiality, integrity, and server authentication via a CA-signed certificate. A **Web API** returns only JSON data; the client draws the UI.

- Enable only TLS 1.2 and 1.3; SSL is dead
- TLS is usually terminated at the load balancer or ingress
- The app learns the original scheme from `X-Forwarded-Proto`
- One backend serves SPAs, mobile apps, partner services

### Safe and idempotent
**Safe**: doesn't change server state. **Idempotent**: one call or N calls, same final state; it decides whether a retry is safe.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD, OPTIONS | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST | No | No |
| PATCH | No | Not guaranteed |

### Status codes and retries
Five groups: 1xx info, 2xx success, 3xx redirect, **4xx** client error, **5xx** server error. Monitoring, retries and caches all rely on them.

| Code | Meaning | Retry? |
| --- | --- | --- |
| 401 / 403 | Not authenticated / not allowed | No |
| 409, 422 | Conflict, business rule broken | No |
| 429 | Rate limited | Yes, per `Retry-After` |
| 502, 503, 504 | Temporary server failure | Yes, with backoff |

### HTTP/2, HTTP/3 and HTTP clients
**HTTP/2** multiplexes streams over one TCP connection but still blocks at the TCP layer; **HTTP/3** uses QUIC, so a lost packet slows only its own stream.

```java
// Build once, share it: the client keeps a pool
HttpClient client = HttpClient.newBuilder()
    .version(HttpClient.Version.HTTP_2)
    .connectTimeout(Duration.ofSeconds(2))
    .build();
// per request: .timeout(Duration.ofSeconds(5))
```

### CORS
Browsers enforce the **same-origin policy**; **CORS** is how a server says which origins may read its responses. Postman and curl aren't browsers, so they ignore it.

- Origin = scheme + host + port
- JSON, PUT/PATCH/DELETE, `Authorization`: a preflight `OPTIONS` goes first
- Spring Security: enable `http.cors(...)` so preflights aren't blocked
- CORS protects users; it doesn't replace authentication

### Remember
- GET must never have side effects.
- Retrying POST is safe with an Idempotency-Key + UNIQUE constraint.
- A second DELETE returning 404 is still idempotent.
- `HttpURLConnection` defaults to timeout 0, meaning wait forever.
### Interview points
- PUT vs PATCH? → PUT replaces all, idempotent; PATCH changes part.
- 401 vs 403? → 401 not authenticated, 403 not allowed.
- Postman works, browser shows a CORS error? → Only browsers enforce CORS.
### Common mistakes
- Returning 200 with `{"success": false}` for every error.
- Creating a new HTTP client per request, losing the connection pool.
- Reflecting any incoming `Origin` to "fix" a CORS error.
::::

A customer taps "Place order" on their phone, an order of 1,250,000 VND. The server saves it, then the 4G signal drops and the answer never reaches the phone. The app waits, sees nothing, and sends the order again by itself. The next morning the shop calls to confirm two orders, and the customer is surprised, because they tapped once.

What the app did was reasonable. Follow that request on its way and you will see what the app knew at that moment and what it didn't.

## From the phone to the server

The app wants to send `POST https://api.example.com/v1/orders`. First it asks DNS, a kind of phone book, which IP address belongs to `api.example.com`. With the address it opens a TCP connection: the two sides greet each other, and from then on any lost packet is sent again. Next comes TLS, the part behind the "s" in https. The server shows a certificate to prove who it is, and from here on the data is encrypted.

Only now does the HTTP request leave. It has a method (`POST`), a path, some headers, and a body with the order. The server does its work and returns a status code together with data, usually JSON.

```mermaid
flowchart LR
  U["Client"] --> D["DNS"] --> T["TCP / QUIC"] --> S["TLS"] --> H["HTTP request"]
  H --> R{"Response?"}
  R -->|"Yes"| C["Read the status code"]
  R -->|"Timeout"| Q["Did the server<br/>do it or not?"]
```

Any of these steps can break. If it breaks before the server receives the request, there is no order. If it breaks on the way back, the order exists. From the app both look exactly the same: time ran out and nothing came.

## Requests you can send again

Since it can't know, the app may only send again when sending twice has the same effect as sending once. That property is called idempotent.

`GET` only reads, so send it as often as you like, provided you never write a `GET` API that deletes or changes something. `PUT` overwrites the whole record, and doing it twice gives the same result. So does `DELETE`: the second one may return 404, but the thing is still deleted. `PATCH` depends: setting a new name is fine, "add 1" is not.

`POST` creates something new, so two of them are two orders. The cure is for the app to generate a code for each tap of the button and send it in an `Idempotency-Key` header, using the same code when it sends again. The server stores the code in a column with a `UNIQUE` constraint, meaning the database refuses duplicates. When it sees an old code, it returns the earlier result.

## Read the status code before trying again

When an answer does come, look at its number. 2xx means done. 4xx means something is wrong with the request, and sending it again unchanged will fail again: 401 is not logged in, 403 is logged in but not allowed, 409 is a clash with existing data. 429 is the exception, it means you are calling too often, so wait as long as the `Retry-After` header says and call again.

5xx means the fault is on the server's side. For 502, 503 and 504 you can try again, waiting longer each time (backoff) so the server can recover, and the rule from the previous section still applies.

When you write an API yourself, don't return 200 with `{"success": false}`. Monitoring tools and retry libraries only look at the status code, and on 200 they assume all is well.

## Put a limit on waiting

That same week the payment service hangs, and each call to it stands still for 40 seconds. The shop's server has 200 threads, and each thread looks after one customer. The call to the payment service has no time limit, so one by one all 200 threads end up waiting, and even the product pages, which have nothing to do with payments, go down.

Every outgoing call needs two numbers: how long to wait for the connection to open, and how long to wait for the answer.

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

Create the client once and share it, because it keeps open connections ready for reuse. A new client per request goes through DNS, TCP and TLS all over again every time. `HTTP_2` lets many requests share one connection. HTTP/3 slows down less on networks that lose packets, and you usually switch it on at your CDN rather than in code.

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

## Postman works, the browser doesn't

Build a site at `https://app.example.com` that calls an API at `https://api.example.com`, and you will soon see a red error with the word CORS in it. To the browser these are two different origins, and it doesn't let JavaScript from one origin read answers from the other. That is what stops a strange page from reading your data on a site where you are logged in.

CORS is how the server tells the browser which origins may read its answers. List each origin explicitly, and don't allow all of them just to make the error go away. Postman and curl don't check any of this, so the API still has to verify logins itself.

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

### Exercise 1: "Duplicates prevented with an Idempotency-Key"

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

### Exercise 2: Checkout goes from 300 ms to 30 seconds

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
