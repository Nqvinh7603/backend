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

From HTTP semantics ([part 1](/en/posts/web-va-rest-api)) up to API design: URLs, pagination, versioning, errors, caching, choosing REST/gRPC/GraphQL and layering a Spring Boot project. The exercises at the end bootstrap the pet project.

:::summary
- Spring Boot = Spring + auto-configuration + starters/BOM + an embedded server; every default can be overridden.
- REST has six constraints; most "REST" APIs stop at Richardson level 2, and almost nobody does HATEOAS.
- URLs: plural nouns, kebab-case, a `/v1`; JSON naming just has to be consistent.
- Offset slows down on deep pages and duplicates/skips items; a cursor is stable but can't jump to a page.
- The compatibility policy matters more than where the version lives: renaming/removing/retyping is breaking.
- Errors follow RFC 9457 Problem Details; ETag + `If-Match` is optimistic locking over HTTP.
- Trap #1: returning entities straight from the API instead of DTOs.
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

**Key idea:** Spring Boot runs Spring underneath, configures itself from the classpath, pins versions and embeds a web server.

### 1.1. Library vs framework

You call a **library** (Jackson, Guava, Apache Commons); a **framework** calls your code (**Inversion of Control**): write a `@GetMapping` and Spring decides when to invoke it. See [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

### 1.2. Spring and Spring Boot

"Classic" Spring meant XML, declaring the DispatcherServlet and DataSource by hand, deploying a WAR to an external Tomcat, and picking library versions that work together. Boot adds auto-configuration, starters/BOM pinning versions, an embedded server (`java -jar app.jar`), Actuator.

::::deep[Spring Boot underneath: what actually drives each feature]
| Feature | What actually does it |
| --- | --- |
| Auto-configuration | `@AutoConfiguration` classes guarded by `@ConditionalOnClass`, `@ConditionalOnMissingBean` and friends. If a library is on the classpath and you haven't defined the bean yourself, Boot creates it |
| No more dependency conflicts | **Starters** group dependencies by purpose, and the **BOM** (Bill of Materials, `spring-boot-dependencies`) pins versions of hundreds of libraries that are tested together |
| Embedded web server | Tomcat (default), Jetty or Undertow inside an executable JAR |
| Production readiness | Actuator: health checks, metrics, info |

Debugging tip: run with `--debug` to print the *condition evaluation report* and see which auto-configurations kicked in and why. How auto-configuration is discovered and switched on, plus the startup lifecycle: [Spring Boot from the inside](/en/posts/spring-boot-auto-configuration-va-vong-doi).

- A library is packaged, reusable code you decide when to call. A framework is libraries plus rules you have to follow; the core difference is IoC ("Don't call us, we'll call you").
::::

## 2. REST

**Key idea:** REST isn't a protocol: resources have URLs, and clients exchange representations (JSON) through standard HTTP methods.

### 2.1. What is an API

An **API** is a contract between two pieces of software: how to call it, what to send, what comes back, how errors look.

### 2.2. What is REST

**REST** is an architectural style described by Roy Fielding in 2000.

### 2.3. The six REST constraints

**Client-Server**, **Stateless** (each request carries everything needed), **Cacheable**, **Uniform Interface**, **Layered System**, and **Code on Demand** (the only optional one).

Most "REST" APIs stop at level 2 of the **Richardson Maturity Model** (proper methods and status codes); very few do HATEOAS.

::::deep[More on APIs, REST, statelessness and Richardson]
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

### 2.4. REST APIs and URL anatomy

```
https://api.example.com:8443/api/v1/courses?category=java&page=0&size=20#reviews
\___/   \_____________/ \__/\_____________/ \___________________________/ \_____/
scheme      domain      port      path               query                fragment
```

:::til[The URL fragment is never sent to the server]{level=junior}
The part after `#` points to a part of the resource; the browser handles it and **never sends it to the server**.
:::

### 2.5. JSON

Instants are RFC 3339 strings in UTC, plain dates are `"2023-10-01"`.

:::pitfall[A long id above 2^53 gets rounded in JavaScript]{level=mid}
JavaScript numbers are 64-bit doubles: serialize Snowflake-style `long` ids as strings. For money, use `BigDecimal` or an integer amount in the smallest unit, never `double`.
:::

::::deep[URL and JSON details]
- A REST API is a set of endpoints (URLs) that applies REST over HTTP. The scheme is `http` or `https`; the domain (host) is a name instead of an IP, resolved by DNS; an omitted port means 80 (http) or 443 (https); the path is where the resource lives; query parameters are optional extras (filtering, sorting, pagination).
- JSON is a text format for objects, arrays, strings, numbers, booleans, null. Alternatives: XML, YAML, or binary formats such as Protobuf and Avro. REST APIs declare JSON with `Content-Type: application/json` and `Accept: application/json`. Money in cents.
- Dates: e.g. `"2023-09-25T09:20:52.342Z"`; never let Jackson turn a `LocalDate` into the array `[2023,10,1]`. Real Jackson output for each configuration, plus the traps when reading an `OffsetDateTime`, is in [Storing dates and times in PostgreSQL, MySQL and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).
::::

### 2.6. URL conventions

Plural nouns (`POST /orders`, not `POST /createOrder`; `/users/34`), a `/api/v1/...`, kebab-case in paths (`/course-categories`), consistent JSON naming (this post uses snake_case). A non-CRUD action becomes a sub-resource: `POST /v1/orders/145/cancel`. For sorting, use `sort=price,-name`, not `+price`.

:::tradeoff[Soft delete with DELETE or PATCH a status]{level=mid}
`DELETE /users/34` if the resource "disappears" for the client (a later GET returns 404); if disabled users must stay readable, `PATCH /users/34` with `{"status": "DISABLED"}`.
:::

::::deep[URL examples and two common bugs in sort examples]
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

### 2.7. Pagination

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

::::deep[Pagination details]
- `page/size` and `offset/limit` are both **offset pagination**: the database still reads and throws away the first 1000 rows; rows inserted or deleted between two calls cause items to be duplicated or skipped.
- A cursor remembers where the previous page ended. With an index on `(created_at, id)` every page is equally fast. The response returns a `next_cursor` (often base64 of the last values) for the client to send back. Capping `size` stops a client pulling the whole table.
- [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) takes this further at scale: the conditions a cursor needs to be correct and tamper-proof, the deferred join for when you must use `OFFSET`, whitelisting sort fields, and a strict definition of safe and idempotent for each method.
::::

### 2.8. Versioning

:::tradeoff[API versioning: URI, header, media type or query]{level=senior}
URI (`/api/v1/users`) is the most common: obvious, easy to route and cache. The **compatibility policy** matters more: adding fields/endpoints is compatible; renaming, removing, retyping or changing meaning is breaking; retire versions with the `Deprecation` and `Sunset` headers.
:::

:::til[Spring Framework 7 has built-in API versioning]{level=mid}
Spring Framework 7 / Spring Boot 4 add first-class versioning (`@GetMapping(version = "1.1")` plus a path/header/media-type strategy). Before that you rolled your own with path prefixes.
:::

::::deep[Four ways to version]
| Approach | Example | Pros | Cons |
| --- | --- | --- | --- |
| URI | `/api/v1/users` | Obvious, easy to route and cache | "Not pure REST": one resource, two URIs |
| Custom header | `X-API-Version: 2` | Clean URLs | Hard to test in a browser, easy to forget |
| Media type | `Accept: application/vnd.example.v2+json` | Closest to the spirit of HTTP | Complex, rarely used |
| Query | `?version=2` | Simple | Easily confused with filters |

URI versioning is the one this post uses. Adding fields means clients must ignore unknown fields; a breaking change needs a new version.
::::

### 2.9. A consistent error format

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

### 2.10. Caching with HTTP headers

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

::::deep[More on errors and caching]
- Never put stack traces or SQL in a response. Don't let every controller invent its own error shape. Spring 6+ ships `ProblemDetail` and `ErrorResponseException`. Stack traces or SQL in a response are free reconnaissance for an attacker.
- Anything user-specific must be `private` or `no-store`. `Cache-Control: max-age=3600`: may be cached for 3600 seconds. `no-store` is for sensitive data. `public` means CDNs and proxies too.
- An ETag is a "version number" for a response: the server sends `ETag: "v7"`, next time the client sends `If-None-Match: "v7"`; unchanged means 304 with no body.
- On writes: the client sends a `PUT` with `If-Match: "v7"`; if someone already moved it to v8, it's 412. It maps onto JPA's `@Version` (see [ORM and JPA](/en/posts/orm-va-jpa)).
- Spring's `ShallowEtagHeaderFilter` derives the ETag from a hash of the body.
::::

## 3. REST vs SOAP, gRPC and GraphQL

**Key idea:** REST for public APIs and frontends; gRPC for internal services that need speed; GraphQL when many client types need different data; SOAP when you're forced to integrate with a legacy system.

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
SOAP is heavy and hard to cache because everything is POST; gRPC (HTTP/2 + Protobuf) needs gRPC-Web or a proxy for browsers; GraphQL avoids over/under-fetching (getting too much or too little data) but is hard to cache, prone to N+1 in resolvers, and often used as a Backend-for-Frontend.
:::

## 4. Spring Boot project structure

**Key idea:** controller → service → repository, one job per layer, expose only DTOs.

### 4.1. Layers

```mermaid
flowchart LR
  C[Client] -->|HTTP + JSON| CT[Controller]
  CT -->|DTO| SV[Service]
  SV -->|Entity| RP[Repository]
  RP -->|SQL| DB[(Database)]
```

DTOs (Java 17+ `record`s) are the only thing that leaves; the service holds `@Transactional`. Don't return entities: you'd leak sensitive fields (password hashes), hit lazy-loading errors and infinite loops when serializing bidirectional relationships, and tie the API to the database schema.

::::deep[What each layer does]
| Part | Job |
| --- | --- |
| Controller | Receives requests, validates input, calls the service, returns the response; no business logic |
| DTO | Carries data between layers and to the outside world |
| Service | Business logic, transaction boundaries |
| Repository | Queries and data manipulation |
| Entity | A class mapped to a table |
::::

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
As projects grow, many teams move from layers to **package-by-feature** (`course/`, `enrollment/`, `payment/`), each with its own controller, service and repository: related code stays together, `package-private` hides internals. Enforce layer rules (a controller must not call a repository directly) with ArchUnit or Spring Modulith instead of relying on code review.
:::

## Exercises

The exercises revolve around a pet project: an **online-course (E-Learning) platform**. It has learners (`user`), teachers and admins (two separate tables), courses → chapters → lessons (typed VIDEO/PDF/DOCX/SLIDE, ordered), enrolments with a rating and review, and per-lesson progress (START/PROCESSING/DONE). The full schema and its queries are in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning).

