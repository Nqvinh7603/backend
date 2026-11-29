---
title: "How do you version an API and manage breaking changes?"
level: senior
access: pro
order: 270
subtopic: rest-design
tags: [versioning, api-design, compatibility]
posts: [thiet-ke-rest-api-spring-boot]
related: [spring-api-error-response-design, rest-vs-grpc-vs-graphql, jpa-entity-vs-dto-api-response]
---

## Short answer

The goal is to **rarely bump the version**: evolve **backward-compatibly** (only add optional fields, add endpoints, clients ignore unknown fields). When a breaking change is unavoidable, bump the **major version**, most commonly **in the path** (`/v2/orders`) since it's easy to route, cache and debug; run **both versions side by side**, announce with `Deprecation`/`Sunset` headers, measure old-version traffic and switch it off only when almost nobody uses it.

## 1. Which changes are breaking?

| Non-breaking | Breaking |
|---|---|
| Adding response fields | Removing/renaming fields |
| Adding optional request fields | Making optional fields required |
| Adding endpoints, new error codes | Changing types or meaning |
| Relaxing validation | Tightening validation, changing status codes |

**Adding an enum value** is a grey area: clients with a rigid switch break. Agree from day one that clients must handle unknown values.

## 2. Where does the version go?

| Approach | Pros | Cons |
|---|---|---|
| Path `/v1/...` | Clear, easy gateway routing, CDN-friendly | The URL changes per version |
| Header `Accept: application/vnd.example.v2+json` | Clean URLs | Hard to test in a browser, caches need `Vary` |
| Date-based (Stripe style) | Each account pins a version; the server converts through a transformer chain | Operationally expensive |

## 3. What is the process for a breaking change?

1. Design v2 and run it **beside v1**: shared service layer, only DTOs/mapping differ at the edge.
2. Announce it; v1 returns `Deprecation: true` and `Sunset: <date>`.
3. **Metrics per version and per client id**; contact large clients directly.
4. **Contract tests** (OpenAPI diff, Pact) in CI to block accidental breaking changes.
5. Retire v1 after the deadline (typically **6–12 months** for public APIs).

## Summary

- Prefer backward-compatible changes.
- Breaking: a major version in the path, run in parallel.
- `Deprecation`/`Sunset`, measure traffic before switching off.
- Contract tests in CI.

## Follow-up questions

- **Old mobile apps that can't update?** That's why old versions live long, and why a BFF adapts on the server side.
- **What is a tolerant reader?** A client that reads only what it needs and ignores unknown fields (Jackson `FAIL_ON_UNKNOWN_PROPERTIES=false`, the Spring Boot default).
- **Internal service-to-service APIs?** Prefer expand/contract (add the new, migrate consumers, remove the old) over versions.
- **Trap:** "Bump the version for every change." Each version costs maintenance; versions are only for real breaking changes.

::::deep[Built-in versioning in Spring Framework 7]
Spring Framework 7 (Spring Boot 4) supports versioning directly in mapping annotations (`@GetMapping(version = "1.1")`, or `"1.2+"` for 1.2 and above), reading the version from the path, a header, a query parameter or a media type parameter, configured through `WebMvcConfigurer.configureApiVersioning(ApiVersionConfigurer)` or Boot's `spring.mvc.apiversion.*` properties. `StandardApiVersionDeprecationHandler` can add `Deprecation`, `Sunset` and `Link` headers for old versions. The structure stays the same: versions differ only at the edge, services are shared.
::::
