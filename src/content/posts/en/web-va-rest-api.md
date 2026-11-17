---
title: "Web, HTTP and REST APIs: from packets to production-grade API design"
description: "How the Internet and the web work, HTTP methods and status codes, HTTPS, REST constraints, API design conventions and the layout of a Spring Boot project."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, rest-api, pagination, api-versioning]
---

Backend developers deal with HTTP almost every day, yet many stop at "GET reads, POST creates". In a senior interview the questions sound more like this: *is it safe to retry a POST? Why is PUT idempotent while PATCH might not be? How do you cache a response? What's wrong with offset pagination?* This post starts with the foundations (the Internet, the web, HTTP), moves on to REST and API design conventions, and then digs into the production topics the slides only touch on.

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

## 3. Meet Spring Boot

### 3.1. Library vs framework

- **Library**: packaged, reusable code. You decide when and where to call it (Jackson, Guava, Apache Commons).
- **Framework**: libraries plus rules and concepts you have to follow. The core difference is **Inversion of Control**: the framework calls your code, not the other way round. You write a `@GetMapping` method and Spring decides when to invoke it. ("Don't call us, we'll call you.")

More on IoC in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

### 3.2. Spring and Spring Boot

Spring is a hugely popular Java framework (IoC container, AOP, transactions, web MVC, data access, security...). The pain with "classic" Spring was configuration: XML, declaring the DispatcherServlet and DataSource by hand, deploying a WAR to an external Tomcat, and picking library versions that happen to work together.

Spring Boot runs Spring underneath and removes that grind:

| Feature | What actually does it |
| --- | --- |
| Auto-configuration | `@AutoConfiguration` classes guarded by `@ConditionalOnClass`, `@ConditionalOnMissingBean` and friends. If a library is on the classpath and you haven't defined the bean yourself, Boot creates it |
| No more dependency conflicts | **Starters** group dependencies by purpose, and the **BOM** (`spring-boot-dependencies`) pins versions of hundreds of libraries that are tested together |
| Embedded web server | Tomcat (default), Jetty or Undertow inside an executable JAR; `java -jar app.jar` and you're running |
| Production readiness | Actuator: health checks, metrics, info |

Debugging tip: run with `--debug` to print the *condition evaluation report* and see which auto-configurations kicked in and why.

## 4. REST

### 4.1. What is an API

An **API** (Application Programming Interface) is a contract between two pieces of software: how to call it (protocol, address), what to send (input), what comes back (output) and how errors look. Everyday analogies: a TV remote (you press a button without knowing the circuitry) or a librarian (you hand over a request, they find the book in the stacks and bring it back).

### 4.2. What is REST

**REST** (Representational State Transfer) is an **architectural style** described by Roy Fielding in 2000, not a protocol or a standard. The idea: model the system as **resources** (data or functionality), each with an identifier (a URL), and let clients manipulate them by exchanging **representations** (JSON, XML...) through a small, uniform set of operations. The goals are simplicity, low overhead and scalability.

### 4.3. The six REST constraints

1. **Client-Server**: separate the UI from storage and processing so each side can evolve on its own.
2. **Stateless**: each request carries everything the server needs (token, parameters); the server keeps no client session between requests. That's what lets you add instances behind a load balancer without sticky sessions. Business state still lives in the database; "stateless" is about *conversation* state.
3. **Cacheable**: a response must say whether it can be cached and for how long, e.g. `Cache-Control: max-age=3600`.
4. **Uniform Interface**: every resource is accessed the same way: identified by a URI, manipulated through representations, with self-descriptive messages (method, content type, status) and HATEOAS (responses link to the next possible actions).
5. **Layered System**: the client can't tell whether it's talking to the origin server or to a CDN, load balancer or API gateway in between.
6. **Code on Demand** (optional, the only non-mandatory constraint): the server may send code for the client to run, such as JavaScript.

