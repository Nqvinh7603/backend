---
title: "Designing REST APIs that don't break clients: URLs, pagination, versioning, errors, caching and Spring Boot structure"
description: "An API is a contract with clients you don't control. The six REST constraints, URL conventions, offset vs cursor, a compatibility policy and versioning (built into Spring Framework 7), RFC 9457 errors, ETags, choosing REST, gRPC or GraphQL, layering a Spring Boot project, and how to review an AI-generated API."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [rest-api, pagination, api-versioning, problem-details, http-caching, layered-architecture]
---

> **Web and REST APIs** series: [1. The web and HTTP](/en/posts/web-va-rest-api) · **2. REST API design and Spring Boot**

:::summary
```mermaid
flowchart LR
  S["Server deploys a new version"] --> H{"Contract<br/>kept?"}
  H -->|"Field added"| OK["Old app still works"]
  H -->|"Renamed, retyped"| X["Old app breaks"]
  X --> V["New version<br/>+ Deprecation, Sunset"]
```

- An API is a contract with clients you don't control: old mobile apps, partners; they don't deploy with you.
- URLs are plural nouns, the method is the verb; expose only DTOs, never entities.
- Offset is slow on deep pages and repeats items when data changes; a cursor is stable but can't jump to a page.
- A compatibility policy matters more than where the version goes: renaming, removing or retyping is breaking.
- Errors follow RFC 9457 Problem Details; ETag + `If-Match` is optimistic locking over HTTP.

**Read on if:** you're about to open an API to mobile apps or partners, or have crashed an old app by "just changing one field".
:::

::::sheet
### Spring Boot and REST
Spring Boot = Spring + **auto-configuration** + starters/BOM + an embedded server, run with `java -jar`. **REST** is an architectural style: resources have URLs, exchanged as JSON over standard HTTP methods.

- Every default can be overridden
- Six REST constraints, including stateless
- Most APIs only reach Richardson level 2
- Almost nobody does HATEOAS

### URL conventions
HTTP methods are already verbs, so URLs are **plural nouns**, kebab-case, versioned. JSON naming only has to be **consistent**.

| Action | Request |
| --- | --- |
| Create an order | `POST /v1/orders` |
| Partial update | `PATCH /v1/users/34` |
| Not CRUD | `POST /v1/orders/145/cancel` |

### Offset or cursor
`LIMIT 10 OFFSET 1000` still reads and drops 1000 rows, and repeats or skips items when data changes. A **cursor (keyset)** remembers where the last page ended.

```sql
SELECT id, title, created_at FROM courses
WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

### Versioning and one error format
Where the version goes matters less than the **compatibility policy**. Errors follow **RFC 9457 Problem Details**, with a `trace_id` and no stack trace.

| Change | Kind |
| --- | --- |
| Add a field or endpoint | Compatible |
| Rename, remove, change type | Breaking, needs a new version |
| Retire the old version | Announce via `Deprecation`, `Sunset` |

### Caching and ETags
`no-cache` may store but must revalidate with the server; `no-store` never stores. An **ETag** is the response's version number.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET with If-None-Match v7
  S-->>C: 304 Not Modified, no body
  C->>S: PUT with If-Match v7
  S-->>C: 412 if it is now v8
```

### Layers and DTOs
Split controller → service → repository, one job per layer, and expose only **DTOs**. In a large project, consider packaging by feature.

```mermaid
flowchart TD
  C["Controller: takes DTOs"] --> S["Service: business logic"]
  S --> R["Repository: entities"]
```

### Remember
- URLs: plural nouns, kebab-case, with `/v1`.
- Cursors are stable but can't jump straight to page 37.
- Always cap the maximum `size`, e.g. 100.
- `If-Match` is optimistic locking over HTTP.
### Interview points
- Why not return entities from the API? → Leaks fields, lazy loading, DB schema becomes contract.
- What's wrong with offset pagination? → Deep pages slow, items repeat or skip.
- When pick gRPC over REST? → Internal services that need speed.
### Common mistakes
- `?sort=+price`: the `+` decodes to a space.
- Long ids above 2^53 get rounded in JavaScript.
- Thinking `ShallowEtagHeaderFilter` saves CPU or database queries.
::::

::::lab
**Task:** Write the three APIs the MiniWallet starter still answers with `501` (Phase 1, `wallet-service`): open an account, read the balance, history with cursor pagination; errors as ProblemDetail per `docs/api.md`.

**Write yourself:** `AccountService`, `AccountController`, the `ACCOUNT_NOT_FOUND` handler, tests in `ApiContractTest` · **Agent may help with:** repository methods, test data.

