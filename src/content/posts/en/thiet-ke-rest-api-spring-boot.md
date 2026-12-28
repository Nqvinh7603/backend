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
### Spring Boot and REST
Spring Boot is Spring plus auto-configuration, starters and an embedded server, run with `java -jar`. REST is an architectural style: resources have URLs, exchanged as JSON over standard HTTP methods.

- Every default can be overridden
- Six REST constraints, including stateless
- Most APIs only reach Richardson level 2
- Almost nobody does HATEOAS

### URL conventions
HTTP methods are already verbs, so URLs are plural nouns, kebab-case, versioned. Any JSON naming style works as long as it is consistent.

| Action | Request |
| --- | --- |
| Create an order | `POST /v1/orders` |
| Partial update | `PATCH /v1/users/34` |
| Not CRUD | `POST /v1/orders/145/cancel` |

### Offset or cursor
`LIMIT 10 OFFSET 1000` still reads and drops 1000 rows, and repeats or skips items when data changes. A cursor (keyset) remembers where the last page ended.

```sql
SELECT id, title, created_at FROM courses
WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

### Versioning and one error format
The version can go anywhere, as long as it is clear which changes break clients. Errors follow RFC 9457 Problem Details, with a `trace_id` and no stack trace.

| Change | Kind |
| --- | --- |
| Add a field or endpoint | Compatible |
| Rename, remove, change type | Breaking, needs a new version |
| Retire the old version | Announce via `Deprecation`, `Sunset` |

### Caching and ETags
`no-cache` may store but must revalidate with the server; `no-store` never stores. An ETag is the response's version number.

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
Split controller → service → repository, one job per layer, and expose only DTOs. In a large project, consider packaging by feature.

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

A team changes `price` from the number `250000` to the object `{"amount": 250000, "currency": "VND"}`, because it is more correct. The website is updated together with the server and works fine. But 30% of users are still on an old version of the app. It expects a number, gets an object, and crashes on the cart screen.

The server can be redeployed in minutes, but the app on a customer's phone can't be called back. So before every change, think of the oldest client that is still running.

## Adding is fine, changing breaks

The team could have kept `price` and added a new field, say `priceInfo`, for the object. Old apps read the old field, new apps read the new one. Adding a field or an endpoint is compatible as long as clients ignore fields they don't know, so write that into your API docs. Renaming, removing, changing a type, or keeping the name but changing the meaning all break old clients.

If you have to break something, open `/v2` and keep `/v1` running next to it. Warn users with the `Deprecation` and `Sunset` headers, and switch it off once the logs show no more callers. For a public API, put the version in the URL, where it is easy to spot in logs. If you prefer a header, Spring Framework 7 (Boot 4) has `@GetMapping(version = "1.1")` built in; also set `spring.mvc.apiversion.*` so it knows where to read the version.

The server's own tests don't catch this, because the server and its tests move to the new name together. An AI asked to "tidy up the DTOs" is the easiest way to get it. Have CI compare the old and new OpenAPI files with `oasdiff` and fail on a breaking change.

## Page 2 repeats an order from page 1

The same week, a partner reports that page 2 contains an order they already saw on page 1. The API pages with `LIMIT 10 OFFSET 10`. Between the two calls a new order arrived at the top, everything moved down by one, and the last order of page 1 slid onto page 2. Offset also gets slower the deeper you go: to skip 1000 rows, the database still has to read those 1000 rows.

With a cursor, the client sends back the position of the last order it saw, and the server continues from there: `WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC`. A new order at the top changes nothing. The `id` has to be there because two orders can be created at the same moment.

The price is that a cursor can't jump straight to page 37. For a small admin table, offset is fine. For feeds, large tables and partner APIs, use a cursor. Either way, cap `size`, at 100 for example.

## Don't let entities out

Returning an `@Entity` straight from the controller is quick, until the table gains a sensitive column and it shows up in the JSON by itself. Renaming a column becomes an API change too. Jackson also follows lazy relations and fires extra queries while the response is being written. So the service returns a DTO:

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

The `id` in the DTO is a string, because JavaScript keeps integers exact only up to 2^53, and larger ids get rounded. Send timestamps as RFC 3339 strings in UTC, and don't use `double` for money.

Errors should share one format too, and Spring ships `ProblemDetail`, which follows RFC 9457. Clients look at the status to decide whether to fix the request or wait and retry, so don't return `200` with `{"error": ...}`. Add a `trace_id` so you can find the logs, and leave the stack trace out.

As for what comes in, an endpoint like `/me/...` takes the user from the token; don't trust a `user_id` sent by the client.

## Two people edit the same course

You and a colleague both open a course at version 7. They save first, you save second, and their work is gone without anyone noticing.

The `.eTag(...)` line in the code above helps here. `GET` returns the header `ETag: "7"`. When saving, the client sends `If-Match: "7"`, and if the course is already at 8, the server answers `412` so the client loads it again. You have to write the `If-Match` comparison for `PUT` yourself, and the entity still needs `@Version` so that two saves at the very same moment don't slip through. Reads benefit too: the client sends `If-None-Match: "7"`, and if nothing has changed, Spring answers `304` with no body.

## When REST isn't a good fit

If internal services call each other constantly and need low latency, gRPC suits them better, but browsers can't call it directly. GraphQL is worth considering when the website, the app and your partners need very different slices of data; in return, HTTP caching gets harder to use. For a small team, REST is nearly always enough. From here, [Advanced REST API design](https://steelreed.com/en/posts/thiet-ke-rest-api-nang-cao/) covers idempotent methods, URLs behind a gateway and sorting.

## Exercises

### Exercise 1: Renaming a field

Product wants `fullName` renamed to `name` in `GET /v1/users/{id}`. The AI offers two ways: (A) rename it in v1 and put it in the release notes; (B) add `name`, keep `fullName` marked as deprecated, send `Deprecation`/`Sunset`, and remove it only in v2. Which do you choose, and what would change your mind?

::::deep[Solution to Exercise 1]
Choose B. Old clients can still read `fullName`, while with A old apps read `null`.

A is acceptable when you control every client and deploy them together, for example when the only one is an internal frontend in the same repo. Before you remove `fullName` in v2, measure who still calls it, using logs by `User-Agent` or API key.
::::

### Exercise 2: Rounded ids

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