In practice most "REST" APIs stop at level 2 of the **Richardson Maturity Model** (resources + HTTP methods + status codes); very few do HATEOAS. Saying this out loud in an interview shows you understand the substance, not just the definition.

| Level | What it means |
| --- | --- |
| 0 | One endpoint, everything over POST (RPC/SOAP style) |
| 1 | Multiple resources with their own URLs |
| 2 | Proper HTTP methods and status codes |
| 3 | Hypermedia (HATEOAS) |

### 4.4. REST APIs and URL anatomy

A REST API is a concrete API that applies REST principles over HTTP: a set of endpoints (URLs) that applications use to talk to each other.

```
https://api.example.com:8443/api/v1/courses?category=java&page=0&size=20#reviews
\___/   \_____________/ \__/\_____________/ \___________________________/ \_____/
scheme      domain      port      path               query                fragment
```

- **Scheme**: the protocol, `http` or `https` on the web.
- **Domain (host)**: a name instead of an IP; DNS resolves it.
- **Port**: where the server listens; omitted means 80 (http) or 443 (https).
- **Path**: where the resource lives.
- **Query parameters**: optional extras (filtering, sorting, pagination).

:::til[The URL fragment is never sent to the server]{level=junior}
The fragment (anchor, the part after `#` in a URL) points to a part of the resource. **The fragment is never sent to the server**; the browser handles it.
:::

### 4.5. JSON

JSON is a text format for structured data (objects, arrays, strings, numbers, booleans, null), used for both storing and transferring data. Alternatives include XML, YAML and binary formats such as Protobuf or Avro. REST APIs typically use JSON for both request and response bodies, declared with `Content-Type: application/json` and `Accept: application/json`.

:::pitfall[A long id above 2^53 gets rounded in JavaScript]{level=mid}
JavaScript numbers are 64-bit doubles, so a `long` id above 2^53 gets rounded in the frontend. Serialize Snowflake-style ids as strings. For money, use `BigDecimal` or an integer amount in the smallest unit (cents), never `double`.
:::

### 4.6. URL conventions

The conventions from the slides, with the reasoning behind them:

- **Nouns, not verbs**: the HTTP method is already the verb. `POST /orders`, not `POST /createOrder`.
- **Plural nouns**: `/users`, `/users/34`. The collection and its items share one root.
- **Version it**: `/api/v1/...` (see versioning below).
- **kebab-case in paths** (the slides call it "slug-case"): `/course-categories`. URLs can be case-sensitive, so lowercase with hyphens is the safest choice.
- **snake_case in JSON bodies**: this is *the course's convention*, not a REST rule. Google and many Java shops use camelCase; Stripe and GitHub use snake_case. What matters is **consistency across the whole system**. With Jackson: `spring.jackson.property-naming-strategy=SNAKE_CASE`.

Examples:

| Action | Request |
| --- | --- |
| Create an order | `POST /order-service/v1/orders` |
| Get order 145 | `GET /order-service/v1/orders/145` |
| Update only the age of user 34 | `PATCH /user-service/v1/users/34` |
| Disable user 34 | `DELETE /user-service/v1/users/34` |
| Courses taught by teacher 7 | `GET /v1/teachers/7/courses` |
| A non-CRUD action | `POST /v1/orders/145/cancel` or `POST /v1/orders/145/cancellation` |

:::tradeoff[Soft delete with DELETE or PATCH a status]{level=mid}
Using `DELETE /users/34` to *disable* a user (a soft delete) is fine if, from the client's point of view, the resource disappears (a later GET returns 404). If disabled users must still be readable, `PATCH /users/34` with `{"status": "DISABLED"}` models it more honestly.
:::

:::pitfall[A + in a query string decodes to a space]{level=mid}
**A bug in one of the slide examples**: `?sort=+price,-name`. In a query string `+` decodes to a **space** (form-encoding rules), so the server receives `" price"`. To send a literal `+` you'd have to encode it as `%2B`. Safer options: `sort=price,-name`, `sort=price:asc,name:desc` (the slides' other example), or the Spring Data style `sort=price,asc&sort=name,desc`.
:::

