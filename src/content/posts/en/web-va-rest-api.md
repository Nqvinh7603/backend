---
title: "The web and HTTP: the Internet, HTTPS, methods, status codes and HTTP versions"
description: "How the Internet and the web work, HTTPS and TLS, HTTP method semantics, idempotency, status codes, HTTP/2, HTTP/3, timeouts and CORS."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, tls, http2, cors]
---

> **Web and REST APIs** series: **1. The web and HTTP** · [2. REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot)

Backend developers deal with HTTP almost every day, yet many stop at "GET reads, POST creates". In a senior interview the questions sound more like this: *is it safe to retry a POST? Why is PUT idempotent while PATCH might not be? What does HTTP/2 change compared to HTTP/1.1? Why does Postman work when the browser reports a CORS error?*

This first part covers the foundations: how the Internet and the web work, HTTP and HTTPS, the semantics of methods and status codes, and then the things you hit in real systems (HTTP versions, connections, timeouts, CORS). [Part 2](/en/posts/thiet-ke-rest-api-spring-boot) builds on it to design REST APIs and set up a Spring Boot project.

The running example in both parts is **the course's pet project: an online-course (E-Learning) platform** with teachers, courses, chapters, lessons, and learners who enrol, rate courses and track their progress; its schema is in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning). The **hotel booking** system in the [Backend practice](/en/posts/pet-project-thuc-hanh) series is *the instructor's worked example* of how to analyse requirements and design an API, not the pet project I build.

## 1. How the Internet works

The Internet is a network of networks: billions of machines connected through routers run by different providers. Each machine (strictly speaking, each network interface) gets an **IP address** that identifies it, a bit like a street address in a city.

When you type `https://example.com/courses` into a browser, roughly this happens:

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as DNS resolver
  participant S as Server (example.com)
  B->>D: What is the IP of example.com?
  D-->>B: 93.184.215.14
  B->>S: TCP handshake (SYN, SYN-ACK, ACK) on port 443
  B->>S: TLS handshake (agree on keys, check the certificate)
  B->>S: HTTP request: GET /courses
  S-->>B: HTTP response: 200 OK + body
```

- **DNS** turns a human-friendly domain name into an IP address. Answers are cached at several layers (browser, OS, the ISP's resolver) according to their TTL.
- **IP** routes packets from one machine to another across many routers. It guarantees neither delivery nor ordering.
- **TCP** sits on top of IP and provides a reliable connection: sequence numbers, retransmission of lost packets, flow control. A **port** says which application on the receiving machine gets the data (80 for HTTP, 443 for HTTPS, 8080 is common in development).
- **HTTP** is an application-layer protocol that runs over TCP (HTTP/1.1, HTTP/2) or over QUIC/UDP (HTTP/3).

**Clients and servers.** The *client* is the side that **initiates** a request: a browser on a laptop, an app on a phone, or another service. A *server* is a machine that runs 24/7, **waiting** for requests and answering them; it has to stay up and be reachable at a stable address (a static IP or a domain name), while a client machine comes and goes. Each server offers a kind of service over its own protocol: a **web server** serves websites and APIs over HTTP(S), a **mail server** accepts and relays email over SMTP (mail is read with IMAP/POP3), a **DNS server** answers name lookups. Every machine has its own IP (say your PC is `104.28.254.74`, the mail server `172.33.17.88`, the web server `138.98.66.90`), and they all reach each other through chains of routers, which is what the Internet is.

"Server" means two things, and interviews mix them up: the **machine** (physical, a VM or a container) and the **server process** listening on a port, such as the Tomcat embedded in a Spring Boot app listening on 8080. One machine can run several server processes (web on 443, the database on 3306), and "client/server" is a **role in one conversation**: when service A calls service B, A is the client, even though A is a server to the browser.

A simplified layer model:

| Layer | Example protocols | Responsibility |
| --- | --- | --- |
| Application | HTTP, DNS, SMTP | What the data means |
| Transport | TCP, UDP, QUIC | Process-to-process delivery, reliable or not |
| Network | IP | Routing between machines |
| Link | Ethernet, Wi-Fi | Moving frames within one physical network |

## 2. How the web works

The web is an application built on the Internet: a client (usually a browser) sends an HTTP request and a server sends back an HTTP response.

### 2.1. The traditional web model (server-side rendering)

The server sends three kinds of files that the browser uses to build the page:

- **HTML**: structure and content, like the frame and walls of a house.
- **CSS**: presentation (colours, fonts, layout), like the paint and furniture.
- **JavaScript**: behaviour and interactivity, like the wiring and plumbing that make the house actually work.

Every navigation makes the server render fresh HTML (JSP, Thymeleaf, PHP...). It's simple and SEO-friendly, but the server owns the UI too, which makes it hard to share with a mobile app.

### 2.2. The Web API model

The server returns **data** only (usually JSON), and the client draws the UI: an SPA (React, Vue), a mobile app or another service. One backend can serve many kinds of clients at once. The course, and this post, focus on this model.

```mermaid
flowchart LR
  W[Web SPA] -->|JSON over HTTP| API[Backend API]
  M[Mobile app] -->|JSON over HTTP| API
  P[Partner service] -->|JSON over HTTP| API
  API --> DB[(Database)]
