---
title: "Where one HTTP request travels: DNS, TLS, methods, status codes, HTTP/2, HTTP/3 and CORS"
description: "Follow one request through DNS, TCP and TLS to HTTP to see why retrying a POST creates duplicate orders, why a missing timeout takes a service down, how to pick status codes, HTTP/2 or HTTP/3, and why Postman works while the browser reports a CORS error; plus how to review an AI-written HTTP client."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, tls, http2, cors]
---

> **Web and REST APIs** series: **1. The web and HTTP** · [2. REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot)

:::summary
```mermaid
flowchart LR
  U["Client"] --> D["DNS"] --> T["TCP / QUIC"] --> S["TLS"] --> H["HTTP request"]
  H --> R{"Response?"}
  R -->|"Yes"| C["Read the status code"]
  R -->|"Timeout"| Q["Did the server<br/>do it or not?"]
```

- A request goes through DNS, TCP (or QUIC) and TLS before HTTP; any hop can fail.
- A timeout doesn't tell you whether the server did the work; retry only idempotent operations.
- POST isn't idempotent: a retry duplicates unless you have an Idempotency-Key and a UNIQUE constraint.
- Status codes are a contract: 4xx means fix the request, retry 502/503/504 with backoff, 429 per `Retry-After`.
- Share the HTTP client and always set timeouts; CORS is enforced by the browser and doesn't replace authentication.

**Read on if:** you've seen duplicate orders after a flaky network, or been asked "is PATCH idempotent?".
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

## 1. The real problem

A mobile app sends `POST /v1/orders` for 1,250,000 VND. The server saves the order, then the 4G connection drops; the app never gets the response and resends: the customer has two orders and is charged twice. The same week the payment service hangs for 40 seconds; the client calling it has no timeout, all 200 Tomcat threads get stuck, and the whole API returns 503.

## 2. Why a "simple" request still fails

**Key idea:** a request crosses several hops, each can fail, and when no response comes back the client **doesn't know** whether the server processed it.

```mermaid
sequenceDiagram
  participant C as Client
  participant D as DNS
  participant S as Server
  C->>D: What is the IP of api.example.com?
  D-->>C: 93.184.215.14
  C->>S: TCP handshake (or QUIC with HTTP/3)
  C->>S: TLS handshake, check the certificate
  C->>S: POST /v1/orders
  S->>S: save the order to the DB
  S--xC: response lost on the way
  Note over C: Timeout: resend or not?
```

| Hop | How it fails | What the client sees |
| --- | --- | --- |
| DNS, TCP, TLS | wrong IP, closed port, expired certificate | connection error, **definitely** not processed |
| Server processing | slow, hung, crashed | 5xx, or waits forever without a timeout |
| Response back | packet loss, network drop | timeout, **unknown** whether processed |

This isn't a Java problem: Go, Node or Python clients, gateways and message queues all hit it. The general answer is **idempotency** (resending doesn't change the result) and a **timeout** on every outbound call.

## 3. Mental model

**Key idea:** for every call, answer three questions: is resending safe (method), whose fault is the error (status code), how long do we wait at most (timeout).

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Automatic retry with backoff | GET, PUT, DELETE; 502/503/504, 429, connection errors | POST, PATCH without an Idempotency-Key; other 4xx |
| Idempotency-Key + UNIQUE | creating orders, moving money, any POST that touches money | GET, PUT, already idempotent |
| HTTP/2 | many parallel requests to one host, gRPC | the LB → app hop is fine on HTTP/1.1 |
| HTTP/3 (QUIC) | mobile clients, lossy networks, usually at the CDN | internal services inside a data center |
| CORS configuration | a browser on another origin calls the API | as a replacement for authentication; server or mobile clients |

## 4. In Java

**Key idea:** one shared client for the whole application, with a connect timeout and a request timeout; retry only what is idempotent.