### 4.7. Pagination

:::tradeoff[Offset vs cursor (keyset) pagination]{level=senior}
The slides show `page/size` and `offset/limit`. Both are **offset pagination** and translate to `LIMIT 10 OFFSET 1000` in SQL. The problems:

- The database still reads and throws away the first 1000 rows, so deep pages get slower and slower.
- Rows inserted or deleted between two calls cause items to be duplicated or skipped.

**Cursor (keyset) pagination** fixes this by remembering where the last page ended:

```sql
-- Next page after the last item with (created_at, id) = ('2026-11-01 10:00', 981)
SELECT id, title, created_at
FROM courses
WHERE (created_at, id) < ('2026-11-01 10:00', 981)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

With an index on `(created_at, id)` every page is equally fast. The trade-off is that you can't jump straight to "page 37". The response returns a `next_cursor` (often base64 of the last values) for the client to send back.

| | Offset | Cursor/keyset |
| --- | --- | --- |
| Jump to any page | Yes | No |
| Deep-page performance | Degrades | Stable |
| Stable while data changes | Duplicates/skips | Stable |
| Good fit | Small admin tables | Feeds, infinite scroll, public APIs |

Always **cap `size`** (say, 100) so a client can't pull the whole table in one request.
:::

### 4.8. Versioning

:::tradeoff[API versioning: URI, header, media type or query]{level=senior}
| Approach | Example | Pros | Cons |
| --- | --- | --- | --- |
| URI | `/api/v1/users` | Obvious, easy to route and cache | "Not pure REST": one resource, two URIs |
| Custom header | `X-API-Version: 2` | Clean URLs | Hard to test in a browser, easy to forget |
| Media type | `Accept: application/vnd.example.v2+json` | Closest to the spirit of HTTP | Complex, rarely used |
| Query | `?version=2` | Simple | Easily confused with filters |

URI versioning is the most common choice and the one the course uses. More important than *where* the version lives is the **compatibility policy**: adding fields or endpoints is compatible (clients must ignore unknown fields); renaming, removing, changing a type or changing meaning is a breaking change and needs a new version. When retiring an old version, announce it with the `Deprecation` and `Sunset` headers.
:::

:::til[Spring Framework 7 has built-in API versioning]{level=mid}
Spring Framework 7 / Spring Boot 4 add first-class versioning (`@GetMapping(version = "1.1")` plus a configurable path/header/media-type strategy); before that you rolled your own with path prefixes.
:::

### 4.9. A consistent error format

Don't let every controller invent its own error shape. **RFC 9457 Problem Details** (which replaces RFC 7807) defines an error body served as `Content-Type: application/problem+json`:

```json
{
  "type": "https://api.example.com/problems/course-full",
  "title": "Course is full",
  "status": 409,
  "detail": "Course 42 has reached its maximum of 100 students",
  "instance": "/v1/courses/42/enrollments",
  "trace_id": "a1b2c3d4"
}
```

Spring 6+ ships `ProblemDetail` and `ErrorResponseException`:

```java
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(CourseFullException.class)
    ProblemDetail handleCourseFull(CourseFullException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setTitle("Course is full");
        pd.setType(URI.create("https://api.example.com/problems/course-full"));
        return pd;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Validation failed");
        pd.setProperty("errors", ex.getFieldErrors().stream()
                .map(e -> Map.of("field", e.getField(), "message", e.getDefaultMessage()))
                .toList());
        return pd;
    }
}
```

Never put stack traces or SQL in a response; that's free reconnaissance for an attacker. Log the details server-side and return a `trace_id` to look them up.

### 4.10. Caching with HTTP headers

REST asks every response to declare whether it's cacheable. The headers to know:

- `Cache-Control: max-age=3600`: may be cached for 3600 seconds.
- `Cache-Control: no-cache`: may be stored but **must be revalidated** with the server before use. Not the same as `no-store`: **must not be stored at all** (sensitive data).
- `private` (browser only) vs `public` (CDNs and proxies too). Anything user-specific must be `private` or `no-store`.
- **ETag + If-None-Match**: the server sends `ETag: "v7"`. Next time the client sends `If-None-Match: "v7"`; if nothing changed, the server answers `304 Not Modified` with no body, saving bandwidth.
- **ETag + If-Match** for writes: the client sends a `PUT` with `If-Match: "v7"`; if someone else has already moved it to v8, the server answers `412 Precondition Failed`. That's **optimistic locking over HTTP**, and it maps neatly onto JPA's `@Version` (see [ORM and JPA](/en/posts/orm-va-jpa)).

```java
@GetMapping("/v1/courses/{id}")
ResponseEntity<CourseResponse> get(@PathVariable long id) {
    CourseResponse course = courseService.get(id);
    return ResponseEntity.ok()
            .eTag(String.valueOf(course.version()))
            .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
            .body(course);
}
```

:::pitfall[ShallowEtagHeaderFilter doesn't save CPU or database work]{level=senior}
Spring also has `ShallowEtagHeaderFilter`, which derives the ETag from a hash of the body. It saves bandwidth but **not** CPU or database work, because the server still builds the whole response before hashing it.
:::

## 5. REST vs SOAP, gRPC and GraphQL

The lesson folder mentions SOAP, so here's how the common API styles compare:

| | REST | SOAP | gRPC | GraphQL |
| --- | --- | --- | --- | --- |
| What it is | Architectural style over HTTP | XML messaging protocol with strict standards (WSDL, WS-Security) | RPC over HTTP/2 with Protobuf | Query language, single endpoint |
| Format | JSON (usually) | XML | Binary (Protobuf) | JSON |
| Contract | OpenAPI (optional) | WSDL (required) | `.proto` files (required), code generation | Typed schema (required) |
| Performance | Good | Heavy (verbose XML) | Excellent, bidirectional streaming | Good, but complex queries can be expensive |
| HTTP caching | Easy (GET + URL) | Hard (everything is POST) | Hard | Hard (usually POST to one endpoint) |
| Callable from a browser | Yes | Yes, but clunky | Needs gRPC-Web/a proxy | Yes |
| Strengths | Simple, ubiquitous, great tooling | Enterprise and banking integrations, legacy systems | Internal service-to-service calls, low latency | Clients pick fields, fetch many resources at once, no over/under-fetching |
| Weaknesses | Over-fetching, many round trips | Complex, heavyweight | Hard to eyeball-debug, needs HTTP/2 | N+1 in resolvers, hard to rate-limit and cache, query depth/complexity attacks |

:::tradeoff[When to pick REST, gRPC, GraphQL or SOAP]{level=senior}
A practical rule of thumb: **REST for public APIs and frontends**, **gRPC for performance-sensitive internal services**, **GraphQL when many client types need different shapes of data** (often as a Backend-for-Frontend), **SOAP when you have to integrate with something that already speaks it**.
:::

## 6. Spring Boot project structure

### 6.1. Layers

```mermaid
flowchart LR
  C[Client] -->|HTTP + JSON| CT[Controller]
  CT -->|DTO| SV[Service]
  SV -->|Entity| RP[Repository]
  RP -->|SQL| DB[(Database)]