```

### 2.3. HTTP and HTTPS

**HTTP** (HyperText Transfer Protocol) is a request/response protocol, textual in HTTP/1.1 and framed binary in HTTP/2 and HTTP/3. HTTP on its own is **not encrypted**: anyone on the path (café Wi-Fi, a proxy) can read and tamper with it.

**HTTPS** is HTTP over **TLS**, which gives you three things:

1. **Confidentiality**: the content is encrypted with a symmetric session key.
2. **Integrity**: any modification in transit is detected.
3. **Server authentication**: a certificate signed by a CA proves you're really talking to `example.com`.

:::pitfall[SSL is dead: enable only TLS 1.2 and TLS 1.3]{level=junior}
One correction: the slides say "SSL/TLS". SSL has been dead for years (SSL 3.0 fell to the POODLE attack); today you should only enable **TLS 1.2 and TLS 1.3**. "SSL" survives only as a figure of speech.
:::

The TLS 1.3 handshake in a nutshell:

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: ClientHello (supported ciphers, key share)
  S-->>C: ServerHello (key share) + Certificate + Finished
  Note over C: Verify the certificate chain up to a trusted root CA, derive session keys
  C->>S: Finished + encrypted HTTP request
```

The key idea: session keys come from an ephemeral key exchange (ECDHE), which gives **forward secrecy**. Even if the server's private key leaks later, old sessions can't be decrypted. Asymmetric crypto is used only during the handshake; the data itself is encrypted symmetrically (AES-GCM, ChaCha20) because that's far faster.

In real systems, TLS is usually **terminated at the load balancer or ingress** (Nginx, ALB). Behind it you may have plain HTTP on the private network, or mTLS if you need zero trust. The app learns that the original request was HTTPS from the `X-Forwarded-Proto` header (in Spring Boot: `server.forward-headers-strategy=framework`).

### 2.4. HTTP methods and their semantics

