---
title: "What is content negotiation? How do produces, consumes and the 406 and 415 errors relate?"
level: mid
access: free
order: 360
tags: [spring-mvc, content-negotiation, http]
posts: [web-va-rest-api, thiet-ke-rest-api-spring-boot]
related: [spring-request-mapping-path-variable-request-param, spring-mvc-dispatcherservlet-request-flow, http-caching-cache-control-etag]
---

## Short answer

**Content negotiation** is how client and server **agree on a format**. The client says what it wants to receive with the **`Accept`** header and what it sends with **`Content-Type`**. On the Spring side, **`produces`** declares the format a method returns and **`consumes`** the format of the body it accepts. If nothing matches `Accept`, the server returns **`406 Not Acceptable`**; a body with the wrong `Content-Type` gets **`415 Unsupported Media Type`**.

## 1. What do the request and controller look like?

```http
POST /api/users
Content-Type: application/json      ← I'm sending JSON
Accept: application/json            ← I want JSON back
```

```java
@PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE,
             produces = MediaType.APPLICATION_JSON_VALUE)
UserResponse create(@RequestBody CreateUserRequest req) { ... }
```

Declare nothing and Spring decides from the `HttpMessageConverter`s on the classpath; for a JSON-only REST API that default is enough.

## 2. How does Spring pick the format?

1. Read `Accept` (by default only the header, no guessing from the URL suffix).
2. Narrow by the method's `produces`, if any.
3. Find a converter that can write the return type in that format: Jackson for JSON; with `jackson-dataformat-xml` on the classpath, XML too.
4. No matching converter: **406**.

## 3. How do 406 and 415 differ?

| Code | What's wrong | Example |
|---|---|---|
| `406 Not Acceptable` | The format the client **wants back** | `Accept: application/xml` but the server only has JSON |
| `415 Unsupported Media Type` | The format the client **sends** | Sending `text/plain` to a `consumes = JSON` endpoint |

A common mistake: the client forgets `Content-Type: application/json` on a POST and gets a 415.

## 4. What else is `produces` good for besides JSON/XML?

- **Two representations of one URL**: `produces = "text/csv"` for export, JSON for the UI.
- **Media-type versioning**: `application/vnd.acme.v2+json`.

## Summary

- `Accept`: what the client wants; `Content-Type`: what the client sends.
- `produces` filters by `Accept`, `consumes` by `Content-Type`.
- No suitable output format: 406; wrong body format: 415.
- A JSON-only API is fine with the defaults; declare them only for multiple formats.

## Follow-up questions

- **Can the URL suffix (`/users/1.json`) choose the format?** Suffix pattern matching has been deprecated and off by default since Spring 5.3 because of security risk (RFD); use `Accept` or a `?format=` parameter.
- **What do you need with a cache in front?** Return `Vary: Accept` so the cache doesn't serve XML to a client that wants JSON.
- **What does Spring Boot 4 serialize JSON with?** Jackson 3 (package `tools.jackson`); custom serializers written for Jackson 2 need porting.
- **Trap:** "A 415 means the server is broken." Usually the client sent a missing or wrong `Content-Type`.
