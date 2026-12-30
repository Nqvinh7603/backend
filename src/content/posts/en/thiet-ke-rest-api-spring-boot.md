---
title: "Designing a REST API in Spring Boot that doesn't break old apps"
description: "You can redeploy a server in minutes, but you can't call back the old app on a customer's phone. This post goes through the usual ways clients break: changed fields, pagination, returned entities, ids that are too large, inconsistent errors and two people editing at once."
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
Adding a field leaves old apps working; renaming, removing or retyping one breaks them. Long lists and partner APIs should page with a cursor so that rows don't repeat. Let only DTOs out, send large ids as strings, and return every error in the same format.
:::

::::sheet
### What Spring Boot and REST are
Spring Boot is Spring plus auto-configuration, starters and an embedded server, run with `java -jar`. REST is an architectural style where each resource has a URL and is exchanged through standard HTTP methods.

- Every default setting can be overridden
- REST has six constraints, including statelessness
- Most APIs only reach Richardson level 2
- Very few APIs use HATEOAS

### REST URL conventions
HTTP methods are already verbs, so URLs use plural nouns, kebab-case and a version. Any JSON naming style works as long as it is consistent.

| Action | Request |
| --- | --- |
| Create an order | `POST /v1/orders` |
| Partial update | `PATCH /v1/users/34` |
| Action outside CRUD | `POST /v1/orders/145/cancel` |

### Offset or cursor pagination
`LIMIT 10 OFFSET 1000` still reads and drops 1000 rows, and repeats or skips rows when data changes. A **cursor** continues from the last row of the previous page.

```sql
SELECT id, title, created_at FROM courses
WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

### API versioning and Problem Details errors
A public API should put the version in the URL and document which changes break clients. Errors follow **Problem Details** (RFC 9457), with a `trace_id` and no stack trace.

| Change | Kind |
| --- | --- |
| Add a field or endpoint | Compatible |
| Rename, remove, change type | Breaking change, needs a new version |
| Retire the old version | Announce with `Deprecation`, `Sunset` |

### Cache-Control and ETag
`no-cache` allows storing but requires revalidation before reuse, while `no-store` forbids storing. An **ETag** identifies a response's version.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET with If-None-Match v7
  S-->>C: 304 Not Modified, no body
  C->>S: PUT with If-Match v7
  S-->>C: 412 if it is now v8
```

### Controller, service, repository and DTO layers
The controller, service and repository each have one job, and the API returns only DTOs. In a large project, consider packaging by feature.

```mermaid
flowchart TD
  C["Controller: takes DTOs"] --> S["Service: business logic"]
  S --> R["Repository: entities"]
```

### Remember
- URLs use plural nouns, kebab-case and `/v1`.
- Cursors don't repeat rows but can't jump straight to page 37.
- Always cap `size`, for example at 100.
- `If-Match` is optimistic locking over HTTP.
### Interview points
- Why not return entities from the API? → They leak fields, fire lazy queries, and tie the API to the schema.
- What's wrong with offset pagination? → Deep pages are slow, and rows repeat or get skipped.
- When do you pick gRPC over REST? → When internal services need low latency.
### Common mistakes
- Sending `?sort=+price` unencoded, so the `+` becomes a space.
- Returning ids above 2^53 as numbers, which JavaScript rounds.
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

A team changes `price` from the number `250000` to the object `{"amount": 250000, "currency": "VND"}`, because it is more correct. The website is updated together with the server and works fine, but 30% of users are still on an old version of the app. It expects a number, gets an object, and crashes on the cart screen. The server can be redeployed in minutes, but the app on a customer's phone can't be called back.

## Breaking changes: adding a field is compatible, changing one isn't

**Add a new field and keep the old one, and old apps still work. Renaming, removing, or changing a type or meaning breaks old clients.**

The team could have kept `price` and added a `priceInfo` field for the object.

| Change | Old clients |
| --- | --- |
| Add a field or an endpoint | Still work, as long as they ignore unknown fields. Write that into your API docs |
| Rename, remove, change a type, keep the name but change the meaning | Break |

If a breaking change is unavoidable:

1. Open `/v2` and keep `/v1` running. For a public API, put the version in the URL, where it is easy to spot in logs. For a header, Spring Framework 7 (Boot 4) has `@GetMapping(version = "1.1")` and `spring.mvc.apiversion.*`.
2. Warn users with the `Deprecation` and `Sunset` headers.
3. Switch `/v1` off once the logs show no more callers.

The server's own tests don't catch this, because they move to the new name too, especially when an AI "tidies up the DTOs". Have CI compare the old and new OpenAPI files with `oasdiff`.

## Offset pagination repeats rows, a cursor doesn't

**Offset counts positions, so a new order repeats a row. A cursor continues from the last order the client saw.**