The slides list the five main methods. At senior level you also need two properties: **safe** (doesn't change server state) and **idempotent** (calling it once or N times leaves the server in the same final state).

| Method | Used for | Safe | Idempotent | Body |
| --- | --- | --- | --- | --- |
| GET | Read a resource | Yes | Yes | Shouldn't |
| HEAD | Like GET, headers only | Yes | Yes | No |
| OPTIONS | Ask what the server supports (CORS preflight) | Yes | Yes | No |
| POST | Create, or any action that fits no other method | No | **No** | Yes |
| PUT | Replace a whole resource (or create it at a known URL) | No | Yes | Yes |
| PATCH | Partial update | No | Not guaranteed | Yes |
| DELETE | Remove a resource | No | Yes | Usually no |

**Which method maps to which CRUD operation.** This is a REST convention, not an HTTP rule:

| CRUD operation | HTTP method | Example |
| --- | --- | --- |
| Create | `POST` (to the collection) | `POST /api/v1/courses` |
| Read | `GET` | `GET /api/v1/courses/12` |
| Update | `PUT` (full replace) or `PATCH` (partial) | `PATCH /api/v1/courses/12` |
| Delete | `DELETE` | `DELETE /api/v1/courses/12` |

The slide maps Update to PUT only, but in practice most edits are PATCHes. Actions that don't fit CRUD (cancelling an order, marking a lesson as done) are usually a `POST` to a sub-resource, such as `POST /orders/145/cancel` (see [part 2](/en/posts/thiet-ke-rest-api-spring-boot)).

Things interviewers like to probe:

:::pitfall[Idempotent doesn't mean the response is identical]{level=mid}
**Idempotent doesn't mean the response is identical.** The first `DELETE /users/34` returns `204`, the second may return `404`, but the server state is the same (user 34 is gone), so it's still idempotent.
:::

- **PUT is idempotent** because sending the same full representation any number of times leaves that representation in place. **PATCH** depends on the operation: `{"age": 30}` is idempotent, `{"op": "increment", "path": "/balance", "value": 10}` isn't.
- **Why does idempotency matter?** The network can time out after the server has already done the work. Clients, proxies and HTTP libraries will retry. Retrying GET/PUT/DELETE is safe. Retrying a POST (create an order, transfer money) can create duplicates. The common fix is an **Idempotency-Key**: the client generates a UUID per operation, the server stores the result under that key and replays it when it sees the key again.

:::pitfall[A GET with side effects gets triggered by crawlers, prefetching and caches]{level=junior}
**GET must not have side effects.** Crawlers, browser prefetching and caches all assume GET is safe. A link like `GET /users/34/delete` can be "clicked" by a bot and wipe real data.
:::

A compact Idempotency-Key endpoint in Spring:

```java
@PostMapping("/v1/orders")
public ResponseEntity<OrderResponse> create(
        @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreateOrderRequest request) {
    // createOnce: if the key exists, return the stored result; otherwise create the order
    // and store the key in the same transaction. A UNIQUE constraint on the key column
    // stops two concurrent requests from both getting through.
    OrderResponse response = orderService.createOnce(key, request);
    return ResponseEntity
            .created(URI.create("/v1/orders/" + response.id()))
            .body(response);
}
```

### 2.5. HTTP status codes

Status codes come in five classes: `1xx` informational, `2xx` success, `3xx` redirection, `4xx` client error, `5xx` server error. The table covers the codes from the slides plus a few more you should know:

| Code | Meaning | When to use it |
| --- | --- | --- |
| 200 OK | Success with a body | GET, a PUT/PATCH that returns the resource |
| 201 Created | Resource created | POST (or a PUT that creates); add a `Location` header |
| 202 Accepted | Received, will be processed later | Asynchronous jobs |
| 204 No Content | Success, no body | DELETE, a PUT that returns nothing |
| 301 / 308 | Permanent redirect | URL moved; 308 keeps the method |
| 304 Not Modified | Use your cached copy | Conditional GET with an ETag |
| 400 Bad Request | Malformed or invalid request | Broken JSON, missing field |
| 401 Unauthorized | **Not authenticated** | Missing or invalid token |
| 403 Forbidden | We know who you are, but you're **not allowed** | A regular user calling an admin API |
| 404 Not Found | No such resource | Unknown id |
| 405 Method Not Allowed | Method not supported on this URL | `DELETE /orders` when only GET/POST exist |
| 409 Conflict | State conflict | Email already taken, version mismatch |
| 422 Unprocessable Content | Valid syntax, breaks a business rule | End date before start date |
| 429 Too Many Requests | Rate limited | Send `Retry-After` |
| 500 Internal Server Error | Something unexpected | A bug, an unhandled exception |
| 502 Bad Gateway | The gateway got a bad response from upstream | Nginx talking to a crashed app |
| 503 Service Unavailable | Temporarily unable to serve | Overload, maintenance; send `Retry-After` |
| 504 Gateway Timeout | Upstream didn't answer in time | The app took too long |

Two notes:

- "401 Unauthorized" is a historical misnomer; it really means **unauthenticated**. Authorization failures are 403.

:::pitfall[Returning 200 for every error breaks monitoring, retries and caching]{level=junior}
Don't return `200` with `{"success": false}` for every error. Monitoring, retry policies, caches and clients all rely on the status code. Keep 4xx (the client must fix the request, don't retry) clearly apart from 5xx (may be retried with backoff).
:::

### 2.6. HTTP/1.1, HTTP/2, HTTP/3 and connections

The slides only say "HTTP runs on TCP". Interviewers often follow up: how do the HTTP versions differ, and what does that mean for backend code?

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Format | Text | Binary frames | Binary frames |
| Transport | TCP | TCP (browsers only speak HTTP/2 over TLS) | QUIC over UDP, with TLS 1.3 built into QUIC |
| Parallel requests | One request at a time per connection; browsers open about 6 connections per host | **Multiplexing**: many streams over one connection | Multiplexing with independent streams |
| Head-of-line blocking | At the HTTP layer: a request waits for the one before it | Gone at the HTTP layer but still there at TCP: one lost packet stalls every stream | Gone: a lost packet only delays its own stream |
| Headers | Repeated verbatim on every request | HPACK compression | QPACK compression |
| Connection setup | TCP + TLS 1.3: about 2 RTTs | Same as HTTP/1.1 | 1 RTT, 0-RTT on resumption |

What this means if you write backends:

- **Reuse connections.** Opening TCP + TLS costs a few round trips plus CPU for the handshake. HTTP/1.1 already has *keep-alive* (the connection stays open after the response), and every decent HTTP client has a **connection pool**. So create your HTTP client (the JDK `HttpClient`, `RestClient`, `WebClient`) **once** and share it, for example as a bean. Building a new client per request throws the pool away, pays for a handshake every time and can exhaust ephemeral ports because too many connections sit in `TIME_WAIT`.
- **HTTP/2 between services.** gRPC runs on HTTP/2, so it gets multiplexing and streaming. Tomcat in Spring Boot enables HTTP/2 with `server.http2.enabled=true`, but if TLS is terminated at the load balancer, the LB-to-app hop is often still HTTP/1.1, and that's fine.
- **HTTP/3** usually lives at the CDN or load balancer in front. The Java application behind it rarely speaks QUIC itself.

```java
// Build once and share across the application: the client keeps its own connection pool
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)          // falls back to HTTP/1.1 if the server can't do 2
        .connectTimeout(Duration.ofSeconds(2))       // max time to open a connection
        .build();

HttpRequest request = HttpRequest.newBuilder(URI.create("https://example.com/"))
        .timeout(Duration.ofSeconds(5))              // max time to wait for the response
        .header("Accept", "application/json")
        .GET()
        .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.version() + " " + response.statusCode());   // HTTP_2 200
```

:::pitfall[An HTTP client without timeouts can hang threads forever]{level=mid}
`HttpURLConnection` (and `SimpleClientHttpRequestFactory`, the default factory behind `RestTemplate`) defaults to a connect timeout and a read timeout of 0, which means **wait forever**; the JDK `HttpClient` has no request timeout unless you set one either. When a downstream service hangs, every request that calls it holds a Tomcat thread (200 by default). Once the threads run out, your whole service stops answering, including endpoints that have nothing to do with that dependency. Always set a connect timeout (1–2 seconds) and a read timeout that matches each dependency's SLA, retry only idempotent calls (with backoff), and put a circuit breaker in front of flaky dependencies.
:::

In Spring, the timeouts go on the `RestClient`'s request factory:

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(2));
    factory.setReadTimeout(Duration.ofSeconds(5));
    return builder.baseUrl("https://payments.internal").requestFactory(factory).build();
}
```

### 2.7. CORS: why Postman works and the browser doesn't

Browsers enforce the **same-origin policy**: JavaScript on `https://app.example.com` can't read responses from a different *origin* (different scheme, host or port) such as `https://api.example.com`. **CORS** (Cross-Origin Resource Sharing) is how the server tells the browser which origins are allowed.