```java
// Build once (as a bean) and share: the client keeps a connection pool
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)      // falls back to HTTP/1.1 if the server can't do 2
        .connectTimeout(Duration.ofSeconds(2))   // max time to open a connection
        .build();

HttpRequest request = HttpRequest.newBuilder(URI.create("https://example.com/"))
        .timeout(Duration.ofSeconds(5))          // max time to wait for the response
        .header("Accept", "application/json")
        .GET()
        .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.version() + " " + response.statusCode());   // HTTP_2 200
```

In Spring, use `RestClient` (timeouts go on the request factory); `RestTemplate` is deprecated as of Spring Framework 7.1. Other languages: Go sets `http.Client{Timeout: ...}` because the default has no timeout; Node.js passes `AbortSignal.timeout(...)` to `fetch`; C# shares one `HttpClient` (or uses `IHttpClientFactory`).

::::deep[How the Internet works: IP, DNS, TCP, ports, clients and servers]
Every machine has an IP; the browser asks DNS for it, opens TCP, does the TLS handshake, then sends HTTP.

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

| Piece | Role |
| --- | --- |
| IP address | Identifies a network interface, like a street address |
| DNS | Domain name → IP, cached by TTL in the browser, OS, resolver |
| IP | Routes packets across routers; no delivery or ordering guarantee |
| TCP | Reliable connection; a **port** picks the application (80 HTTP, 443 HTTPS, 8080 in development) |
| HTTP | Application layer, over TCP (HTTP/1.1, HTTP/2) or QUIC/UDP (HTTP/3) |

"Client/server" is a **role in one conversation**: when service A calls service B, A is the client, even though A is a server to the browser.

DNS answers are cached by TTL (how long a cached answer lives), including at the ISP's resolver. TCP adds sequence numbers, retransmission, flow control. The *client* **initiates** the request (a browser, a phone app, another service); the *server* runs continuously, **waiting** for requests and answering them, at a stable address.

Each server offers a kind of service over its own protocol: a **web server** serves websites and APIs over HTTP(S), a **mail server** accepts and relays email over SMTP (mail is read with IMAP/POP3), a **DNS server** answers name lookups. Every machine has its own IP (say your PC is `104.28.254.74`, the mail server `172.33.17.88`, the web server `138.98.66.90`), and they all reach each other through chains of routers, which is what the Internet is. A client machine comes and goes; a server needs a static IP or a domain name.

"Server" means two things, and interviews mix them up: the **machine** (physical, a VM or a container) and the **server process** listening on a port, such as the Tomcat embedded in a Spring Boot app listening on 8080. One machine can run several server processes (web on 443, the database on 3306).

A simplified layer model:

| Layer | Example protocols | Responsibility |
| --- | --- | --- |
| Application | HTTP, DNS, SMTP | What the data means |
| Transport | TCP, UDP, QUIC | Process-to-process delivery, reliable or not |
| Network | IP | Routing between machines |
| Link | Ethernet, Wi-Fi | Moving frames within one physical network |
::::

::::deep[The traditional web (server-side rendering) and Web APIs]
A client sends an HTTP request; the server returns ready-made HTML or just JSON data.

**Server-side rendering:** every navigation makes the server render fresh HTML; SEO-friendly but hard to share with a mobile app. On the Spring side, a request goes through `DispatcherServlet` to a controller, and a `ViewResolver` turns the view name into HTML: see [the Spring MVC post](/en/posts/spring-mvc-dispatcherservlet-va-view).

Server-side rendering uses JSP, Thymeleaf, PHP...; it's simple, but the server owns the UI too. Three kinds of files, like a house:

- **HTML**: structure and content (the frame and walls).
- **CSS**: presentation, colours, fonts, layout (paint and furniture).
- **JavaScript**: behaviour and interactivity (the wiring and plumbing that make the house work).

**Web API:** the server returns **data** only (usually JSON); an SPA, a mobile app or another service draws the UI. This post focuses on this model.

```mermaid
flowchart LR
  W[Web SPA] -->|JSON over HTTP| API[Backend API]
  M[Mobile app] -->|JSON over HTTP| API
  P[Partner service] -->|JSON over HTTP| API
  API --> DB[(Database)]
```
::::

