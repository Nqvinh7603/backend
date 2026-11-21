---
title: "REST APIs: REST constraints, API design conventions and Spring Boot project structure"
description: "What Spring Boot adds, the six REST constraints, URL conventions, pagination, versioning, error format, HTTP caching, REST vs gRPC/GraphQL and how to lay out a Spring Boot project."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [rest-api, pagination, api-versioning, problem-details, http-caching, layered-architecture]
---

> **Web and REST APIs** series: [1. The web and HTTP](/en/posts/web-va-rest-api) · **2. REST API design and Spring Boot**

This post moves up from HTTP semantics (safe and idempotent methods, status codes, see [part 1](/en/posts/web-va-rest-api)) to API design. Afterwards you can choose URLs, pagination, versioning, an error format and caching for a production API, pick between REST, gRPC and GraphQL, and lay out the layers of a Spring Boot project. The exercises at the end bootstrap the pet project.

:::summary
- Spring Boot = Spring + auto-configuration + starters/BOM + an embedded server. You can still override every default.
- REST is an architectural style with six constraints; most "REST" APIs stop at Richardson level 2, and almost nobody does HATEOAS.
- URLs: plural nouns, kebab-case, a `/v1`. JSON naming (snake_case or camelCase) just has to be consistent.
- Offset pagination slows down on deep pages and duplicates/skips items; cursor (keyset) pagination is stable but can't jump to a page.
- Where the version lives matters less than the compatibility policy: adding a field is compatible, renaming/removing/retyping is breaking.
- Errors follow RFC 9457 Problem Details; ETag + `If-Match` is optimistic locking over HTTP.
- Trap #1: returning entities straight from the API (leaked fields, lazy loading, the DB schema becomes the contract). Always go through DTOs.

**Picture it:** an API is a restaurant menu: guests order by the names on the menu (URL + method) without knowing how the kitchen (controller → service → repository) cooks, and a menu change has to be announced in advance (versioning).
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

## 1. Meet Spring Boot

**Key idea:** Spring Boot doesn't replace Spring; it runs Spring underneath, configures itself from the libraries on the classpath, pins library versions and embeds a web server so `java -jar` is enough.

### 1.1. Library vs framework

- **Library**: packaged, reusable code. You decide when to call it (Jackson, Guava, Apache Commons).
- **Framework**: libraries plus rules you have to follow. The core difference is **Inversion of Control**: the framework calls your code. You write a `@GetMapping` method and Spring decides when to invoke it ("Don't call us, we'll call you").

More on IoC in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

### 1.2. Spring and Spring Boot

"Classic" Spring meant a lot of configuration: XML, declaring the DispatcherServlet and DataSource by hand, deploying a WAR to an external Tomcat, and picking library versions that happen to work together. Spring Boot removes that grind:

- **Auto-configuration**: if a library is on the classpath and you haven't defined the bean yourself, Boot creates it.
- **No more dependency conflicts**: starters group dependencies by purpose, the BOM pins versions.
- **Embedded server**: `java -jar app.jar` and you're running.
- **Production readiness**: Actuator for health checks and metrics.

::::deep[Spring Boot underneath: what actually drives each feature]
| Feature | What actually does it |
| --- | --- |
| Auto-configuration | `@AutoConfiguration` classes guarded by `@ConditionalOnClass`, `@ConditionalOnMissingBean` and friends. If a library is on the classpath and you haven't defined the bean yourself, Boot creates it |
| No more dependency conflicts | **Starters** group dependencies by purpose, and the **BOM** (Bill of Materials, `spring-boot-dependencies`) pins versions of hundreds of libraries that are tested together |
| Embedded web server | Tomcat (default), Jetty or Undertow inside an executable JAR |
| Production readiness | Actuator: health checks, metrics, info |