- A "simple" request (GET, or POST with a form content type and no custom headers) goes out straight away with an `Origin` header. If the response has no matching `Access-Control-Allow-Origin`, the browser **won't let JavaScript read** the response. Note that the request still reached the server and was processed.
- Everything else (PUT, PATCH, DELETE, `Content-Type: application/json`, an `Authorization` header...) triggers a **preflight** `OPTIONS` request first, and the real request is only sent once that is allowed.

```mermaid
sequenceDiagram
  participant B as Browser (app.example.com)
  participant A as API (api.example.com)
  B->>A: OPTIONS /api/v1/orders/7 (Origin, Access-Control-Request-Method: PATCH)
  A-->>B: 204 + Access-Control-Allow-Origin: https://app.example.com, Allow-Methods, Allow-Headers, Max-Age
  B->>A: PATCH /api/v1/orders/7 (Origin, Authorization)
  A-->>B: 200 + Access-Control-Allow-Origin: https://app.example.com
```

Configuring it in Spring MVC:

```java
@Configuration
class CorsConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins("https://app.example.com")        // list them explicitly, no "*"
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("Authorization", "Content-Type", "Idempotency-Key")
                .allowCredentials(true)
                .maxAge(3600);                                     // browsers cache the preflight result for an hour
    }
}
```