```

- **Controller**: receives requests, maps endpoints, validates input, calls the service and turns the result into a response. No business logic.
- **DTO** (Data Transfer Object): carries data between layers and to the outside world. Don't return entities directly: you'd leak sensitive fields (password hashes), hit lazy-loading errors and infinite loops when serializing bidirectional relationships, and couple your API to your database schema. Java 17+ `record`s make DTOs very compact.
- **Service**: business logic, transaction boundaries (`@Transactional`), calls to repositories.
- **Repository**: queries and data manipulation.
- **Entity**: a class mapped to a database table.

### 6.2. Supporting packages

| Package | What goes in it |
| --- | --- |
| `model` | Domain classes that are neither entities nor DTOs: calculation results, input objects for services |
| `util` | Stateless helpers (dates, strings...) |
| `constant` | Enums and constants |
| `exception` | Custom exceptions and a `@RestControllerAdvice` for central error handling |
| `config` | `@Configuration` classes and beans that belong to no layer (Jackson, CORS, security, HTTP clients) |
| `filter` | Servlet filters: request logging, trace ids, authentication |

:::tradeoff[Package-by-layer vs package-by-feature]{level=mid}
That's **package-by-layer**. As a project grows, many teams move to **package-by-feature**: `course/`, `enrollment/`, `payment/`, each with its own controller, service and repository. Related code stays together and `package-private` can hide internals. You can enforce layer rules (a controller must not call a repository directly) with ArchUnit or Spring Modulith instead of relying on code review.
:::

## Exercises

All the exercises in these two lessons revolve around the course's pet project: an **online course (e-learning) platform** with teachers, courses, students and enrollments. The full requirements and the end-to-end solution live in [Hands-on pet project](/en/posts/pet-project-thuc-hanh). Below are my solutions to each exercise.

### Exercise 1: Bootstrap a Spring Boot project with a "hello" API

**Task (paraphrased):** create a Spring Boot project for the pet project, push it to Git, and add an endpoint that returns a welcome string for the online-course project.

Generate the project with Spring Initializr (Java 21, Spring Web):

```bash
curl https://start.spring.io/starter.zip \
  -d type=maven-project -d javaVersion=21 \
  -d groupId=com.vinhnq -d artifactId=elearning \
  -d dependencies=web,validation,actuator \
  -o elearning.zip && unzip elearning.zip -d elearning
