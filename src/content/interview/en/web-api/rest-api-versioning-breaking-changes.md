---
status: hidden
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
  wrong:
    - "Old clients ignore fields they do not know, so adding an optional field breaks nothing."
    - "Old clients never call the new endpoint, and the endpoints they use stay exactly the same."
    - "A client that sends no `sort` still gets the old order, so nothing changes for it."
---

## Short answer

Prefer backward-compatible changes so you rarely need a new version. When you have to break something, open `/v2`, run it beside v1, announce the shutdown date and wait until almost nobody calls v1.

```mermaid
flowchart TD
  C{"breaking change?"} -->|"no"| A["add straight to v1"]
  C -->|"yes"| V2["v2 runs beside v1"]
  V2 --> D["v1 sends Deprecation, Sunset"]
  D --> M["measure traffic per version"]
  M -->|"almost no users left"| O["shut down v1"]
```

**3 points to say:**

1. Adding doesn't break; removing or renaming does.
2. Version in the path.
3. Announce `Deprecation`, measure traffic.

## 1. Renaming `total` to `amount` breaks older apps

A pull request renames the field in the DTO, updates the tests to match, and CI is green. After the deploy, mobile apps that haven't been updated still read `total` and show an empty price. The server log still shows only `200`.

| Non-breaking | Breaking |
|---|---|
| Add a response field | Remove or rename a field |
| Add an optional request field | Optional field becomes required |
| Add an endpoint | Change a type or status code |

Adding an enum value depends on the client: a `switch` with no default branch will fail.

## 2. Version in the path or the `Accept` header

Choose the path, `/v1/...`. The logs show which version a client uses, gateways route it easily, and you can try it by pasting it into a browser. With `Accept` the URL is cleaner but harder to test by hand.

Spring Framework 7 has this built in: configure once where the version is read from, then declare `@GetMapping(version = "1.1")`.

## 3. Steps to shut down v1

1. Build v2 next to v1, sharing the service layer, with only the DTOs different.
2. Have v1 also return `Deprecation` and a `Sunset` header with the shutdown date.
3. Measure traffic per version and per client, and contact big clients directly.
4. Turn v1 off when its traffic is close to zero, usually after 6 to 12 months.

Meanwhile, contract tests in CI keep anyone from breaking v1 by accident.

## Follow-up questions

- **What is a tolerant reader?** A client that ignores unknown fields instead of failing. Jackson in Spring Boot does this by default.
- **What about internal APIs between services?** Add the new field, move every consumer over, then remove the old one. Usually no version is needed.
- **Trap:** Bump the version for every change and soon you are patching the same bug in v1, v2 and v3.