1. Write `POST /accounts` returning `201`, `Location` and the body; add `GET /accounts/{id}` for `Location` to point at.
2. Write `GET /accounts/{id}/balance`; an unknown account throws a domain exception that the handler turns into `404` with `code: ACCOUNT_NOT_FOUND`.
3. Write the history: fetch `limit + 1` rows with `id < before`; when there is a next page, return `Link: <…?before=…>; rel="next"`.
4. Replace the three `…IsWaitingForLab3` tests for open, balance and history with behaviour tests; leave the transfer test alone.
5. Run the tests, print status, `Location`, body when opening an account and when reading the balance of account 99.

### What you should see
```text
201 CREATED Location: http://localhost:51475/accounts/1 {"id":1,"owner":"An","balance":1000.00}
404 NOT_FOUND application/problem+json {"detail":"account 99 does not exist","instance":"/accounts/99/balance","status":404,"title":"Not Found","code":"ACCOUNT_NOT_FOUND"}
cursor  page1=[5, 4] page2=[3, 2]  next=/accounts/1/transactions?limit=2&before=7
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.291 s -- in miniwallet.service.ApiContractTest
```

### Break it
Switch to `offset`: fetch page 1 (`limit=2&offset=0`), insert a transfer, fetch page 2 (`offset=2`). I got `page1=[5, 4] page2=[4, 3]`: transfer 4 shows up twice. The cursor `before=7` still gives `[3, 2]`.

### Questions the agent asks you
- Why is the cursor an id and not `createdAt`?
- What does an offset cost on page 1000, even with an index?
- What breaks if you return `200` with `{"error": ...}`?
::::

## 1. The real problem

The team changes `price` from the number `250000` to the object `{"amount": 250000, "currency": "VND"}` to make it "cleaner", and deploys. 30% of users are still on an old mobile build; it fails to parse and crashes on the cart screen. The same week, a partner reports that page 2 of the order list repeats orders from page 1.

## 2. Why APIs are hard to change

**Key idea:** the server changes in one deploy, clients don't; every decision about URLs, data types, pagination and errors is a commitment that lives for years.

```mermaid
sequenceDiagram
  participant A as Old mobile build
  participant N as New build
  participant S as API (new version deployed)
  N->>S: GET /v1/cart
  S-->>N: price is an object, parsed fine
  A->>S: GET /v1/cart
  S-->>A: price is an object
  Note over A: The app expects a number: crash
```

| Decision | Cost if wrong |
| --- | --- |
| Returning entities instead of DTOs | sensitive fields leak, the DB schema becomes the contract |
| Offset pagination for a feed | slow deep pages, duplicated or skipped items |
| No compatibility policy | every field change breaks an old app |
| Errors in a different shape everywhere, or 200 | the client can't tell "fix the request" from "retry" |
| `long` ids as JSON numbers | JavaScript rounds ids above 2^53 |

This isn't specific to REST: gRPC (changing field numbers in a `.proto`), GraphQL (removing a field from the schema) and Kafka events (changing a message schema) share the same compatibility problem.

## 3. Mental model

**Key idea:** design for the oldest client still running; the default is to add, not to change.

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Cursor (keyset) pagination | feeds, infinite scroll, public APIs, large tables | small admin tables that need to jump to page 37 |
| URI versioning (`/v1`) | public APIs that need easy routing and caching | compatible changes (adding a field): no new version needed |
| ETag + `If-Match` | several people edit the same resource | write-once resources |
| `ShallowEtagHeaderFilter` | saving bandwidth | reducing CPU or database work |
| gRPC | internal services, low latency, streaming | browsers calling directly |
| GraphQL | many client types needing different data | you need simple HTTP caching, small team |
| Package by feature | large projects, many domains | a small service with a few endpoints |

## 4. In Java

**Key idea:** the controller takes and returns DTOs (`record`s), the service owns business logic and transactions, and errors funnel into one `@RestControllerAdvice` that returns `ProblemDetail`.

```java
public record CourseResponse(String id, String title, long version) {}   // string id: safe for JS

@RestController
@RequestMapping("/v1/courses")
class CourseController {
    private final CourseService courses;
    CourseController(CourseService courses) { this.courses = courses; }

    @PostMapping
    ResponseEntity<CourseResponse> create(@Valid @RequestBody CreateCourseRequest req) {
        CourseResponse c = courses.create(req);
        return ResponseEntity.created(URI.create("/v1/courses/" + c.id())).body(c);   // 201 + Location
    }
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(CourseFullException.class)
    ProblemDetail courseFull(CourseFullException ex) {                      // application/problem+json
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setType(URI.create("https://api.example.com/problems/course-full"));
        return pd;
    }
}
```