With Spring Security you also need `http.cors(Customizer.withDefaults())`. Otherwise the security filter, which runs before Spring MVC, rejects the preflight (it has no token) with a 401/403, and the browser reports a "CORS error" even though the configuration above is right.

:::pitfall[CORS does not protect your API from arbitrary clients]{level=mid}
CORS is enforced by the **browser**. curl, Postman or another server ignore it completely, which is exactly why Postman works when the browser doesn't. CORS protects *users* from a malicious page reading data with their logged-in session; it does not protect the API, so authentication and authorization still happen on the server. Two common misconfigurations: `Access-Control-Allow-Origin: *` can't be combined with credentials, and "fixing" that by reflecting whatever `Origin` comes in lets any website read the logged-in user's data.
:::

## Interview questions

### Junior

:::interview[What's the difference between HTTP and HTTPS?]{level=junior}

HTTPS is HTTP over TLS. TLS encrypts the traffic, makes tampering detectable and authenticates the server with a CA-signed certificate. Plain HTTP is sent in clear text, so anyone on the path can read or change it. By default HTTP uses port 80 and HTTPS uses 443.
:::

:::interview[How do PUT and PATCH differ?]{level=junior}

PUT replaces the whole resource with the representation the client sends; any field left out is cleared or reset. PUT is idempotent. PATCH changes only the parts you send; whether it's idempotent depends on the operation (setting a value is, incrementing isn't).
:::

:::interview[What's the difference between 401 and 403?]{level=junior}

401 means not authenticated: the token is missing, wrong or expired, and the client should log in again. 403 means the server knows who you are but you're not allowed to access the resource; logging in again won't help.
:::

:::interview[How do 4xx and 5xx differ, and which ones should a client retry?]{level=junior}
4xx means the client got something wrong: a bad request, missing authentication, no permission, a state conflict. Sending the same request again fails again, so don't retry, except 429 (wait for `Retry-After`) and 408. 5xx means the server or an upstream failed; 502, 503 and 504 are often transient, so retry with exponential backoff, jitter and a cap on attempts. A 500 caused by a bug rarely goes away on retry. Automatic retries are only safe for idempotent methods or requests carrying an Idempotency-Key.
:::

:::interview[What is the difference between a client and a server? Is a "server" the machine or the program?]{level=junior}
The client is the side that initiates a request; the server runs continuously, waiting for requests and answering them. "Server" can mean the machine (physical, a VM, a container) or the process listening on a port, like an embedded Tomcat on 8080. It is a role in one conversation: a service is a server to the browser and a client when it calls the database or another service.
:::

### Mid

:::interview[What do safe and idempotent mean? Give examples.]{level=mid}

Safe: doesn't change server state (GET, HEAD, OPTIONS). Idempotent: calling it once or many times leaves the same final state (all safe methods plus PUT and DELETE). POST is not idempotent. Responses may differ (a second DELETE returns 404) and the method is still idempotent, because we judge by server state.
:::

:::interview[How can a client retry a "create order" POST without creating duplicates?]{level=mid}

Use an Idempotency-Key: the client generates a UUID per operation and sends it as a header. The server stores the key and the result in the same transaction that creates the order, with a unique constraint on the key to block concurrent duplicates. When the key shows up again, it returns the stored result. Keys expire after a while (say 24 hours).
:::

:::interview[What does HTTP/2 improve over HTTP/1.1, and what extra problem does HTTP/3 solve?]{level=mid}
HTTP/2 uses binary frames and multiplexes many streams over one connection, so requests no longer queue behind each other at the HTTP layer, and it compresses headers with HPACK. But it still runs on TCP: one lost packet stalls every stream on the connection (head-of-line blocking at the TCP layer). HTTP/3 runs on QUIC over UDP, where each stream is delivered independently, so a lost packet only delays its own stream. TLS 1.3 is built into QUIC, giving a 1-RTT handshake, 0-RTT on resumption, and connections that survive a network change (Wi-Fi to 4G).
:::

:::interview[What is CORS? Why does Postman reach the API while the browser shows a CORS error?]{level=mid}
Browsers enforce the same-origin policy: a script from origin A can't read a response from origin B unless B returns an `Access-Control-Allow-Origin` header that allows A. For non-simple requests (JSON bodies, PUT/PATCH/DELETE, an Authorization header) the browser sends a preflight `OPTIONS` first. Postman and curl aren't browsers, so the policy doesn't apply to them. The proper fix is server-side CORS configuration with an explicit list of origins (and enabling CORS in Spring Security so the preflight isn't blocked), not disabling checks on the client. CORS is not a replacement for authentication.
:::

