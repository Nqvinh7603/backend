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

Senior interviews ask: is it safe to retry a POST, why might PATCH not be idempotent, what does HTTP/2 change, why does Postman work when the browser reports a CORS error? This post answers those; [part 2](/en/posts/thiet-ke-rest-api-spring-boot) builds on it to design REST APIs with Spring Boot. The running example is an **E-Learning** pet project (schema in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning)); the hotel booking system in [Backend practice](/en/posts/pet-project-thuc-hanh) is another worked example.

:::summary
- A request goes through DNS (name → IP), TCP (reliable) and TLS (encryption) before HTTP.
- Safe = doesn't change state; idempotent = once or N times, same final state.
- POST isn't idempotent, PATCH isn't guaranteed; an Idempotency-Key + UNIQUE constraint makes retrying a POST safe.
- 401 = not authenticated, 403 = not allowed; don't retry 4xx (except 408, 429), retry 502/503/504 with backoff.
- HTTP/2 multiplexes over one TCP connection but keeps head-of-line blocking at TCP; HTTP/3 uses QUIC to remove it.
- #1 trap: an HTTP client with no timeouts, built per request; share it and always set timeouts.
- CORS is enforced by the browser to protect users; it doesn't replace authentication on the server.

**Picture it:** DNS is the address book, TCP is tracked delivery, TLS is the sealed envelope, methods and status codes are a letter format both sides understand.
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

## 1. How the Internet works

**Key idea:** every machine has an IP; the browser asks DNS for it, opens TCP, does the TLS handshake, then sends HTTP.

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

::::deep[The two meanings of "server", kinds of server and the layer model]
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

## 2. How the web works

**Key idea:** a client sends an HTTP request; the server returns ready-made HTML or just JSON data.

### 2.1. The traditional web model (server-side rendering)

**Key idea:** every navigation makes the server render fresh HTML; SEO-friendly but hard to share with a mobile app.

On the Spring side, a request goes through `DispatcherServlet` to a controller, and a `ViewResolver` turns the view name into HTML: see [the Spring MVC post](/en/posts/spring-mvc-dispatcherservlet-va-view).

::::deep[HTML, CSS, JavaScript]
Server-side rendering uses JSP, Thymeleaf, PHP...; it's simple, but the server owns the UI too. Three kinds of files, like a house:

- **HTML**: structure and content (the frame and walls).
- **CSS**: presentation, colours, fonts, layout (paint and furniture).
- **JavaScript**: behaviour and interactivity (the wiring and plumbing that make the house work).
::::

### 2.2. The Web API model

**Key idea:** the server returns **data** only (usually JSON); an SPA, a mobile app or another service draws the UI. This post focuses on this model.

```mermaid
flowchart LR
  W[Web SPA] -->|JSON over HTTP| API[Backend API]
  M[Mobile app] -->|JSON over HTTP| API
  P[Partner service] -->|JSON over HTTP| API
  API --> DB[(Database)]
```

### 2.3. HTTP and HTTPS

**Key idea:** HTTP isn't encrypted, so anyone on the path can read and tamper with it; HTTPS is HTTP over **TLS**.

| TLS gives | Meaning |
| --- | --- |
| Confidentiality | Content encrypted with a symmetric session key |
| Integrity | Any modification in transit is detected |
| Server authentication | A CA-signed certificate proves it's really `example.com` |

:::pitfall[SSL is dead: enable only TLS 1.2 and TLS 1.3]{level=junior}
SSL 3.0 fell to the POODLE attack; "SSL" survives only as a figure of speech.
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

::::deep[Forward secrecy and TLS termination]
- HTTP (HyperText Transfer Protocol) is a request/response protocol, textual in HTTP/1.1 and framed binary in HTTP/2 and HTTP/3. Examples of someone on the path: café Wi-Fi, a proxy. A CA is an authority the browser trusts.
- Session keys come from an ephemeral key exchange (ECDHE), which gives **forward secrecy**: even if the server's private key leaks later, old sessions can't be decrypted. Asymmetric crypto is used only in the handshake; the data is encrypted symmetrically (AES-GCM, ChaCha20) because that's far faster.
- Terminated means decrypted at the LB (Nginx, ALB). Behind it is plain HTTP on the private network, or mTLS if you need zero trust. Spring Boot: `server.forward-headers-strategy=framework`.
::::

### 2.4. HTTP methods and their semantics

**Key idea:** know each method's **safe** and **idempotent** properties by heart; idempotency decides whether a retry is safe.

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

::::deep[CRUD ↔ HTTP method table and actions outside CRUD]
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

### 2.5. HTTP status codes

**Key idea:** `1xx` informational, `2xx` success, `3xx` redirection, `4xx` client error, `5xx` server error.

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

::::deep[The other codes: 202, 301/308, 304, 405, 422, 502, 504]
| Code | Meaning | When to use it |
| --- | --- | --- |
| 202 Accepted | Received, will be processed later | Asynchronous jobs |
| 301 / 308 | Permanent redirect | URL moved; 308 keeps the method |
| 304 Not Modified | Use your cached copy | Conditional GET with an ETag |
| 405 Method Not Allowed | Method not supported on this URL | `DELETE /orders` when only GET/POST exist |
| 422 Unprocessable Content | Valid syntax, breaks a business rule | End date before start date |
| 502 Bad Gateway | The gateway got a bad response from upstream | Nginx talking to a crashed app |
| 504 Gateway Timeout | Upstream didn't answer in time | The app took too long |

