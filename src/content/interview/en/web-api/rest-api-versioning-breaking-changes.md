---
title: "How do you version an API and manage breaking changes?"
level: senior
access: pro
order: 190
tags: [versioning, api-design, compatibility]
posts: [thiet-ke-rest-api-spring-boot]
related: [rest-error-response-format, rest-vs-grpc-vs-graphql, rest-dto-vs-jpa-entity]
---

## Short answer

The goal is to rarely need a new version: evolve backward-compatibly (only add optional fields, add endpoints, clients ignore unknown fields). When a break is unavoidable, bump the major version — most commonly in the path (`/v2/orders`) because it's easy to route, cache and debug — run both versions side by side, announce with `Deprecation`/`Sunset` headers, measure traffic on the old version and retire it only when almost nobody uses it.

## Deep dive

### Breaking vs non-breaking
| Non-breaking | Breaking |
|---|---|
| Add a response field | Remove/rename a field |
| Add an optional request field | Make an optional field required |
| Add endpoints, new error values | Change types or meaning |
| Relax validation | Tighten validation, change status codes |
Adding an enum value is a grey zone: clients with a hard switch break — establish from day one that clients must handle unknown values.

### Where to put the version
- **Path** `/v1/...`: explicit, easy gateway routing, CDN-friendly. The most common.
- **Header** `Accept: application/vnd.example.v2+json` or `API-Version`: clean URLs, but harder to test in a browser and caching needs `Vary`.
- **Date-based** (Stripe): each account pins a dated version, and the server converts requests/responses through a chain of transformers. Powerful but operationally heavy.

### Breaking-change process
1. Design v2 and deploy it alongside v1 — share the service layer, differ only in DTOs/mapping at the edge.
2. Announce it, return `Deprecation: true` and `Sunset: <date>` on v1.
3. Track metrics per version and per client id; reach out to big clients directly.
4. Contract tests (OpenAPI diff, Pact) in CI to block accidental breaking changes.
5. Retire v1 after the deadline (often 6–12 months for public APIs).

## Tips & follow-ups

- Follow-up: what about old mobile apps that never update? That's why old versions must live long and why a BFF adapts on the server side.
- Senior point: tolerant reader — clients read only the fields they need and ignore unknown ones (Jackson `FAIL_ON_UNKNOWN_PROPERTIES=false`, the Spring Boot default).
- Internal service-to-service APIs: prefer expand/contract (add new, migrate consumers, remove old) over versioning.
- **Common misconception:** bump the version for every change. Each version costs maintenance; versions are for genuine breaking changes only.