```

```java
package com.vinhnq.elearning.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HelloController {

    @GetMapping("/hello")
    public String hello() {
        return "Hello from the e-learning project";
    }
}
```

```bash
./mvnw spring-boot:run
curl -i http://localhost:8080/api/v1/hello

git init && git add . && git commit -m "Bootstrap the e-learning service"
git remote add origin git@github.com:<user>/elearning.git
git push -u origin main
```

Why it works: `@RestController` is `@Controller` + `@ResponseBody`, so the return value is written straight into the response body (a String as `text/plain`, an object as JSON via Jackson). Check that `.gitignore` excludes `target/` and any config file holding passwords.

### Exercise 2: Define every URL of the pet project and echo the input

**Task (paraphrased):** based on the pet project's features, define all the REST endpoints. No real logic yet: each endpoint simply returns the body or parameters it received, or `null` if there are none. The point is to lock down the API contract before writing business code.

Endpoints for the course resource (teachers, students and enrollments follow the same pattern):

| Feature | Endpoint |
| --- | --- |
| Search, filter and page courses | `GET /api/v1/courses?keyword=&category_id=&page=0&size=20&sort=created_at:desc` |
| Course details | `GET /api/v1/courses/{course_id}` |
| Create a course | `POST /api/v1/courses` |
| Full update | `PUT /api/v1/courses/{course_id}` |
| Partial update | `PATCH /api/v1/courses/{course_id}` |
| Delete | `DELETE /api/v1/courses/{course_id}` |
| Courses of a teacher | `GET /api/v1/teachers/{teacher_id}/courses` |
| Enroll a student | `POST /api/v1/courses/{course_id}/enrollments` |

```java
public record CourseRequest(
        @NotBlank String title,
        String description,
        @NotNull @PositiveOrZero BigDecimal price,
        @NotNull Long teacherId) {}

public record CourseSearchParams(String keyword, Long categoryId,
                                 Integer page, Integer size, String sort) {}

@RestController
@RequestMapping("/api/v1/courses")
public class CourseController {

    @GetMapping
    public CourseSearchParams search(CourseSearchParams params) {
        return params; // Spring binds query parameters into the record
    }

