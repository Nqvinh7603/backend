---
title: "Designing REST APIs that don't break clients: URLs, pagination, versioning, errors, caching and Spring Boot structure"
description: "An API is a contract with clients you don't control. The six REST constraints, URL conventions, offset vs cursor, a compatibility policy and versioning (built into Spring Framework 7), RFC 9457 errors, ETags, choosing REST, gRPC or GraphQL, layering a Spring Boot project, and how to review an AI-generated API."
date: 2026-11-17
area: api-web
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [rest-api, pagination, api-versioning, problem-details, http-caching, layered-architecture]
---

> **Web and REST APIs** series: [1. The web and HTTP](/en/posts/web-va-rest-api) · **2. REST API design and Spring Boot**

:::summary
```mermaid
flowchart LR
  S["Server deploys a new version"] --> H{"Contract<br/>still kept?"}
  H -->|"Field added"| OK["Old apps keep working"]
  H -->|"Renamed, retyped"| X["Old apps break"]
```

- **An API is a contract** with clients you don't control: old mobile apps, partners; they don't deploy with you.
- URLs are plural nouns, methods are verbs; only **DTOs** leave the service, never entities.
- Offset is slow on deep pages and repeats items when data changes; a **cursor** is stable but can't jump pages.
- A **compatibility policy** matters more than where the version goes: renaming, removing or retyping is breaking.
- Errors follow **RFC 9457 Problem Details**; ETag + `If-Match` is optimistic locking over HTTP.

**Read on if:** you are about to open an API to mobile or partners, or once crashed an old app by "just changing one field".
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

## 1. The problem

A team changes `price` from the number `250000` to the object `{"amount": 250000, "currency": "VND"}` to be "more correct". **30% of users** are on an old app version: it fails to parse and crashes on the cart screen. The same week, a partner reports page 2 repeating orders from page 1.

## 2. Key idea

The server changes in one deploy; clients don't. Design for **the oldest client still running**; the default is to add, not to modify.

| Decision | Cost of getting it wrong |
| --- | --- |
| Returning entities instead of DTOs | leaks sensitive fields, the DB schema becomes the contract, lazy loading during serialization |
| Offset pagination for feeds | slow deep pages, repeated or skipped items |
| No compatibility policy | every field change breaks old apps |
| Errors in a different shape everywhere, returned as 200 | clients can't tell "fix the request" from "retry" |
| `long` ids as JSON numbers | JavaScript rounds ids above 2^53 |

### 2.1 Which technique?

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Cursor pagination | feeds, public APIs, big tables | small admin tables that need page jumps |
| URI versioning (`/v1`) | public APIs | compatible changes: no new version needed |
| ETag + `If-Match` | several people edit one resource (`412` if it changed) | write-once resources |
| gRPC | internal services, low latency | browsers calling directly |
| GraphQL | many client types need different data | you want simple HTTP caching, small team |

### 2.2 Small conventions, big consequences

- Adding fields or endpoints is compatible. Renaming, removing, retyping or changing meaning is **breaking**. Retire versions with `Deprecation` and `Sunset` headers.
- Timestamps are RFC 3339 strings in UTC; money is never a `double`.
- A creating POST returns `201` with `Location`; errors return `application/problem+json` with only a `trace_id`, no stack traces.

## 3. In Java

```java
public record CourseResponse(String id, String title, long version) {}   // string id: safe for JS

@RestController
@RequestMapping("/v1/courses")
class CourseController {
    @GetMapping("/{id}")
    ResponseEntity<CourseResponse> get(@PathVariable long id) {
        CourseResponse c = courseService.get(id);                         // the service returns a DTO, not an entity
        return ResponseEntity.ok().eTag(String.valueOf(c.version())).body(c);
    }
}

@RestControllerAdvice
class ApiExceptionHandler {
    @ExceptionHandler(CourseFullException.class)
    ProblemDetail full(CourseFullException e) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
        p.setType(URI.create("https://api.example.com/problems/course-full"));
        return p;                                                         // 409, application/problem+json
    }
}
```