Debugging tip: run with `--debug` to print the *condition evaluation report* and see which auto-configurations kicked in and why. How auto-configuration is discovered and switched on, plus the startup lifecycle: [Spring Boot from the inside](/en/posts/spring-boot-auto-configuration-va-vong-doi).
::::

## 2. REST

**Key idea:** REST is an architectural style, not a protocol: the system is a set of resources with URLs, and clients exchange representations (JSON) through standard HTTP methods. A production API also needs consistent URLs, pagination, versioning, error format and caching.

### 2.1. What is an API

An **API** (Application Programming Interface) is a contract between two pieces of software: how to call it (protocol, address), what to send, what comes back and how errors look. Think of a TV remote: you press a button without knowing the circuitry.

### 2.2. What is REST

**REST** (Representational State Transfer) is an **architectural style** described by Roy Fielding in 2000. The system is modelled as **resources** (data or functionality), each identified by a URL. Clients manipulate them by exchanging **representations** (JSON, XML...) through a small, uniform set of operations. The goals: simplicity, low overhead, scalability.

### 2.3. The six REST constraints

1. **Client-Server**: separate the UI from storage and processing so each side evolves on its own.
2. **Stateless**: each request carries everything the server needs (token, parameters); the server keeps no client session between requests. That lets you add instances behind a load balancer without sticky sessions (pinning a client to one instance).
3. **Cacheable**: a response says whether it can be cached and for how long, e.g. `Cache-Control: max-age=3600`.
4. **Uniform Interface**: every resource is accessed the same way: identified by a URI, manipulated through representations, with self-descriptive messages (method, content type, status) and HATEOAS (responses link to the next possible actions).
5. **Layered System**: the client can't tell whether it's talking to the origin server or to a CDN, load balancer or API gateway in between.
6. **Code on Demand** (the only optional constraint): the server may send code for the client to run, such as JavaScript.

"Stateless" is about *conversation* state; business state still lives in the database. It doesn't force JWTs on you either: sessions kept in Redis scale horizontally too. The two are compared, with JWT pitfalls such as revocation and refresh tokens, in [Authentication: session cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt).

Most "REST" APIs stop at level 2 of the **Richardson Maturity Model**; very few do HATEOAS. Say so in an interview.

| Level | What it means |
| --- | --- |
| 0 | One endpoint, everything over POST (RPC/SOAP style) |
| 1 | Multiple resources with their own URLs |
| 2 | Proper HTTP methods and status codes |
| 3 | Hypermedia (HATEOAS) |

### 2.4. REST APIs and URL anatomy

A REST API is a set of endpoints (URLs) that applies REST over HTTP.

```
https://api.example.com:8443/api/v1/courses?category=java&page=0&size=20#reviews
\___/   \_____________/ \__/\_____________/ \___________________________/ \_____/
scheme      domain      port      path               query                fragment
```

- **Scheme**: the protocol, `http` or `https`.
- **Domain (host)**: a name instead of an IP; DNS resolves it.
- **Port**: omitted means 80 (http) or 443 (https).
- **Path**: where the resource lives.
- **Query parameters**: optional extras (filtering, sorting, pagination).

:::til[The URL fragment is never sent to the server]{level=junior}
The fragment (the part after `#`) points to a part of the resource. **It is never sent to the server**; the browser handles it.
:::

### 2.5. JSON

JSON is a text format for structured data (objects, arrays, strings, numbers, booleans, null). Alternatives: XML, YAML, or binary formats such as Protobuf and Avro. REST APIs usually declare JSON with `Content-Type: application/json` and `Accept: application/json`.

:::pitfall[A long id above 2^53 gets rounded in JavaScript]{level=mid}
JavaScript numbers are 64-bit doubles, so a `long` id above 2^53 gets rounded in the frontend. Serialize Snowflake-style ids as strings. For money, use `BigDecimal` or an integer amount in the smallest unit (cents), never `double`.
:::