Authorization failures are 403. Monitoring, retries and caches all rely on status codes; don't retry 4xx.
::::

### 2.6. HTTP/1.1, HTTP/2, HTTP/3 and connections

**Key idea:** for backend code, sharing the HTTP client and always setting timeouts matters more than the version.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Transport | TCP | TCP | QUIC over UDP |
| Parallelism | ~6 connections per host | **Multiplexing** over one connection | Multiplexing, independent streams |
| Head-of-line blocking | At the HTTP layer | Still at TCP | Gone |
| Setup | ~2 RTTs | Same as HTTP/1.1 | 1 RTT, 0-RTT possible |

Opening TCP + TLS costs a handshake, so create your client (the JDK `HttpClient`, `RestClient`, `WebClient`) **once** and share it to keep its **connection pool**.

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

::::deep[HTTP version details]
| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Format | Text | Binary frames | Binary frames |
| Headers | Repeated verbatim on every request | HPACK compression | QPACK compression |

- HTTP/1.1: one request at a time per connection, a request waits for the one before it. HTTP/2 removes blocking at the HTTP layer, but one lost packet stalls every stream; in HTTP/3 a lost packet only delays its own stream.
- Browsers only speak HTTP/2 over TLS; TLS 1.3 is built into QUIC. The ~2 RTTs are TCP + TLS 1.3; 0-RTT is on resumption.
- *Head-of-line blocking*: one stuck packet at the front makes everything behind it wait, like a stalled car in a single-lane road. *RTT*: one round trip.
- A connection pool keeps open connections for reuse; the handshake costs a few round trips plus CPU. Make the client a bean; building one per request throws the pool away and pays for a handshake every time.
::::

::::deep[Keep-alive, TIME_WAIT, HTTP/2 between services and HTTP/3]
- **Keep-alive.** HTTP/1.1 already keeps the connection open after the response, and client pools build on that. Building a new client per request can also exhaust ephemeral ports because too many connections sit in `TIME_WAIT`. Measured cost of a new connection (DNS + TCP + TLS 1.3, about 166 ms versus 52 ms when reused) and which side holds TIME_WAIT are in [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
- **HTTP/2 between services.** gRPC runs on HTTP/2, so it gets multiplexing and streaming. Tomcat in Spring Boot enables HTTP/2 with `server.http2.enabled=true`, but if TLS is terminated at the load balancer, the LB-to-app hop is often still HTTP/1.1, and that's fine. Choosing REST or gRPC between backends, and why HTTP/2 server push is effectively dead, is in [the synchronous communication post](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).
- **HTTP/3** usually lives at the CDN or load balancer in front. The Java application behind it rarely speaks QUIC itself.
- **Default timeouts.** `HttpURLConnection` (and `SimpleClientHttpRequestFactory`, the default factory behind `RestTemplate`) defaults to a connect timeout and a read timeout of 0, which means **wait forever**; the JDK `HttpClient` has no request timeout unless you set one either. Match the read timeout to each dependency's SLA, retry only idempotent calls (with backoff), and put a circuit breaker in front of flaky dependencies. In Spring, the timeouts go on the `RestClient`'s request factory. Choosing timeouts, safe retries (backoff, jitter, idempotency keys), circuit breakers and bulkheads are covered in [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

### 2.7. CORS: why Postman works and the browser doesn't

**Key idea:** browsers enforce the **same-origin policy**; **CORS** is how the server says which origins may read the response. Postman and curl aren't browsers, so they ignore it.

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

::::deep[Configuring CORS in Spring MVC and Spring Security]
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

**Further reading:** [Part 2: REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) (URLs, pagination, error format), then [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) (a strict definition of safe/idempotent, API gateways, cursor pagination, safe sorting at scale).

## Remember

- [ ] Walk through typing a URL to getting the response: DNS, TCP, TLS, HTTP.
- [ ] Tell safe from idempotent; know why PATCH isn't guaranteed idempotent.
- [ ] Retry a POST without duplicates using an Idempotency-Key + UNIQUE constraint.
- [ ] Pick the right 401/403 and 400/409/422, and know which codes are worth retrying.
- [ ] Share the HTTP client and always set timeouts; one slow dependency can take a whole service down.
- [ ] Explain why Postman works while the browser reports a CORS error, and why CORS doesn't replace authentication.

## Useful phrases for interviews

- "The key property here is idempotency: if the client retries after a timeout, we don't want to charge the customer twice."
- "I'd return a 409 Conflict rather than a 400, because the request is well-formed but clashes with the current state."
- "We terminate TLS at the load balancer and rely on forwarded headers to reconstruct the original scheme."
- "4xx means the client has to change the request; 5xx may be transient, so that's where retries with backoff make sense."
- "HTTP/2 removes head-of-line blocking at the HTTP layer, but TCP still has it; HTTP/3 fixes that by moving to QUIC."
- "CORS is enforced by the browser, so it protects users, not the API; we still authenticate every request on the server."
- "We create the HTTP client once and share it, so connections are reused instead of paying for a TLS handshake on every call."
- "No outbound call goes out without a timeout; otherwise one slow dependency can exhaust our thread pool."