| | Offset | Cursor |
| --- | --- | --- |
| SQL | `LIMIT 10 OFFSET 10` | `WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC` |
| A new order at the top | The last order of page 1 shows again on page 2 | No effect |
| Going deep | Slower and slower, skipping 1000 rows still reads those 1000 rows | |
| Jump to page 37 | Yes | No |
| Use it for | Small admin tables | Feeds, large tables, partner APIs |

The cursor needs `id` because two orders can be created at the same moment. Either way, cap `size`, at 100 for example.

## Return DTOs and ProblemDetail instead of entities

**Return a DTO from the controller, never an `@Entity`, so that changes in the table don't leak into the API.**

With an entity, a new sensitive column shows up in the JSON by itself, renaming a column becomes an API change, and Jackson follows lazy relations, firing extra queries while writing the response.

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

- `id` is a string, because JavaScript keeps integers exact only up to 2^53 and rounds larger ones.
- Send timestamps as RFC 3339 strings in UTC. Don't use `double` for money.
- Use Spring's `ProblemDetail`, which follows RFC 9457, for all errors. Add a `trace_id` to find the logs, and leave the stack trace out.
- Don't return `200` with `{"error": ...}`, because clients look at the status to decide whether to fix the request or wait and retry.
- An endpoint like `/me/...` takes the user from the token. Don't trust a `user_id` sent by the client.

## ETag and If-Match prevent overwrites when two people edit

**The client sends the version it read when saving. If the version has changed, the server refuses, so the first person's work isn't overwritten.**

Two people open a course at version 7:

1. `GET` returns the header `ETag: "7"`, thanks to the `.eTag(...)` line above.
2. When saving, the client sends `If-Match: "7"`.
3. If the course is already at 8, the server answers `412` so the client loads it again.

You have to write the `If-Match` comparison for `PUT` yourself, and the entity still needs `@Version` so two saves at the very same moment don't slip through. On reads, the client sends `If-None-Match: "7"`, and if nothing changed, Spring answers `304` with no body.

## When to use gRPC or GraphQL instead of REST

**For a small team, REST is nearly always enough. The other two solve specific needs and come at a cost.**

| | When it fits | Trade-off |
| --- | --- | --- |
| gRPC | Internal services that call each other constantly and need low latency | Browsers can't call it directly |
| GraphQL | The website, the app and partners need very different slices of data | HTTP caching gets harder to use |

[Advanced REST API design](https://steelreed.com/en/posts/thiet-ke-rest-api-nang-cao/) continues with idempotent methods, URLs behind a gateway and sorting.

## Exercises

### Exercise 1: Renaming a field in an API people already use

Product wants `fullName` renamed to `name` in `GET /v1/users/{id}`. The AI offers two ways: (A) rename it in v1 and put it in the release notes; (B) add `name`, keep `fullName` marked as deprecated, send `Deprecation`/`Sunset`, and remove it only in v2. Which do you choose, and what would change your mind?

::::deep[Solution to Exercise 1]
Choose B. Old clients can still read `fullName`, while with A old apps read `null`.

A is acceptable when you control every client and deploy them together, for example when the only one is an internal frontend in the same repo. Before you remove `fullName` in v2, measure who still calls it, using logs by `User-Agent` or API key.
::::

### Exercise 2: Snowflake ids rounded by JavaScript

After ids moved to Snowflake, the frontend reports "order not found". The log shows `GET /v1/orders/1234567890123456800` returning 404. The database has order `1234567890123456789`, and the list JSON returns `"id": 1234567890123456789`. What happened, what do you do in the next 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The id is larger than 2^53. `JSON.parse` reads it as a double and rounds it to `...6800`, and the frontend calls back with that wrong id.

In the next 15 minutes, add an `id_str` string field and have the frontend use it. This only adds a field, so other clients aren't affected.

For the real fix, every DTO sends `long` ids as strings. Write that into your API conventions and add a test that checks the type of `id` in the JSON.
::::

## Useful phrases for interviews

- "Strictly speaking, most APIs we call RESTful are level 2 on the Richardson model; we rarely use hypermedia."
- "Offset pagination falls apart on deep pages, so for the feed we switched to keyset pagination."
- "Adding an optional field is backward compatible; renaming one is a breaking change, so that would go into v2."
- "We standardised on Problem Details so every service returns errors in the same shape."
- "The trade-off with GraphQL is that you give up simple HTTP caching in exchange for flexible queries."
- "Spring Boot's auto-configuration only kicks in when the library is on the classpath and I haven't defined that bean myself."
- "I never expose JPA entities directly; the API contract lives in DTOs, so the schema can evolve freely."
- "The ETag doubles as a version for optimistic locking: if the If-Match value is stale, the server answers 412."
