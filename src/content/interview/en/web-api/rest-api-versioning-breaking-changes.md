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

Try to **rarely bump the version**: make only **backward-compatible** changes. When you must break things, add **`/v2`** and run it **alongside v1** until almost nobody uses v1.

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

## 1. Which changes break clients?

Like changing shop hours: longer hours upset nobody, shorter hours leave regulars stranded.

| Non-breaking | Breaking |
|---|---|
| Add a response field | Remove or rename a field |
| Add an optional request field | Optional field becomes required |
| Add an endpoint | Change a type or status code |

**Adding an enum value** is a grey area: clients with a hard `switch` break.

## 2. Where does the version go?

- **Path `/v1/...`**: clear, easy to route at the gateway, the most common.
- **`Accept` header**: clean URLs but hard to try in a browser.
- Spring Framework 7 supports it built in: `@GetMapping(version = "1.1")`.

## 3. The process for a breaking change?

1. Build v2 **next to v1**, sharing the service layer, only the DTOs differ.
2. v1 returns `Deprecation` and `Sunset: <date>` headers.
3. **Measure traffic per version and client**, contact big clients directly.
4. **Contract tests** in CI stop accidental breaks; switch off v1 after 6–12 months.

## Follow-up questions

- **What is a tolerant reader?** A client ignoring unknown fields (Jackson's default in Spring Boot).
- **Internal APIs between services?** Add new, move consumers, then remove old, instead of versioning.
- **Trap:** "Bump the version for every change." Each version adds maintenance cost.