::::deep[HTTP and HTTPS: TLS, forward secrecy, TLS termination]
HTTP isn't encrypted, so anyone on the path can read and tamper with it; HTTPS is HTTP over **TLS**.

| TLS gives | Meaning |
| --- | --- |
| Confidentiality | Content encrypted with a symmetric session key |
| Integrity | Any modification in transit is detected |
| Server authentication | A CA-signed certificate proves it's really `example.com` |

:::pitfall[SSL is dead: enable only TLS 1.2 and TLS 1.3]{level=junior}
SSL 3.0 fell to the POODLE attack; "SSL" survives only as a figure of speech. The IETF has also deprecated TLS 1.0 and 1.1 (RFC 8996).
:::

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: ClientHello (supported ciphers, key share)
  S-->>C: ServerHello (key share) + Certificate + Finished
  Note over C: Verify the certificate chain up to a trusted root CA, derive session keys
  C->>S: Finished + encrypted HTTP request
```

TLS is usually **terminated at the load balancer or ingress**; the app learns the original request was HTTPS from `X-Forwarded-Proto`.

- HTTP (HyperText Transfer Protocol) is a request/response protocol, textual in HTTP/1.1 and framed binary in HTTP/2 and HTTP/3. Examples of someone on the path: café Wi-Fi, a proxy. A CA is an authority the browser trusts.
- Session keys come from an ephemeral key exchange (ECDHE), which gives **forward secrecy**: even if the server's private key leaks later, old sessions can't be decrypted. Asymmetric crypto is used only in the handshake; the data is encrypted symmetrically (AES-GCM, ChaCha20) because that's far faster.
- Terminated means decrypted at the LB (Nginx, ALB). Behind it is plain HTTP on the private network, or mTLS if you need zero trust. Spring Boot: `server.forward-headers-strategy=framework`; since Spring Boot 4.2 that property is deprecated in favour of `server.request.header.forwarded.strategy`.
::::

::::deep[HTTP methods: safe, idempotent, Idempotency-Key and the CRUD table]
Know each method's **safe** and **idempotent** properties by heart; idempotency decides whether a retry is safe.

| Method | Used for | Safe | Idempotent | Body |
| --- | --- | --- | --- | --- |
| GET | Read a resource | Yes | Yes | Shouldn't |
| HEAD | Like GET, headers only | Yes | Yes | No |
| OPTIONS | Ask what the server supports (CORS preflight) | Yes | Yes | No |
| POST | Create, or any action that fits no other method | No | **No** | Yes |
| PUT | Replace a whole resource (or create it at a known URL) | No | Yes | Yes |
| PATCH | Partial update | No | Not guaranteed | Yes |
| DELETE | Remove a resource | No | Yes | Usually no |

The network can time out *after* the server did the work, and then the client retries: a POST (create an order, transfer money) can create duplicates. The fix: an **Idempotency-Key**; the server stores the result under the key and replays it on a repeat.

:::pitfall[Idempotent doesn't mean the response is identical]{level=mid}
The first `DELETE /users/34` returns `204`, the second `404`: same state, so still idempotent.
:::

:::pitfall[A GET with side effects gets triggered by crawlers, prefetching and caches]{level=junior}
A link like `GET /users/34/delete` can be "clicked" by a bot and wipe real data.
:::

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

**Which method maps to which CRUD operation.** This is a REST convention, not an HTTP rule:

| CRUD operation | HTTP method | Example |
| --- | --- | --- |
| Create | `POST` (to the collection) | `POST /api/v1/courses` |
| Read | `GET` | `GET /api/v1/courses/12` |
| Update | `PUT` (full replace) or `PATCH` (partial) | `PATCH /api/v1/courses/12` |
| Delete | `DELETE` | `DELETE /api/v1/courses/12` |

Many tables map Update to PUT only, but in practice most edits are PATCHes. Actions that don't fit CRUD (cancelling an order, marking a lesson as done) are usually a `POST` to a sub-resource, such as `POST /orders/145/cancel` (see [part 2](/en/posts/thiet-ke-rest-api-spring-boot)).

**PUT is idempotent** because sending the same full representation any number of times leaves that representation in place. **PATCH** depends: `{"age": 30}` is idempotent, `{"op": "increment", "path": "/balance", "value": 10}` isn't.

Retries come from clients, proxies or HTTP libraries; retrying GET/PUT/DELETE is safe. Idempotency-Key: the client generates a UUID per operation. **GET must not have side effects** because crawlers, browser prefetching and caches all assume GET is safe.
::::

::::deep[HTTP status codes: the full table and which ones to retry]
`1xx` informational, `2xx` success, `3xx` redirection, `4xx` client error, `5xx` server error.

| Code | Meaning | When to use it |
| --- | --- | --- |
| 200 OK | Success with a body | GET, a PUT/PATCH that returns the resource |
| 201 Created | Resource created | POST (or a PUT that creates); add a `Location` header |
| 204 No Content | Success, no body | DELETE, a PUT that returns nothing |
| 400 Bad Request | Malformed or invalid request | Broken JSON, missing field |
| 401 Unauthorized | **Not authenticated** | Missing or invalid token |
| 403 Forbidden | We know who you are, but you're **not allowed** | A regular user calling an admin API |
| 404 Not Found | No such resource | Unknown id |
| 409 Conflict | State conflict | Email already taken, version mismatch |
| 429 Too Many Requests | Rate limited | Send `Retry-After` |
| 500 Internal Server Error | Something unexpected | A bug, an unhandled exception |
| 503 Service Unavailable | Temporarily unable to serve | Overload, maintenance; send `Retry-After` |

"401 Unauthorized" is a historical misnomer; it really means **unauthenticated**.

:::pitfall[Returning 200 for every error breaks monitoring, retries and caching]{level=junior}
Don't return `200` with `{"success": false}`; 4xx means the client fixes the request, 5xx may be retried with backoff.
:::

| Code | Meaning | When to use it |
| --- | --- | --- |
| 202 Accepted | Received, will be processed later | Asynchronous jobs |
| 301 / 308 | Permanent redirect | URL moved; 308 keeps the method |
| 304 Not Modified | Use your cached copy | Conditional GET with an ETag |
| 405 Method Not Allowed | Method not supported on this URL | `DELETE /orders` when only GET/POST exist |
| 422 Unprocessable Content | Valid syntax, breaks a business rule | End date before start date |
| 502 Bad Gateway | The gateway got a bad response from upstream | Nginx talking to a crashed app |
| 504 Gateway Timeout | Upstream didn't answer in time | The app took too long |

Authorization failures are 403. Monitoring, retries and caches all rely on status codes; don't retry 4xx (except 408, 429), retry 502/503/504 with backoff.
::::

::::deep[HTTP/1.1, HTTP/2, HTTP/3, connection pools and timeouts]
For backend code, sharing the HTTP client and always setting timeouts matters more than the version.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Transport | TCP | TCP | QUIC over UDP |
| Parallelism | ~6 connections per host | **Multiplexing** over one connection | Multiplexing, independent streams |
| Head-of-line blocking | At the HTTP layer | Still at TCP | Gone |
| Setup | ~2 RTTs | Same as HTTP/1.1 | 1 RTT, 0-RTT possible |
| Format | Text | Binary frames | Binary frames |
| Headers | Repeated verbatim on every request | HPACK compression | QPACK compression |

Opening TCP + TLS costs a handshake, so create your client (the JDK `HttpClient`, `RestClient`, `WebClient`) **once** and share it to keep its **connection pool**.

:::pitfall[An HTTP client without timeouts can hang threads forever]{level=mid}
When a downstream service hangs, every request holds a Tomcat thread (200 by default); once they run out, the whole service stops. Always set a connect timeout (1–2 seconds) and a read timeout.
:::

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(2));
    factory.setReadTimeout(Duration.ofSeconds(5));
    return builder.baseUrl("https://payments.internal").requestFactory(factory).build();
}
```