Dates and times need a convention too: instants as RFC 3339 strings in UTC (`"2023-09-25T09:20:52.342Z"`), plain dates as `"2023-10-01"`, and never let Jackson turn a `LocalDate` into the array `[2023,10,1]`. Real Jackson output for each configuration, plus the traps when reading an `OffsetDateTime`, is in [Storing dates and times in PostgreSQL, MySQL and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).

### 2.6. URL conventions

- **Nouns, not verbs**: the HTTP method is already the verb. `POST /orders`, not `POST /createOrder`.
- **Plural nouns**: `/users`, `/users/34`. The collection and its items share one root.
- **Version it**: `/api/v1/...`.
- **kebab-case in paths** (the slides call it "slug-case"): `/course-categories`. URLs can be case-sensitive, so lowercase with hyphens is safest.
- **snake_case in JSON bodies**: *the course's convention*, not a REST rule. Google and many Java shops use camelCase; Stripe and GitHub use snake_case. What matters is **consistency across the whole system**. Jackson: `spring.jackson.property-naming-strategy=SNAKE_CASE`.

:::tradeoff[Soft delete with DELETE or PATCH a status]{level=mid}
Using `DELETE /users/34` to *disable* a user (a soft delete) is fine if, from the client's point of view, the resource disappears (a later GET returns 404). If disabled users must still be readable, `PATCH /users/34` with `{"status": "DISABLED"}` is more honest.
:::

A non-CRUD action becomes a sub-resource: `POST /v1/orders/145/cancel`. For sorting, use `sort=price,-name`, not `+price`.