Spring Framework 7 (Spring Boot 4) has built-in API versioning: `@GetMapping(version = "1.1")`. Other languages: Go usually pairs `chi` or `net/http` with separate response structs; NestJS uses DTO classes and exception filters; ASP.NET Core ships `ProblemDetails`.

::::deep[Meet Spring Boot: library vs framework and what Boot adds]
Spring Boot runs Spring underneath, configures itself from the classpath, pins versions and embeds a web server.

You call a **library** (Jackson, Guava, Apache Commons); a **framework** calls your code (**Inversion of Control**): write a `@GetMapping` and Spring decides when to invoke it. See [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

"Classic" Spring meant XML, declaring the DispatcherServlet and DataSource by hand, deploying a WAR to an external Tomcat, and picking library versions that work together. Boot adds auto-configuration, starters/BOM pinning versions, an embedded server (`java -jar app.jar`), Actuator.

| Feature | What actually does it |
| --- | --- |
| Auto-configuration | `@AutoConfiguration` classes guarded by `@ConditionalOnClass`, `@ConditionalOnMissingBean` and friends. If a library is on the classpath and you haven't defined the bean yourself, Boot creates it |
| No more dependency conflicts | **Starters** group dependencies by purpose, and the **BOM** (Bill of Materials, `spring-boot-dependencies`) pins versions of hundreds of libraries that are tested together |
| Embedded web server | Tomcat (default) or Jetty inside an executable JAR. Undertow was supported up to Spring Boot 3; Spring Boot 4 dropped it because Undertow does not support Servlet 6.1 yet |
| Production readiness | Actuator: health checks, metrics, info |

Debugging tip: run with `--debug` to print the *condition evaluation report* and see which auto-configurations kicked in and why. How auto-configuration is discovered and switched on, plus the startup lifecycle: [Spring Boot from the inside](/en/posts/spring-boot-auto-configuration-va-vong-doi).

- A library is packaged, reusable code you decide when to call. A framework is libraries plus rules you have to follow; the core difference is IoC ("Don't call us, we'll call you").
::::

::::deep[REST: APIs, the six constraints, statelessness and Richardson]
REST isn't a protocol: resources have URLs, and clients exchange representations (JSON) through standard HTTP methods. An **API** is a contract between two pieces of software: how to call it, what to send, what comes back, how errors look. **REST** is an architectural style described by Roy Fielding in 2000.

The six constraints: **Client-Server**, **Stateless** (each request carries everything needed), **Cacheable**, **Uniform Interface**, **Layered System**, and **Code on Demand** (the only optional one).

Most "REST" APIs stop at level 2 of the **Richardson Maturity Model** (proper methods and status codes); very few do HATEOAS.

- An API is like a TV remote: you press a button without knowing the circuitry. REST (Representational State Transfer) models the system as **resources** (data or functionality), each identified by a URL; clients exchange **representations** (JSON, XML...) through a small, uniform set of operations. The goals: simplicity, low overhead, scalability.
- Client-Server: separate the UI from storage and processing so each side evolves on its own. Stateless: token and parameters travel in the request, the server keeps no client session between requests, so you can add instances behind a load balancer without sticky sessions (pinning a client to one instance). Cacheable: a response says whether it can be cached and for how long, e.g. `Cache-Control: max-age=3600`. Uniform Interface: every resource is accessed the same way, identified by a URI, manipulated through representations; self-descriptive messages carry method, content type, status; HATEOAS means responses link to the next possible actions. Layered System: the client can't tell whether it's talking to the origin server or to a CDN, load balancer or API gateway. Code on Demand: the server may send code for the client to run, such as JavaScript.
- "Stateless" is about *conversation* state; business state still lives in the database. It doesn't force JWTs: sessions in Redis scale horizontally too. The comparison and JWT pitfalls (revocation, refresh tokens) are in [Authentication: session cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt). Say the level-2 point out loud in an interview.

| Level | What it means |
| --- | --- |
| 0 | One endpoint, everything over POST (RPC/SOAP style) |
| 1 | Multiple resources with their own URLs |
| 2 | Proper HTTP methods and status codes |
| 3 | Hypermedia (HATEOAS) |
::::

::::deep[URL anatomy and JSON: fragments, dates, large ids]
```
https://api.example.com:8443/api/v1/courses?category=java&page=0&size=20#reviews
\___/   \_____________/ \__/\_____________/ \___________________________/ \_____/
scheme      domain      port      path               query                fragment
```

:::til[The URL fragment is never sent to the server]{level=junior}
The part after `#` points to a part of the resource; the browser handles it and **never sends it to the server**.
:::

Instants are RFC 3339 strings in UTC, plain dates are `"2023-10-01"`.

:::pitfall[A long id above 2^53 gets rounded in JavaScript]{level=mid}
JavaScript numbers are 64-bit doubles: serialize Snowflake-style `long` ids as strings. For money, use `BigDecimal` or an integer amount in the smallest unit, never `double`.
:::

- A REST API is a set of endpoints (URLs) that applies REST over HTTP. The scheme is `http` or `https`; the domain (host) is a name instead of an IP, resolved by DNS; an omitted port means 80 (http) or 443 (https); the path is where the resource lives; query parameters are optional extras (filtering, sorting, pagination).
- JSON is a text format for objects, arrays, strings, numbers, booleans, null. Alternatives: XML, YAML, or binary formats such as Protobuf and Avro. REST APIs declare JSON with `Content-Type: application/json` and `Accept: application/json`. Money in cents.
- Dates: e.g. `"2023-09-25T09:20:52.342Z"`; never let Jackson turn a `LocalDate` into the array `[2023,10,1]`. Real Jackson output for each configuration, plus the traps when reading an `OffsetDateTime`, is in [Storing dates and times in PostgreSQL, MySQL and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).
::::

::::deep[URL conventions, soft delete and two common bugs in sort examples]
Plural nouns (`POST /orders`, not `POST /createOrder`; `/users/34`), a `/api/v1/...`, kebab-case in paths (`/course-categories`), consistent JSON naming (this post uses snake_case). A non-CRUD action becomes a sub-resource: `POST /v1/orders/145/cancel`. For sorting, use `sort=price,-name`, not `+price`.

:::tradeoff[Soft delete with DELETE or PATCH a status]{level=mid}
`DELETE /users/34` if the resource "disappears" for the client (a later GET returns 404); if disabled users must stay readable, `PATCH /users/34` with `{"status": "DISABLED"}`.
:::

- The HTTP method is already the verb. The collection and its items share one root (`/users`). kebab-case is also called "slug-case"; URLs can be case-sensitive, so lowercase with hyphens is safest.
- snake_case in JSON bodies is *this post's convention*, not a REST rule. Google and many Java shops use camelCase; Stripe and GitHub use snake_case. Jackson: `spring.jackson.property-naming-strategy=SNAKE_CASE`.

| Action | Request |
| --- | --- |
| Create an order | `POST /order-service/v1/orders` |
| Get order 145 | `GET /order-service/v1/orders/145` |
| Update only the age of user 34 | `PATCH /user-service/v1/users/34` |
| Disable user 34 | `DELETE /user-service/v1/users/34` |
| Courses taught by teacher 7 | `GET /v1/teachers/7/courses` |
| A non-CRUD action | `POST /v1/orders/145/cancel` or `POST /v1/orders/145/cancellation` |

:::pitfall[A + in a query string decodes to a space]{level=mid}
**A common bug in sort examples**: `?sort=+price,-name`. In a query string `+` decodes to a **space** (form-encoding rules), so the server receives `" price"`. A literal `+` has to be encoded as `%2B`. Safer: `sort=price,-name`, `sort=price:asc,name:desc`, or the Spring Data style `sort=price,asc&sort=name,desc`.

A second bug: `/users?sort=+price,-name?offset=0&limit=10` contains **two `?`**. Only the first starts the query string; later parameters are joined with `&` (`?sort=price,-name&offset=0&limit=10`). Otherwise the server gets `sort` = `" price,-name?offset=0"` and no `offset` at all.
:::
::::

::::deep[Pagination: offset or cursor, keyset SQL]
:::tradeoff[Offset vs cursor (keyset) pagination]{level=senior}
| | Offset (`LIMIT 10 OFFSET 1000`) | Cursor/keyset |
| --- | --- | --- |
| Jump to any page | Yes | No |
| Deep-page performance | Degrades | Stable |
| Stable while data changes | Duplicates/skips | Stable |
| Good fit | Small admin tables | Feeds, infinite scroll, public APIs |

```sql
-- Next page after the last item with (created_at, id) = ('2026-11-01 10:00', 981)
SELECT id, title, created_at
FROM courses
WHERE (created_at, id) < ('2026-11-01 10:00', 981)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Always **cap `size`** (say, 100).
:::

- `page/size` and `offset/limit` are both **offset pagination**: the database still reads and throws away the first 1000 rows; rows inserted or deleted between two calls cause items to be duplicated or skipped.
- A cursor remembers where the previous page ended. With an index on `(created_at, id)` every page is equally fast. The response returns a `next_cursor` (often base64 of the last values) for the client to send back. Capping `size` stops a client pulling the whole table.
- [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) takes this further at scale: the conditions a cursor needs to be correct and tamper-proof, the deferred join for when you must use `OFFSET`, whitelisting sort fields, and a strict definition of safe and idempotent for each method.
::::

::::deep[Versioning: four approaches, a compatibility policy, Spring Framework 7]
:::tradeoff[API versioning: URI, header, media type or query]{level=senior}
URI (`/api/v1/users`) is the most common: obvious, easy to route and cache. The **compatibility policy** matters more: adding fields/endpoints is compatible; renaming, removing, retyping or changing meaning is breaking; retire versions with the `Deprecation` and `Sunset` headers.
:::

:::til[Spring Framework 7 has built-in API versioning]{level=mid}
Spring Framework 7 / Spring Boot 4 add first-class versioning (`@GetMapping(version = "1.1")` plus a path/header/query/media-type strategy). An unsupported version returns 400; `StandardApiVersionDeprecationHandler` can send the `Deprecation`, `Sunset` and `Link` headers. Before that you rolled your own with path prefixes.
:::

| Approach | Example | Pros | Cons |
| --- | --- | --- | --- |
| URI | `/api/v1/users` | Obvious, easy to route and cache | "Not pure REST": one resource, two URIs |
| Custom header | `X-API-Version: 2` | Clean URLs | Hard to test in a browser, easy to forget |
| Media type | `Accept: application/vnd.example.v2+json` | Closest to the spirit of HTTP | Complex, rarely used |
| Query | `?version=2` | Simple | Easily confused with filters |

URI versioning is the one this post uses. Adding fields means clients must ignore unknown fields; a breaking change needs a new version. The `Deprecation` header was standardised in RFC 9745 (March 2025), `Sunset` in RFC 8594.
::::

::::deep[A consistent error format: RFC 9457 Problem Details]
**RFC 9457 Problem Details** (which replaces RFC 7807), served as `Content-Type: application/problem+json`:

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

Log the details server-side; the response only carries a `trace_id`.
 Never put stack traces or SQL in a response. Don't let every controller invent its own error shape. Spring 6+ ships `ProblemDetail` and `ErrorResponseException`. Stack traces or SQL in a response are free reconnaissance for an attacker.
::::

::::deep[Caching with HTTP headers and ETags]
| Header | Meaning |
| --- | --- |
| `no-cache` / `no-store` | May be stored but **must be revalidated** / **must not be stored** |
| `private` / `public` | Browser only / CDNs too |
| ETag + `If-None-Match` | Unchanged means `304 Not Modified` |
| ETag + `If-Match` on writes | Changed by someone else means `412 Precondition Failed`: **optimistic locking over HTTP** |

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
It hashes the body after the response is fully built: it saves bandwidth, **not** CPU or database work.
:::

- Anything user-specific must be `private` or `no-store`. `Cache-Control: max-age=3600`: may be cached for 3600 seconds. `no-store` is for sensitive data. `public` means CDNs and proxies too.
- An ETag is a "version number" for a response: the server sends `ETag: "v7"`, next time the client sends `If-None-Match: "v7"`; unchanged means 304 with no body.
- On writes: the client sends a `PUT` with `If-Match: "v7"`; if someone already moved it to v8, it's 412. It maps onto JPA's `@Version` (see [ORM and JPA](/en/posts/orm-va-jpa)).
- Spring's `ShallowEtagHeaderFilter` derives the ETag from a hash of the body.
::::

::::deep[REST vs SOAP, gRPC and GraphQL]
REST for public APIs and frontends; gRPC for internal services that need speed; GraphQL when many client types need different data; SOAP when you're forced to integrate with a legacy system.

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
SOAP is heavy and hard to cache because everything is POST; gRPC (HTTP/2 + Protobuf) needs gRPC-Web or a proxy for browsers; GraphQL avoids over/under-fetching (getting too much or too little data) but is hard to cache, prone to N+1 in resolvers, and often used as a Backend-for-Frontend.
:::
::::

::::deep[Spring Boot project structure: layers, supporting packages, by feature]
Controller → service → repository, one job per layer, expose only DTOs.

```mermaid
flowchart LR
  C[Client] -->|HTTP + JSON| CT[Controller]
  CT -->|DTO| SV[Service]
  SV -->|Entity| RP[Repository]
  RP -->|SQL| DB[(Database)]
```

DTOs (Java 17+ `record`s) are the only thing that leaves; the service holds `@Transactional`. Don't return entities: you'd leak sensitive fields (password hashes), hit lazy-loading errors and infinite loops when serializing bidirectional relationships, and tie the API to the database schema.

| Part | Job |
| --- | --- |
| Controller | Receives requests, validates input, calls the service, returns the response; no business logic |
| DTO | Carries data between layers and to the outside world |
| Service | Business logic, transaction boundaries |
| Repository | Queries and data manipulation |
| Entity | A class mapped to a table |

Besides the main layers there are `model`, `util`, `constant`, `exception`, `config` and `filter`.

| Package | What goes in it |
| --- | --- |
| `model` | Domain classes that are neither entities nor DTOs: calculation results, input objects for services |
| `util` | Stateless helpers (dates, strings...) |
| `constant` | Enums and constants |
| `exception` | Custom exceptions and a `@RestControllerAdvice` for central error handling |
| `config` | `@Configuration` classes and beans that belong to no layer (Jackson, CORS, security, HTTP clients) |
| `filter` | Servlet filters: request logging, trace ids, authentication |

:::tradeoff[Package-by-layer vs package-by-feature]{level=mid}
As projects grow, many teams move from layers to **package-by-feature** (`course/`, `enrollment/`, `payment/`), each with its own controller, service and repository: related code stays together, `package-private` hides internals. Enforce layer rules (a controller must not call a repository directly) with ArchUnit or Spring Modulith instead of relying on code review.
:::
::::

::::deep[Bootstrapping the E-Learning pet project (1): a project and a "hello" API]
The exercises revolve around a pet project: an **online-course (E-Learning) platform**. It has learners (`user`), teachers and admins (two separate tables), courses → chapters → lessons (typed VIDEO/PDF/DOCX/SLIDE, ordered), enrolments with a rating and review, and per-lesson progress (START/PROCESSING/DONE). The full schema and its queries are in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning).

Don't mix it up: the [Backend practice](/en/posts/pet-project-thuc-hanh) series analyses a **hotel booking** system, *a worked example* of going from requirements to data and API design. Here the same method is applied to E-Learning.

**Task:** create a Spring Boot project for the pet project, push it to Git, and add an endpoint that returns a welcome string for the online-course project.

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

`@RestController` is `@Controller` + `@ResponseBody`, so the return value is written straight into the response body (a String as `text/plain`, an object as JSON via Jackson). Check that `.gitignore` excludes `target/` and any config file holding passwords.
::::

::::deep[Bootstrapping the E-Learning pet project (2): every URL and an "echo" controller]
**Task:** define all the REST endpoints from the pet project's features. No real logic yet: each endpoint returns the body or parameters it received, or `null` if there are none. The point is to lock down the API contract before writing business code.

Two decisions worth remembering: progress and reviews use `PUT` (idempotent, so retries can't create duplicates), and the `/me/...` routes take the learner from the token instead of a `user_id` in the URL.

Endpoints follow the tables in the schema (teachers, courses, chapters, lessons, enrolments, progress, reviews):

| Feature | Endpoint |
| --- | --- |
| Search, filter and page courses | `GET /api/v1/courses?keyword=&teacher_id=&status=ACTIVE&page=0&size=20&sort=created_date:desc` |
| Course details | `GET /api/v1/courses/{course_id}` |
| Create a course | `POST /api/v1/courses` |
| Full update | `PUT /api/v1/courses/{course_id}` |
| Partial update | `PATCH /api/v1/courses/{course_id}` |
| Delete | `DELETE /api/v1/courses/{course_id}` |
| Courses of a teacher | `GET /api/v1/teachers/{teacher_id}/courses` |
| Enroll a student | `POST /api/v1/courses/{course_id}/enrollments` |
| List a course's chapters (in order) | `GET /api/v1/courses/{course_id}/chapters` |
| Add a chapter | `POST /api/v1/courses/{course_id}/chapters` |
| Lessons in a chapter | `GET /api/v1/chapters/{chapter_id}/lessons` |
| Add a lesson (`type`: VIDEO, PDF, DOCX, SLIDE) | `POST /api/v1/chapters/{chapter_id}/lessons` |
| My enrolments, filtered by progress | `GET /api/v1/me/enrollments?status=PROCESSING` |
| Update progress on a lesson (`{"status": "DONE"}`) | `PUT /api/v1/me/courses/{course_id}/lessons/{lesson_id}/progress` |
| Rate and review a course (`{"rating": 5, "review": "..."}`) | `PUT /api/v1/me/courses/{course_id}/review` |
| Admin locks a learner's account (`{"status": "INACTIVE"}`) | `PATCH /api/v1/users/{user_id}` |
| Manage teachers (a separate table, not a role) | `GET/POST /api/v1/teachers`, `GET/PATCH /api/v1/teachers/{teacher_id}` |

Progress and reviews use `PUT` because each enrolment has exactly **one** progress record per lesson and **one** review. The client sends the desired state, and sending it again gives the same result (idempotent), so a mobile app retrying on a flaky network can't create duplicates. The `/me/...` routes take the learner from the login token, so nobody can edit someone else's progress by changing an id.

By contrast, `POST /api/v1/chapters/{chapter_id}/lessons` (add a lesson) or a payment API is not idempotent: an app that retries after losing the response creates another record. The standard fix is for the client to send an `Idempotency-Key` header and for the server to rely on a unique constraint to return the result of the first attempt; an implementation tested on PostgreSQL is in [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan).

```java
public record CourseRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 1000) String description,
        @NotNull Long teacherId) {}

