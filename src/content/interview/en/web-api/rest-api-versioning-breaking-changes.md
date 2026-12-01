---
title: "How do you version an API and manage breaking changes?"
level: senior
access: pro
order: 280
subtopic: rest-design
tags: [versioning, api-design, compatibility]
posts: [thiet-ke-rest-api-spring-boot]
related: [spring-api-error-response-design, rest-vs-grpc-vs-graphql, jpa-entity-vs-dto-api-response]
quiz:
  question: "Which of these changes is breaking for clients already using the API?"
  options:
    - "Adding an optional `note` field to the response"
    - "Adding a new endpoint `GET /orders/{id}/history`"
    - "Renaming the response field `total` to `amount`"
    - "Adding an optional `sort` query param that defaults to the old order"
  answer: 2
  why: "Renaming or removing a field breaks clients that read `total`. Adding fields, endpoints or optional params with the old default is backward compatible, since clients ignore what they do not know."
---

## Short answer

The goal is to **rarely bump the version**: evolve **backward-compatibly** (add optional fields, add endpoints, clients ignore unknown fields). When a breaking change is unavoidable, bump the **major version in the path** (`/v2/orders`), run both **side by side**, and retire the old one only when almost nobody uses it.

```mermaid
flowchart TD
  C{"breaking change?"} -->|"no"| A["add straight to v1"]
  C -->|"yes"| V2["v2 runs beside v1"]
  V2 --> D["v1 sends Deprecation, Sunset"]
  D --> M["measure traffic per version"]
  M -->|"almost no users left"| O["shut down v1"]
```

**3 points to say:**

1. Adding fields or endpoints is **non-breaking**; removing/renaming fields, tightening validation, changing status codes is **breaking**.
2. Version **in the path** is most common: easy to route, cache, debug; **v1 and v2 run side by side** on a shared service layer.
3. Announce with **`Deprecation`/`Sunset`**, measure **traffic per version and client**, and run **contract tests** in CI to block accidental breaks.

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

## Follow-up questions

- **Old mobile apps that can't update?** That's why old versions live long, and why a BFF adapts on the server side.
- **What is a tolerant reader?** A client that reads only what it needs and ignores unknown fields (Jackson `FAIL_ON_UNKNOWN_PROPERTIES=false`, the Spring Boot default).
- **Internal service-to-service APIs?** Prefer expand/contract (add the new, migrate consumers, remove the old) over versions.
- **Trap:** "Bump the version for every change." Each version costs maintenance; versions are only for real breaking changes.

::::deep[Built-in versioning in Spring Framework 7]
Spring Framework 7 (Spring Boot 4) supports versioning directly in mapping annotations (`@GetMapping(version = "1.1")`, or `"1.2+"` for 1.2 and above), reading the version from the path, a header, a query parameter or a media type parameter, configured through `WebMvcConfigurer.configureApiVersioning(ApiVersionConfigurer)` or Boot's `spring.mvc.apiversion.*` properties. `StandardApiVersionDeprecationHandler` can add `Deprecation`, `Sunset` and `Link` headers for old versions. The structure stays the same: versions differ only at the edge, services are shared.
::::