Spring Framework 7 (Boot 4) has built-in API versioning: `@GetMapping(version = "1.1")`. Other languages: NestJS uses DTO classes and exception filters; ASP.NET Core ships `ProblemDetails`.

::::deep[What REST really is]
REST is an architectural style, not a protocol: resources have URLs, and clients exchange representations (JSON) through standard HTTP methods. Six constraints: Client-Server, **Stateless** (each request carries everything needed), Cacheable, Uniform Interface, Layered System, Code on Demand (optional).

"Stateless" is about *conversation* state; business data still lives in the database, and sessions in Redis still scale horizontally. Most "REST" APIs only reach level 2 of the Richardson Maturity Model (right methods and status codes); very few do HATEOAS. Say so in interviews.
::::

## 4. Working with AI

**Give the AI:** OpenAPI from your endpoint table, DTOs and mappers, a `@RestControllerAdvice` in the repo's error format, contract tests for each status code.

**Check in AI-written code:**

- [ ] No `@Entity` in any controller return type.
- [ ] Diff old and new OpenAPI with `oasdiff`: no renamed, removed or retyped fields within a version.
- [ ] Lists have a maximum `size`; cursors have an `id` tie-breaker.
- [ ] Large `long` ids go out as JSON strings.
- [ ] `/me/...` endpoints take the user from the token, not a client-sent `user_id`.

## 5. Exercises

### Exercise 1: Renaming a field

Product wants `fullName` renamed to `name` in `GET /v1/users/{id}`. The AI offers: (A) rename it in v1 and write a release note; (B) add `name`, keep `fullName` marked deprecated, send `Deprecation`/`Sunset`, remove it in v2. Choose, and say what would change your choice.

::::deep[Solution to Exercise 1]
Choose **B**: adding a field is compatible, and old clients still read `fullName`. (A) is breaking: old apps read `null`.

The choice flips when you **control every client** and deploy together (an internal frontend in the same repo, no mobile or partners). Before removing `fullName` in v2, measure who still calls it (logs by `User-Agent` or API key), don't guess.
::::

### Exercise 2: Rounded ids

After switching ids to Snowflake, the frontend reports "order not found". Logs: `GET /v1/orders/1234567890123456800` returns 404; the DB has order `1234567890123456789`; the list JSON returns `"id": 1234567890123456789`. Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 2]
- **Diagnosis**: the id exceeds 2^53; `JSON.parse` reads it as a double and rounds it, and the frontend calls back with the wrong id.
- **15 minutes**: add an `id_str` string field (adding is compatible) and have the frontend use it.
- **Root fix**: every DTO serializes `long` ids as strings; write it into the API conventions and add a contract test on the type of `id`.
::::

## Summary

- An API is a contract with clients you don't control; the default is to add, not modify.
- Only DTOs leave the service; large ids are strings.
- Feeds and public APIs use cursors with a tie-breaker.
- Renaming, removing and retyping are breaking; retire with `Deprecation` and `Sunset`.
- Errors as Problem Details; ETag + `If-Match` for optimistic locking.

Read more: [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao).

## Useful phrases for interviews

- "Strictly speaking, most APIs we call RESTful are level 2 on the Richardson model; we rarely use hypermedia."
- "Offset pagination falls apart on deep pages, so for the feed we switched to keyset pagination."
- "Adding an optional field is backward compatible; renaming one is a breaking change, so that would go into v2."
- "We standardised on Problem Details so every service returns errors in the same shape."
- "The trade-off with GraphQL is that you give up simple HTTP caching in exchange for flexible queries."
- "Spring Boot's auto-configuration only kicks in when the library is on the classpath and I haven't defined that bean myself."
- "I never expose JPA entities directly; the API contract lives in DTOs, so the schema can evolve freely."
- "The ETag doubles as a version for optimistic locking: if the If-Match value is stale, the server answers 412."