public record CourseSearchParams(String keyword, Long teacherId, String status,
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
With `spring.jackson.property-naming-strategy=SNAKE_CASE`, the `teacherId` field appears as `teacher_id` in JSON. But query parameters don't go through Jackson, so `teacher_id` in the URL won't map to `teacherId` in `CourseSearchParams`: use camelCase query names or declare `@RequestParam("teacher_id")`. For PATCH, accept a `Map` or `JsonNode` so you can tell "field not sent" from "field sent as `null`", which a record can't express.
:::
::::

::::deep[Bootstrapping the E-Learning pet project (3): an empty folder structure with `.gitkeep`]
**Task:** create the project's packages up front (controller, dto, service, repository, entity, config...) and push them to Git before they contain any code.

:::til[.gitkeep is a convention, not a Git feature]{level=junior}
Git tracks **files**, not directories, so empty folders never get committed. `.gitkeep` is just an empty file, by convention, that keeps the folder alive.
:::

```bash
BASE=src/main/java/com/vinhnq/elearning
for p in controller dto service repository entity model util constant exception config filter; do
  mkdir -p "$BASE/$p" && touch "$BASE/$p/.gitkeep"
done
git add . && git commit -m "Add the package skeleton" && git push
```

Delete the `.gitkeep` once a package has real Java files in it.
::::

::::deep[References]
Checked November 2026:

- [Spring Boot 4.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide): Undertow dropped because Spring Boot 4 needs Servlet 6.1; [the Spring Boot docs](https://docs.spring.io/spring-boot/reference/web/servlet.html) list only Tomcat and Jetty.
- [Spring Framework: API Versioning](https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html) and [`@RequestMapping` version](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html): `@GetMapping(version = "1.1")`, path/header/query/media-type strategies, 400 for an unsupported version.
- [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) (replaces RFC 7807), [RFC 9745 Deprecation header](https://www.rfc-editor.org/rfc/rfc9745), [RFC 8594 Sunset header](https://www.rfc-editor.org/rfc/rfc8594).
::::

## 5. Working with AI

**Key idea:** AI generates controllers and OpenAPI fast, but it often returns entities, uses offset for every list, and "tidies up" field names without knowing that's a breaking change.

**Give to AI:** generate OpenAPI from the endpoint table, write DTOs and mappers, write the `@RestControllerAdvice` in the repo's error format, write contract tests for each status code.

**Check in AI-written code:**

- [ ] No `@Entity` appears in a controller's return type; search for `ResponseEntity<` with entity names.
- [ ] A creating POST returns `201` with `Location`; errors are `application/problem+json` with no stack trace.
- [ ] Lists cap `size`; feeds and big tables use a cursor with a tie-breaker (`id`).
- [ ] Diff the old and new OpenAPI with a tool (openapi-diff, oasdiff): no renamed, removed or retyped fields in the same version.
- [ ] Large `long` ids are strings in JSON; money isn't a `double`.
- [ ] `/me/...` endpoints take the user from the token, not a `user_id` from the client.

**Sample prompt:**

```text
Add GET /v1/courses/{id}/reviews (Spring Boot 4, Java 21) following the repo's conventions:
DTO records, never entities; cursor pagination by (created_at DESC, id DESC), default size 20, max 100;
errors as ProblemDetail via ApiExceptionHandler. DO NOT change fields of existing DTOs.
Write tests: pages 1 and 2 don't overlap when two reviews share created_at; size=500 gets capped.
Finally list every change to the existing API contract (if any).
```

## 6. Exercises for the AI era

**Key idea:** practise judgement on the API contract: review pagination, choose how to rename a field, read an incident about rounded ids.

### Exercise 1: Review a "stable" cursor pagination

The AI wrote the next-page query for a review feed; the PR says: "cursor pagination, no duplicates, nothing skipped". Find the bug, name the test that proves it, fix it.

```sql
SELECT id, body, created_at FROM reviews
WHERE course_id = :courseId AND created_at < :lastCreatedAt
ORDER BY created_at DESC
LIMIT :size;
```

::::deep[Solution to exercise 1]
There's no tie-breaker. When several reviews share a `created_at` (a bulk import, timestamps rounded to the second) and the previous page ended in the middle of that group, `created_at < :last` skips the rest of the group: rows go **missing**. The order among equal `created_at` rows is also undefined, so two calls can disagree.

Test: insert 5 reviews with the same `created_at`, `size=2`, walk every page: you see 2 instead of 5.

Fix: compare and sort by the pair, with an index on `(course_id, created_at, id)`:

```sql
WHERE course_id = :courseId AND (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
```

The cursor sent to the client is base64 of both values; sign or validate it so the client can't tamper with it.
::::

### Exercise 2: Choose how to rename a field

Product wants `fullName` renamed to `name` in `GET /v1/users/{id}`. The AI offers two options: (A) rename it in v1 and write a release note; (B) add `name`, keep `fullName` marked deprecated in OpenAPI, send `Deprecation`/`Sunset` headers, remove it in v2. Choose, give your reasons, and say what would change your choice.

::::deep[Solution to exercise 2]
Pick **B**: adding a field is compatible; old clients ignore `name` and keep reading `fullName`. (A) is a breaking change: an old mobile build reads `fullName` as `null`.

The choice flips when you **control every client** and deploy them together (an internal frontend in the same repo, no mobile apps or partners): then (A) is cheaper. Before removing `fullName` in v2, measure who still calls it (logs by `User-Agent` or API key) instead of guessing.
::::

### Exercise 3: Read an incident

After moving ids to Snowflake, the frontend reports "order not found". Server log: `GET /v1/orders/1234567890123456800` returns 404. The DB has order `1234567890123456789`. The list response JSON: `"id": 1234567890123456789`. Diagnose, say what you do in 15 minutes, and fix the root cause.

::::deep[Solution to exercise 3]
**Diagnosis:** the id is above 2^53 (9,007,199,254,740,992); JavaScript's `JSON.parse` reads numbers as doubles and rounds it to `1234567890123456800`, and the frontend then calls back with the wrong id.

**15 minutes:** if the frontend isn't widely released yet, add an `id_str` string field (adding a field is compatible) and have the frontend use it.

**Root fix:** serialize `long` ids as strings in every DTO (`String id` as in `CourseResponse`, or `@JsonFormat(shape = STRING)`), write it into the API conventions and add a contract test on the type of `id`.
::::

## Remember

- [ ] What Spring Boot adds to Spring; see enabled auto-config with `--debug`.
- [ ] The six REST constraints; "stateless" still has a database.
- [ ] Offset or cursor; write the keyset SQL with a tie-breaker.
- [ ] Which changes are breaking; retire an old version with `Deprecation` and `Sunset`.
- [ ] `no-cache` vs `no-store`; ETag for both 304s and optimistic locking.
- [ ] Never return entities directly; always go through DTOs.
- [ ] Review an AI-generated API: diff the OpenAPI for breaking changes, look for leaked entities and cursors without a tie-breaker.

## Useful phrases for interviews

- "Strictly speaking, most APIs we call RESTful are level 2 on the Richardson model; we rarely use hypermedia."
- "Offset pagination falls apart on deep pages, so for the feed we switched to keyset pagination."
- "Adding an optional field is backward compatible; renaming one is a breaking change, so that would go into v2."
- "We standardised on Problem Details so every service returns errors in the same shape."
- "The trade-off with GraphQL is that you give up simple HTTP caching in exchange for flexible queries."
- "Spring Boot's auto-configuration only kicks in when the library is on the classpath and I haven't defined that bean myself."
- "I never expose JPA entities directly; the API contract lives in DTOs, so the schema can evolve freely."
- "The ETag doubles as a version for optimistic locking: if the If-Match value is stale, the server answers 412."