Don't mix it up: the [Backend practice](/en/posts/pet-project-thuc-hanh) series analyses a **hotel booking** system, *a worked example* of going from requirements to data and API design. Below I apply the same method to E-Learning.

### Exercise 1: Bootstrap a Spring Boot project with a "hello" API

**Task:** create a Spring Boot project for the pet project, push it to Git, and add an endpoint that returns a welcome string for the online-course project.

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

**Task:** define all the REST endpoints from the pet project's features. No real logic yet: each endpoint returns the body or parameters it received, or `null` if there are none. The point is to lock down the API contract before writing business code.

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

**Task:** create the project's packages up front (controller, dto, service, repository, entity, config...) and push them to Git before they contain any code.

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

- [ ] What Spring Boot adds to Spring; see enabled auto-config with `--debug`.
- [ ] The six REST constraints; "stateless" still has a database.
- [ ] Offset or cursor; write the keyset SQL.
- [ ] Which changes are breaking; how to retire an old version.
- [ ] `no-cache` vs `no-store`; ETag for both 304s and optimistic locking.
- [ ] Never return entities directly; always go through DTOs.

## Useful phrases for interviews

- "Strictly speaking, most APIs we call RESTful are level 2 on the Richardson model; we rarely use hypermedia."
- "Offset pagination falls apart on deep pages, so for the feed we switched to keyset pagination."
- "Adding an optional field is backward compatible; renaming one is a breaking change, so that would go into v2."
- "We standardised on Problem Details so every service returns errors in the same shape."
- "The trade-off with GraphQL is that you give up simple HTTP caching in exchange for flexible queries."
- "Spring Boot's auto-configuration only kicks in when the library is on the classpath and I haven't defined that bean myself."
- "I never expose JPA entities directly; the API contract lives in DTOs, so the schema can evolve freely."
- "The ETag doubles as a version for optimistic locking: if the If-Match value is stale, the server answers 412."