- HTTP/1.1: one request at a time per connection, a request waits for the one before it. HTTP/2 removes blocking at the HTTP layer, but one lost packet stalls every stream; in HTTP/3 a lost packet only delays its own stream.
- Browsers only speak HTTP/2 over TLS; TLS 1.3 is built into QUIC. The ~2 RTTs are TCP + TLS 1.3; 0-RTT is on resumption.
- *Head-of-line blocking*: one stuck packet at the front makes everything behind it wait, like a stalled car in a single-lane road. *RTT*: one round trip.
- A connection pool keeps open connections for reuse; the handshake costs a few round trips plus CPU. Make the client a bean; building one per request throws the pool away and pays for a handshake every time.
- **Keep-alive.** HTTP/1.1 already keeps the connection open after the response, and client pools build on that. Building a new client per request can also exhaust ephemeral ports because too many connections sit in `TIME_WAIT`. Measured cost of a new connection (DNS + TCP + TLS 1.3, about 166 ms versus 52 ms when reused) and which side holds TIME_WAIT are in [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
- **HTTP/2 between services.** gRPC runs on HTTP/2, so it gets multiplexing and streaming. Tomcat in Spring Boot enables HTTP/2 with `server.http2.enabled=true`, but if TLS is terminated at the load balancer, the LB-to-app hop is often still HTTP/1.1, and that's fine. Choosing REST or gRPC between backends, and why HTTP/2 server push is effectively dead, is in [the synchronous communication post](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).
- **HTTP/3** has been an IETF standard since June 2022 (RFC 9114, on top of QUIC, RFC 9000), and usually lives at the CDN or load balancer in front. The Java application behind it rarely speaks QUIC itself. Since JDK 26 the `HttpClient` supports HTTP/3, but you must opt in with `.version(HttpClient.Version.HTTP_3)`; the default is still HTTP/2, and it falls back to HTTP/2 or HTTP/1.1 when the server can't do 3 (JEP 517).
- **Default timeouts.** `HttpURLConnection` (and `SimpleClientHttpRequestFactory`, the default factory behind `RestTemplate`) defaults to a connect timeout and a read timeout of 0, which means **wait forever**; the JDK `HttpClient` has no request timeout unless you set one either. Match the read timeout to each dependency's SLA, retry only idempotent calls (with backoff), and put a circuit breaker in front of flaky dependencies. In Spring, the timeouts go on the `RestClient`'s request factory. Choosing timeouts, safe retries (backoff, jitter, idempotency keys), circuit breakers and bulkheads are covered in [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

::::deep[CORS: why Postman works and the browser doesn't]
Browsers enforce the **same-origin policy**; **CORS** is how the server says which origins may read the response. Postman and curl aren't browsers, so they ignore it.

An *origin* = scheme + host + port: `https://app.example.com` and `https://api.example.com` are two origins.

| Request kind | What the browser does |
| --- | --- |
| "Simple" (GET, form POST, no custom headers) | Sends it with `Origin`; without a matching `Access-Control-Allow-Origin` it **won't let JavaScript read** the response, even though the server processed it |
| Everything else (PUT, PATCH, DELETE, `Content-Type: application/json`, `Authorization`...) | Sends a **preflight** `OPTIONS` first, then the real request once allowed |

```mermaid
sequenceDiagram
  participant B as Browser (app.example.com)
  participant A as API (api.example.com)
  B->>A: OPTIONS /api/v1/orders/7 (Origin, Access-Control-Request-Method: PATCH)
  A-->>B: 204 + Access-Control-Allow-Origin: https://app.example.com, Allow-Methods, Allow-Headers, Max-Age
  B->>A: PATCH /api/v1/orders/7 (Origin, Authorization)
  A-->>B: 200 + Access-Control-Allow-Origin: https://app.example.com
```

:::pitfall[CORS does not protect your API from arbitrary clients]{level=mid}
CORS protects *users*, not the API: authentication and authorization still happen on the server. Don't reflect whatever `Origin` comes in.
:::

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

CORS is Cross-Origin Resource Sharing; the same-origin policy means a script from one origin can't read responses from another. CORS protects users from a malicious page reading data with their logged-in session. Two common misconfigurations: `Access-Control-Allow-Origin: *` can't be combined with credentials, and reflecting whatever `Origin` comes in lets any website read the logged-in user's data.

How the server authenticates instead (session cookies with the right flags, or JWTs with refresh tokens) is in [Authentication: session cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt). CORS doesn't stop CSRF either, because the browser still *sends* the request with its cookies and only blocks the script from reading the response; CSRF, XSS and a Spring Security 6 baseline are in [Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10).
::::

::::deep[References]
Checked November 2026:

- [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110): defines safe and idempotent; the new name "422 Unprocessable Content".
- [RFC 9114 HTTP/3](https://www.rfc-editor.org/rfc/rfc9114) (June 2022) and [RFC 9000 QUIC](https://www.rfc-editor.org/rfc/rfc9000).
- [RFC 8996](https://www.rfc-editor.org/rfc/rfc8996): deprecates TLS 1.0 and 1.1.
- [Spring Boot 4.2 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes): `server.forward-headers-strategy` deprecated in favour of `server.request.header.forwarded.strategy`.
- [JEP 517: HTTP/3 for the HTTP Client API](https://openjdk.org/jeps/517): JDK 26, opt-in, the default is still HTTP/2.
- [Spring Framework 7.1 deprecated list](https://docs.spring.io/spring-framework/docs/7.1.x/javadoc-api/deprecated-list.html): `RestTemplate` deprecated as of 7.1, planned for removal in 8.0, replaced by `RestClient`.
::::

**Further reading:** [Part 2: REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) (URLs, pagination, error format), then [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) (a strict definition of safe/idempotent, API gateways, cursor pagination, safe sorting at scale). The running example of the series is an **E-Learning** pet project (schema in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning)); the hotel booking system in [Backend practice](/en/posts/pet-project-thuc-hanh) is another worked example.

## 5. Working with AI

**Key idea:** AI writes HTTP clients and retry configuration fast, but often drops timeouts, retries POSTs, and "fixes" CORS by opening it wide.

**Give to AI:** generate a client from OpenAPI, write a `RestClient` bean following the repo's conventions, list the status codes each endpoint returns, write WireMock tests for timeouts and 503s.

**Check in AI-written code:**

- [ ] The client is a shared bean, not `HttpClient.newHttpClient()` or `new RestTemplate()` inside a method.
- [ ] There is a connect timeout and a read/request timeout; search for `setReadTimeout`, `.timeout(`.
- [ ] Retries only for idempotent methods or requests with an Idempotency-Key; no retry on 4xx (except 408, 429).
- [ ] The Idempotency-Key is enforced by a UNIQUE constraint, not just `findByKey` then `save`.
- [ ] Errors return the right status code, not `200` with `{"success": false}`.
- [ ] CORS lists specific origins; no `*` or reflected `Origin` with credentials.

**Sample prompt:**

```text
Write a RestClient bean that calls the payment service (Spring Boot 4, Java 21).
Requirements: connect timeout 2s, read timeout 5s; retry at most 3 times with backoff + jitter
ONLY for GET and for POST with an Idempotency-Key header; only retry connection errors, 502, 503, 504, 429.
Include WireMock tests: a server hanging for 10s makes the client fail in ~5s; a POST without a key is not retried.
List every assumption about behaviour on timeout.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement: review deduplication code, pick a CORS configuration, read a thread-starvation incident.

### Exercise 1: Review an Idempotency-Key that "already prevents duplicates"

An AI wrote `createOnce` and the PR says: "duplicates prevented with an Idempotency-Key". Find the bug, name the test that proves it, fix it.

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

::::deep[Solution to exercise 1]
This is check-then-act: two requests with the same key arriving together (the app retries while the first is still running) both see an empty `findByKey` and both create an order. `@Transactional` at READ COMMITTED doesn't stop it.

Test: two threads call `createOnce("k1", req)` through a `CountDownLatch` against a real DB (Testcontainers), then count the orders: 2.

Fix: a UNIQUE constraint on the `key` column; `INSERT` the key record **first** (status `IN_PROGRESS`) and then create the order, in the same transaction. The second request violates the UNIQUE constraint; catch that and read the stored result (or return 409 if the first hasn't finished). Also store a hash of the body to reject the same key with different content. Details in [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan).
::::

### Exercise 2: Pick one of three CORS configurations

The frontend at `https://app.example.com` sends a login cookie. The AI proposes: (A) `allowedOrigins("*")` + `allowCredentials(true)`; (B) read the `Origin` header and echo it back; (C) `allowedOrigins("https://app.example.com")` + `allowCredentials(true)` + `http.cors(...)` in Spring Security. Pick one and reject the others with reasons.

::::deep[Solution to exercise 2]
Pick **C**. (A) doesn't work: browsers reject `*` with credentials, and Spring throws on this configuration. (B) works but is dangerous: any malicious page can read the logged-in user's data. (C) needs `http.cors(...)`, otherwise the Security filter rejects the `OPTIONS` preflight (no token) with 401/403 and the browser still reports a "CORS error". For several environments use `allowedOriginPatterns("https://*.example.com")`, still a controlled list.
::::

### Exercise 3: Read an incident

Dashboard at 10:02: `/checkout` p99 up from 300 ms to 30 s; `tomcat.threads.busy` 200/200; 40% 503s at the gateway. Thread dump: 190 threads parked in `SocketInputStream.read`, all calling `payments.internal`. Diagnose, say what you do in 15 minutes, and fix the root cause.

::::deep[Solution to exercise 3]
**Diagnosis:** the payment service hangs; the client calling it has no read timeout (the default factory's timeout is 0), so each request holds a Tomcat thread until all 200 are gone. One dependency's failure spreads to the whole API.

**15 minutes:** turn checkout off with a feature flag, or fail `/checkout` fast with 503; a restart doesn't help while payments still hang. Tell the payments team.

**Root fix:** a read timeout matched to the SLA (say 5 s), a circuit breaker for payments, a bulkhead (separate pool) so a slow dependency can't eat every thread, an alert on `tomcat.threads.busy`. Retry only POSTs with an Idempotency-Key. See [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

## Remember

- [ ] Walk through typing a URL to getting the response: DNS, TCP, TLS, HTTP.
- [ ] Tell safe from idempotent; know why PATCH isn't guaranteed idempotent.
- [ ] Retry a POST without duplicates using an Idempotency-Key + UNIQUE constraint.
- [ ] Pick the right 401/403 and 400/409/422, and know which codes are worth retrying.
- [ ] Share the HTTP client and always set timeouts; one slow dependency can take a whole service down.
- [ ] Explain why Postman works while the browser reports a CORS error, and why CORS doesn't replace authentication.
- [ ] Review an AI-written client: look for timeouts, retried POSTs, check-then-act around the Idempotency-Key, CORS `*`.

## Useful phrases for interviews

- "The key property here is idempotency: if the client retries after a timeout, we don't want to charge the customer twice."
- "I'd return a 409 Conflict rather than a 400, because the request is well-formed but clashes with the current state."
- "We terminate TLS at the load balancer and rely on forwarded headers to reconstruct the original scheme."
- "4xx means the client has to change the request; 5xx may be transient, so that's where retries with backoff make sense."
- "HTTP/2 removes head-of-line blocking at the HTTP layer, but TCP still has it; HTTP/3 fixes that by moving to QUIC."
- "CORS is enforced by the browser, so it protects users, not the API; we still authenticate every request on the server."
- "We create the HTTP client once and share it, so connections are reused instead of paying for a TLS handshake on every call."
- "No outbound call goes out without a timeout; otherwise one slow dependency can exhaust our thread pool."