    @GetMapping("/{courseId}")
    public Map<String, Object> detail(@PathVariable long courseId) {
        return Map.of("course_id", courseId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CourseRequest create(@Valid @RequestBody CourseRequest body) {
        return body;
    }

    @PutMapping("/{courseId}")
    public CourseRequest replace(@PathVariable long courseId, @Valid @RequestBody CourseRequest body) {
        return body;
    }

    @PatchMapping("/{courseId}")
    public Map<String, Object> patch(@PathVariable long courseId, @RequestBody Map<String, Object> changes) {
        return changes;
    }

    @DeleteMapping("/{courseId}")
    public Object delete(@PathVariable long courseId) {
        return null; // no body: Spring sends an empty 200; the real version should return 204
    }
}
```

:::pitfall[Jackson's naming strategy doesn't apply to query parameters]{level=mid}
With `spring.jackson.property-naming-strategy=SNAKE_CASE`, the `teacherId` field appears as `teacher_id` in JSON. Note that query parameters don't go through Jackson, so `category_id` in the URL won't map to `categoryId` automatically; either use camelCase query names or declare `@RequestParam("category_id")`. For PATCH, accept a `Map` or `JsonNode` so you can tell "field not sent" from "field sent as `null`", which a record can't express.
:::

### Exercise 3: Push an empty folder structure with `.gitkeep`

**Task (paraphrased):** create the project's packages up front (controller, dto, service, repository, entity, config...) and push them to Git even though they contain no code yet.

:::til[.gitkeep is a convention, not a Git feature]{level=junior}
Git tracks **files**, not directories, so empty folders never get committed. `.gitkeep` is just an empty file by convention (not a Git feature) that keeps the folder alive.
:::

```bash
BASE=src/main/java/com/vinhnq/elearning
for p in controller dto service repository entity model util constant exception config filter; do
  mkdir -p "$BASE/$p" && touch "$BASE/$p/.gitkeep"
done
git add . && git commit -m "Add the package skeleton" && git push
```

Delete the `.gitkeep` once a package has real Java files in it.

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

:::interview[Why shouldn't you return entities directly from an API?]{level=junior}

You leak sensitive fields, you hit lazy-loading errors or infinite recursion when Jackson serializes bidirectional relationships, and every database schema change becomes a breaking API change. DTOs decouple the API contract from the persistence model.
:::

### Mid

:::interview[What do safe and idempotent mean? Give examples.]{level=mid}

Safe: doesn't change server state (GET, HEAD, OPTIONS). Idempotent: calling it once or many times leaves the same final state (all safe methods plus PUT and DELETE). POST is not idempotent. Responses may differ (a second DELETE returns 404) and the method is still idempotent, because we judge by server state.
:::

:::interview[How can a client retry a "create order" POST without creating duplicates?]{level=mid}

Use an Idempotency-Key: the client generates a UUID per operation and sends it as a header. The server stores the key and the result in the same transaction that creates the order, with a unique constraint on the key to block concurrent duplicates. When the key shows up again, it returns the stored result. Keys expire after a while (say 24 hours).
:::

:::interview[What does "stateless" mean in REST? Is an app with a database still stateless?]{level=mid}

Stateless refers to conversation state: the server keeps no client session between requests, and each request carries everything needed (a JWT, for example). Business state still lives in the database. The payoff is easy horizontal scaling: any instance can handle any request, no sticky sessions required.
:::

:::interview[What's wrong with offset pagination, and what's the alternative?]{level=mid}

`OFFSET n` forces the database to read and discard n rows, so deep pages are slow, and data changing between calls causes duplicates or gaps. Keyset (cursor) pagination filters on the last values of the previous page (`WHERE (created_at, id) < (?, ?)`) with a matching index. Performance is stable, but you can't jump to an arbitrary page.
:::

:::interview[How do no-cache and no-store differ? What is an ETag for?]{level=mid}

`no-cache` allows storing but requires revalidation with the server before each use; `no-store` forbids storing at all. An ETag is a version tag for a representation: with `If-None-Match` the server can answer 304 when nothing changed, and with `If-Match` it provides optimistic concurrency control (412 if someone else changed it first).
:::

### Senior

:::interview[How would you version an API and manage breaking changes?]{level=senior}

I default to URI versioning (`/v1`) because it's obvious and easy to route and cache. The policy matters more: additive changes (new fields or endpoints) don't bump the version and clients must ignore unknown fields; renaming, removing, retyping or changing meaning is breaking and needs a new version. Run both versions side by side for a while, announce retirement with `Deprecation`/`Sunset` headers, and watch traffic on the old version before switching it off. Contract tests in CI (OpenAPI diff, consumer-driven contracts) catch breaking changes early.
:::

:::interview[When would you choose gRPC or GraphQL over REST?]{level=senior}

gRPC for internal service-to-service calls that need low latency, small payloads, strict contracts and streaming; the cost is harder debugging and no direct browser calls. GraphQL when many client types need different data shapes and you want fewer round trips; the cost is weak HTTP caching, the need to fight N+1 in resolvers (DataLoader) and limits on query depth and complexity. REST stays the default for public APIs: simple, cache-friendly, great tooling.
:::

:::interview[What changes for the application when TLS is terminated at the load balancer?]{level=senior}

The app receives plain HTTP, so it must rely on `X-Forwarded-Proto/For/Host` (or `Forwarded`) to know the original scheme and client IP and to build correct redirects and links, and it should only trust those headers from known proxies. The LB-to-app hop is unencrypted, so for sensitive data or compliance you re-encrypt or use mTLS in a service mesh. Certificate rotation is centralised at the LB.
:::

:::interview[How would you design the error format for a system of many services?]{level=senior}

Pick one standard, such as RFC 9457 Problem Details: `type` (a stable URI identifying the error kind that clients can switch on), `title`, `status`, `detail`, `instance`, plus extensions like `errors` for validation and a `trace_id` to find the logs. Status codes must carry the right semantics so retries and monitoring work. Never expose stack traces, SQL or internal class names. Ship it as a shared library or enforce it at the API gateway so every service is consistent.
:::

:::interview[A heavily used GET endpoint is slow. How do you approach it?]{level=senior}

Measure first (APM, slow query log). Then: fix queries and indexes, remove N+1; add HTTP caching (`Cache-Control`, ETag/304, a CDN for public data); add an application cache (Caffeine, Redis) with a clear invalidation strategy; shrink payloads (pagination, field selection, gzip/br); use HTTP/2 and keep-alive. Protect the system with rate limits and timeouts. Every cache layer must answer "how stale is acceptable?".
:::

## Useful phrases for interviews

- "The key property here is idempotency: if the client retries after a timeout, we don't want to charge the customer twice."
- "I'd return a 409 Conflict rather than a 400, because the request is well-formed but clashes with the current state."
- "Strictly speaking, most APIs we call RESTful are level 2 on the Richardson model; we rarely use hypermedia."
- "We terminate TLS at the load balancer and rely on forwarded headers to reconstruct the original scheme."
- "Offset pagination falls apart on deep pages, so for the feed we switched to keyset pagination."
- "Adding an optional field is backward compatible; renaming one is a breaking change, so that would go into v2."
- "We standardised on Problem Details so every service returns errors in the same shape."
- "The trade-off with GraphQL is that you give up simple HTTP caching in exchange for flexible queries."

## Summary

- Machines on the Internet are identified by IP addresses; DNS maps names to IPs; TCP, TLS and HTTP stack on top of each other to deliver a request.
- The traditional web returns HTML/CSS/JS; the Web API model returns JSON data to many kinds of clients.
- Understanding HTTP semantics (safe, idempotent, status codes) matters more than memorising the list of methods.
- REST is an architectural style with six constraints; good API design also needs consistent versioning, pagination, error format and caching.
- Spring Boot = Spring + auto-configuration + starters/BOM + an embedded server.

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