### Senior

:::interview[What changes for the application when TLS is terminated at the load balancer?]{level=senior}

The app receives plain HTTP, so it must rely on `X-Forwarded-Proto/For/Host` (or `Forwarded`) to know the original scheme and client IP and to build correct redirects and links, and it should only trust those headers from known proxies. The LB-to-app hop is unencrypted, so for sensitive data or compliance you re-encrypt or use mTLS in a service mesh. Certificate rotation is centralised at the LB.
:::

:::interview[A slow third-party API takes your whole service down. Why, and how do you guard against it?]{level=senior}
Every request that calls the slow dependency holds a server thread (Tomcat has 200 by default). Without a timeout the thread waits forever, the pool drains, and every other endpoint stops being served too: one dependency's failure cascades into the whole system. Guards: connect and read timeouts on every outbound call; bounded retries with backoff, only for idempotent operations; a circuit breaker (Resilience4j) to fail fast while the dependency is down; a bulkhead (a dedicated pool or semaphore per dependency) so one dependency can't eat all resources; a fallback or an early 503. Add per-dependency latency and error-rate metrics so you see the degradation coming.
:::

## Useful phrases for interviews

- "The key property here is idempotency: if the client retries after a timeout, we don't want to charge the customer twice."
- "I'd return a 409 Conflict rather than a 400, because the request is well-formed but clashes with the current state."
- "We terminate TLS at the load balancer and rely on forwarded headers to reconstruct the original scheme."
- "4xx means the client has to change the request; 5xx may be transient, so that's where retries with backoff make sense."
- "HTTP/2 removes head-of-line blocking at the HTTP layer, but TCP still has it; HTTP/3 fixes that by moving to QUIC."
- "CORS is enforced by the browser, so it protects users, not the API; we still authenticate every request on the server."
- "We create the HTTP client once and share it, so connections are reused instead of paying for a TLS handshake on every call."
- "No outbound call goes out without a timeout; otherwise one slow dependency can exhaust our thread pool."

## Summary

- Machines on the Internet are identified by IP addresses; DNS maps names to IPs; TCP, TLS and HTTP stack on top of each other to deliver a request.
- The traditional web returns HTML/CSS/JS; the Web API model returns JSON data to many kinds of clients.
- Understanding HTTP semantics (safe, idempotent, status codes) matters more than memorising the list of methods.
- HTTP/2 multiplexes requests over one connection, and HTTP/3 moves to QUIC to get rid of head-of-line blocking. HTTP clients must be shared (connection pool) and always have timeouts.
- CORS is a browser mechanism that protects users; it is no substitute for authentication on the server.

**Further reading:** [Part 2: REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) uses these semantics to design URLs, pagination and an error format. After that, [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) goes deeper: a strict definition of safe and idempotent, URLs behind an API gateway, and cursor pagination and safe sorting at scale.

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