::::deep[URL examples and two bugs in the slides' sort example]
| Action | Request |
| --- | --- |
| Create an order | `POST /order-service/v1/orders` |
| Get order 145 | `GET /order-service/v1/orders/145` |
| Update only the age of user 34 | `PATCH /user-service/v1/users/34` |
| Disable user 34 | `DELETE /user-service/v1/users/34` |
| Courses taught by teacher 7 | `GET /v1/teachers/7/courses` |
| A non-CRUD action | `POST /v1/orders/145/cancel` or `POST /v1/orders/145/cancellation` |

:::pitfall[A + in a query string decodes to a space]{level=mid}
**A bug in one of the slide examples**: `?sort=+price,-name`. In a query string `+` decodes to a **space** (form-encoding rules), so the server receives `" price"`. A literal `+` has to be encoded as `%2B`. Safer: `sort=price,-name`, `sort=price:asc,name:desc` (the slides' other example), or the Spring Data style `sort=price,asc&sort=name,desc`.

A second bug: `/users?sort=+price,-name?offset=0&limit=10` contains **two `?`**. Only the first starts the query string; later parameters are joined with `&` (`?sort=price,-name&offset=0&limit=10`). Otherwise the server gets `sort` = `" price,-name?offset=0"` and no `offset` at all.
:::
::::

### 2.7. Pagination

:::tradeoff[Offset vs cursor (keyset) pagination]{level=senior}
The slides show `page/size` and `offset/limit`; both are **offset pagination** and translate to `LIMIT 10 OFFSET 1000` in SQL. The problems:

- The database still reads and throws away the first 1000 rows, so deep pages get slower and slower.
- Rows inserted or deleted between two calls cause items to be duplicated or skipped.

**Cursor (keyset) pagination** remembers where the previous page ended:

```sql
-- Next page after the last item with (created_at, id) = ('2026-11-01 10:00', 981)
SELECT id, title, created_at
FROM courses
WHERE (created_at, id) < ('2026-11-01 10:00', 981)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

With an index on `(created_at, id)` every page is equally fast; the price is that you can't jump straight to "page 37". The response returns a `next_cursor` (often base64 of the last values) for the client to send back.

| | Offset | Cursor/keyset |
| --- | --- | --- |
| Jump to any page | Yes | No |
| Deep-page performance | Degrades | Stable |
| Stable while data changes | Duplicates/skips | Stable |
| Good fit | Small admin tables | Feeds, infinite scroll, public APIs |

Always **cap `size`** (say, 100) so a client can't pull the whole table.
:::

[Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) takes this further at scale: the conditions a cursor needs to be correct and tamper-proof, the deferred join for when you must use `OFFSET`, whitelisting sort fields, and a strict definition of safe and idempotent for each method.

### 2.8. Versioning

:::tradeoff[API versioning: URI, header, media type or query]{level=senior}
| Approach | Example | Pros | Cons |
| --- | --- | --- | --- |
| URI | `/api/v1/users` | Obvious, easy to route and cache | "Not pure REST": one resource, two URIs |
| Custom header | `X-API-Version: 2` | Clean URLs | Hard to test in a browser, easy to forget |
| Media type | `Accept: application/vnd.example.v2+json` | Closest to the spirit of HTTP | Complex, rarely used |
| Query | `?version=2` | Simple | Easily confused with filters |

URI versioning is the most common choice and the one the course uses. The **compatibility policy** matters more:

- Adding fields or endpoints: compatible (clients must ignore unknown fields).
- Renaming, removing, retyping or changing meaning: a breaking change, needs a new version.
- Retiring an old version: announce it with the `Deprecation` and `Sunset` headers.
:::

:::til[Spring Framework 7 has built-in API versioning]{level=mid}
Spring Framework 7 / Spring Boot 4 add first-class versioning (`@GetMapping(version = "1.1")` plus a path/header/media-type strategy). Before that you rolled your own with path prefixes.
:::

### 2.9. A consistent error format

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

### 2.10. Caching with HTTP headers

- `Cache-Control: max-age=3600`: may be cached for 3600 seconds.
- `no-cache`: may be stored but **must be revalidated** with the server before use. `no-store`: **must not be stored at all** (sensitive data).
- `private` (browser only) vs `public` (CDNs and proxies too). Anything user-specific must be `private` or `no-store`.
- **ETag + If-None-Match**: an ETag is a "version number" for a response. The server sends `ETag: "v7"`, next time the client sends `If-None-Match: "v7"`; if nothing changed, the server answers `304 Not Modified` with no body.
- **ETag + If-Match** for writes: the client sends a `PUT` with `If-Match: "v7"`; if someone else already moved it to v8, the server answers `412 Precondition Failed`. That's **optimistic locking over HTTP**, and it maps onto JPA's `@Version` (see [ORM and JPA](/en/posts/orm-va-jpa)).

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
Spring's `ShallowEtagHeaderFilter` derives the ETag from a hash of the body. It saves bandwidth but **not** CPU or database work, because the server still builds the whole response before hashing it.
:::

## 3. REST vs SOAP, gRPC and GraphQL

**Key idea:** REST for public APIs and frontends; gRPC for internal services that need speed; GraphQL when many client types need different data; SOAP when you're forced to integrate with a legacy system.

- **SOAP**: an XML messaging protocol with strict standards (WSDL); heavy, and hard to cache because everything is POST.
- **gRPC**: RPC over HTTP/2 with Protobuf (binary) and bidirectional streaming, but browsers need gRPC-Web or a proxy.
- **GraphQL**: one endpoint where clients pick their fields, avoiding over/under-fetching (getting too much or too little data), but hard to cache and prone to N+1 in resolvers.

::::deep[Full comparison table: REST, SOAP, gRPC, GraphQL]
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
::::

:::tradeoff[When to pick REST, gRPC, GraphQL or SOAP]{level=senior}
**REST for public APIs and frontends**, **gRPC for performance-sensitive internal services**, **GraphQL when many client types need different shapes of data** (often as a Backend-for-Frontend), **SOAP when you have to integrate with something that already speaks it**.
:::

## 4. Spring Boot project structure

**Key idea:** split controller → service → repository, one job per layer, and expose only DTOs. As the project grows, consider packaging by feature and enforcing dependency rules with a tool.

### 4.1. Layers

```mermaid
flowchart LR
  C[Client] -->|HTTP + JSON| CT[Controller]
  CT -->|DTO| SV[Service]
  SV -->|Entity| RP[Repository]
  RP -->|SQL| DB[(Database)]
```

- **Controller**: receives requests, validates input, calls the service, returns the response. No business logic.
- **DTO** (Data Transfer Object): carries data between layers and to the outside world. Java 17+ `record`s keep DTOs compact.
- **Service**: business logic, transaction boundaries (`@Transactional`).
- **Repository**: queries and data manipulation.
- **Entity**: a class mapped to a table.

Don't return entities directly: you'd leak sensitive fields (password hashes), hit lazy-loading errors and infinite loops when serializing bidirectional relationships, and tie your API to the database schema.

### 4.2. Supporting packages

Besides the main layers there are `model`, `util`, `constant`, `exception`, `config` and `filter`.

::::deep[What goes in each supporting package]
| Package | What goes in it |
| --- | --- |
| `model` | Domain classes that are neither entities nor DTOs: calculation results, input objects for services |
| `util` | Stateless helpers (dates, strings...) |
| `constant` | Enums and constants |
| `exception` | Custom exceptions and a `@RestControllerAdvice` for central error handling |
| `config` | `@Configuration` classes and beans that belong to no layer (Jackson, CORS, security, HTTP clients) |
| `filter` | Servlet filters: request logging, trace ids, authentication |
::::

:::tradeoff[Package-by-layer vs package-by-feature]{level=mid}
The above is **package-by-layer**. As a project grows, many teams move to **package-by-feature**: `course/`, `enrollment/`, `payment/`, each with its own controller, service and repository. Related code stays together, and `package-private` hides internals. Enforce layer rules (a controller must not call a repository directly) with ArchUnit or Spring Modulith instead of relying on code review.
:::

## Exercises

The exercises revolve around the course's pet project: an **online-course (E-Learning) platform**. Going by the schema from the practice session, it has learners (`user`), teachers and admins (two separate tables), courses → chapters → lessons (typed VIDEO/PDF/DOCX/SLIDE, ordered), enrolments with a rating and review, and per-lesson progress (START/PROCESSING/DONE). The full schema and its queries are in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning).

Don't mix it up: the [Backend practice](/en/posts/pet-project-thuc-hanh) series analyses a **hotel booking** system, *the instructor's worked example* of going from requirements to data and API design. Below I apply the same method to E-Learning.

### Exercise 1: Bootstrap a Spring Boot project with a "hello" API

**Task (paraphrased):** create a Spring Boot project for the pet project, push it to Git, and add an endpoint that returns a welcome string for the online-course project.

::::deep[Solution to exercise 1: Spring Initializr, HelloController and pushing to Git]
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

### Exercise 2: Define every URL of the pet project and echo the input

**Task (paraphrased):** define all the REST endpoints from the pet project's features. No real logic yet: each endpoint returns the body or parameters it received, or `null` if there are none. The point is to lock down the API contract before writing business code.

Two decisions worth remembering: progress and reviews use `PUT` (idempotent, so retries can't create duplicates), and the `/me/...` routes take the learner from the token instead of a `user_id` in the URL.

::::deep[Solution to exercise 2: the E-Learning endpoint table and an echo controller]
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
::::

:::pitfall[Jackson's naming strategy doesn't apply to query parameters]{level=mid}
With `spring.jackson.property-naming-strategy=SNAKE_CASE`, the `teacherId` field appears as `teacher_id` in JSON. But query parameters don't go through Jackson, so `teacher_id` in the URL won't map to `teacherId` in `CourseSearchParams`: use camelCase query names or declare `@RequestParam("teacher_id")`. For PATCH, accept a `Map` or `JsonNode` so you can tell "field not sent" from "field sent as `null`", which a record can't express.
:::

### Exercise 3: Push an empty folder structure with `.gitkeep`

**Task (paraphrased):** create the project's packages up front (controller, dto, service, repository, entity, config...) and push them to Git before they contain any code.

:::til[.gitkeep is a convention, not a Git feature]{level=junior}
Git tracks **files**, not directories, so empty folders never get committed. `.gitkeep` is just an empty file, by convention, that keeps the folder alive.
:::

::::deep[Solution to exercise 3: a script for the packages and .gitkeep files]
```bash
BASE=src/main/java/com/vinhnq/elearning
for p in controller dto service repository entity model util constant exception config filter; do
  mkdir -p "$BASE/$p" && touch "$BASE/$p/.gitkeep"
done
git add . && git commit -m "Add the package skeleton" && git push
```

Delete the `.gitkeep` once a package has real Java files in it.
::::

## Remember

- Explain what Spring Boot adds to Spring, and how to see which auto-configurations were applied.
- Name the six REST constraints and why "stateless" doesn't mean the app has no database.
- Know when to use offset vs cursor pagination, and write the keyset SQL.
- Tell a compatible change from a breaking one, and how to retire an old version.
- Explain `no-cache` vs `no-store`, and how an ETag serves both 304s and optimistic locking.

## Interview questions

### Junior

:::interview[Why shouldn't you return entities directly from an API?]{level=junior}
**Because an entity is the persistence model, not the API contract: exposing it leaks data and ties clients to the database schema.**

Concretely: you leak sensitive fields, you hit lazy-loading errors or infinite recursion when Jackson serializes bidirectional relationships, and every schema change becomes a breaking API change. DTOs decouple the API contract from the persistence model.
:::

:::interview[How is Spring Boot different from the Spring Framework?]{level=junior}
**Spring Boot doesn't replace Spring; it runs Spring underneath with sensible defaults.**

It adds auto-configuration (beans created based on what's on the classpath, only if you haven't declared your own), starters plus a BOM that pins compatible versions, an embedded server so `java -jar` is enough, and Actuator for health checks and metrics. You can still override every default; run with `--debug` to see which auto-configurations were applied and why.
:::

:::interview[What should a successful DELETE return? What about deleting twice?]{level=junior}
**Usually `204 No Content`; `200` with a body if you need to report status, `202 Accepted` if deletion runs in the background. The second delete may return `404` or `204`; idempotency is about server state, not the status code.**

- A body after deletion is rarely useful: the resource is gone. Return the deleted object only when the client really needs it (say, to offer "undo").
- Pick one convention for the repeat delete and document it. `204` keeps client retries simple; `404` helps catch clients using the wrong id.
- Soft delete still returns `204`, and a later `GET` returns `404` if, for the client, the resource is gone.
:::

### Mid

:::interview[What does "stateless" mean in REST? Is an app with a database still stateless?]{level=mid}
**Yes. Stateless refers to conversation state: the server keeps no client session between requests; business state still lives in the database.**

Each request carries everything needed (a JWT, for example). The payoff is easy horizontal scaling: any instance can handle any request, no sticky sessions required.
:::

:::interview[What's wrong with offset pagination, and what's the alternative?]{level=mid}
**Deep pages are slow and changing data causes duplicates or gaps; the alternative is keyset (cursor) pagination.**

`OFFSET n` forces the database to read and discard n rows. Keyset filters on the last values of the previous page (`WHERE (created_at, id) < (?, ?)`) with a matching index. Performance is stable, but you can't jump to an arbitrary page.
:::

:::interview[How do no-cache and no-store differ? What is an ETag for?]{level=mid}
**`no-cache` allows storing but requires revalidation before use; `no-store` forbids storing. An ETag is a version tag for a representation.**

With `If-None-Match` the server can answer 304 when nothing changed, and with `If-Match` the ETag provides optimistic concurrency control (412 if someone else changed it first).
:::

:::interview[How does HTTP caching differ from application-level caching? Can you cache responses for logged-in users?]{level=mid}
**HTTP caching lives outside the server (browser, CDN, proxy) and is driven by headers; a cache hit never reaches the server. An application cache (Redis, Caffeine) sits behind the controller: you still pay for the request but spare the database. A user-specific response may be cached only by the browser (`private`), never by a shared cache.**

- HTTP caching is the cheapest but hard to revoke: once you've sent `max-age=3600` you can't remove the copy in a user's browser; a CDN at least has a purge API. Good for public, rarely changing data, or with `ETag` for cheap revalidation.
- An application cache can be invalidated on write and can be keyed per user or per permission.
- Per RFC 9111, a shared cache must not store a response to a request with `Authorization` unless the response explicitly says `public`, `s-maxage` or `must-revalidate`. The classic incident: someone adds `public` to `/me` and the CDN serves A's profile to B.
- Sensitive data (balances, personal details): `Cache-Control: no-store`.
:::

### Senior

:::interview[How would you version an API and manage breaking changes?]{level=senior}
**URI versioning (`/v1`) by default, but what really matters is the compatibility policy and how you retire old versions.**

- URI versioning is obvious and easy to route and cache.
- Additive changes (new fields or endpoints) don't bump the version, and clients must ignore unknown fields. Renaming, removing, retyping or changing meaning is breaking and needs a new version.
- Run both versions side by side for a while, announce retirement with `Deprecation`/`Sunset`, and watch traffic on the old version before switching it off.
- Contract tests in CI (OpenAPI diff, consumer-driven contracts) catch breaking changes early.
:::

:::interview[When would you choose gRPC or GraphQL over REST?]{level=senior}
**gRPC for internal calls that need low latency and strict contracts; GraphQL when many client types need different data. REST stays the default for public APIs.**

- gRPC: small payloads, streaming; the cost is harder debugging and no direct browser calls.
- GraphQL: fewer round trips; the cost is weak HTTP caching, fighting N+1 in resolvers (DataLoader) and limiting query depth and complexity.
- REST: simple, cache-friendly, great tooling.
:::

:::interview[How would you design the error format for a system of many services?]{level=senior}
**Pick one standard such as RFC 9457 Problem Details and ship it as a shared library or enforce it at the API gateway so every service is consistent.**

- Fields: `type` (a stable URI identifying the error kind that clients can switch on), `title`, `status`, `detail`, `instance`, plus extensions like `errors` for validation and a `trace_id` to find the logs.
- Status codes must carry the right semantics so retries and monitoring work.
- Never expose stack traces, SQL or internal class names.
:::

:::interview[A heavily used GET endpoint is slow. How do you approach it?]{level=senior}
**Measure first (APM, slow query log), then work from the query up to caching, and make every cache layer answer "how stale is acceptable?".**

- Fix queries and indexes, remove N+1.
- HTTP caching (`Cache-Control`, ETag/304, a CDN for public data).
- An application cache (Caffeine, Redis) with a clear invalidation strategy.
- Smaller payloads (pagination, field selection, gzip/br); HTTP/2 and keep-alive.
- Protect the system with rate limits and timeouts.
:::

## Useful phrases for interviews

- "Strictly speaking, most APIs we call RESTful are level 2 on the Richardson model; we rarely use hypermedia."
- "Offset pagination falls apart on deep pages, so for the feed we switched to keyset pagination."
- "Adding an optional field is backward compatible; renaming one is a breaking change, so that would go into v2."
- "We standardised on Problem Details so every service returns errors in the same shape."
- "The trade-off with GraphQL is that you give up simple HTTP caching in exchange for flexible queries."
- "Spring Boot's auto-configuration only kicks in when the library is on the classpath and I haven't defined that bean myself."
- "I never expose JPA entities directly; the API contract lives in DTOs, so the schema can evolve freely."
- "The ETag doubles as a version for optimistic locking: if the If-Match value is stale, the server answers 412."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
