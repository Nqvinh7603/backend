---
title: "How do PUT and PATCH differ, and how does that affect DTO design?"
level: junior
access: free
order: 240
subtopic: rest-design
tags: [rest, http, dto]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring]
related: [safe-vs-idempotent-http-methods, bean-validation-request-dto, jpa-entity-vs-dto-api-response]
quiz:
  question: "A user's `nickname` is currently `Vin`. The client sends a JSON Merge Patch PATCH whose body only has `name`. What happens to `nickname`?"
  options:
    - "It stays: an absent field means no change, only sending `null` deletes it"
    - "It is cleared to `null` because it is missing from the body"
    - "The request gets `400` because the required `nickname` is missing"
    - "It resets to its default, because PATCH replaces the whole resource"
  answer: 0
  why: "PATCH changes only what is sent; Merge Patch tells absent (unchanged) apart from `null` (delete). Replacing everything and treating missing fields as deleted is PUT semantics."
---

## Short answer

**PUT** sends the **whole new representation** and replaces the resource: fields left out are treated as removed or reset to defaults. **PATCH** sends **only what changes**, so it must tell **"not sent"** apart from **"sent `null` to clear"**.

```mermaid
flowchart TD
  R["user: name, phone, email"] -->|"PUT name + phone"| P["email gone<br/>or reset to default"]
  R -->|"PATCH"| M{"phone field?"}
  M -->|"has a value"| U["update phone"]
  M -->|"sent null"| X["clear phone"]
  M -->|"not sent"| K["keep as is"]
```

**3 points to say:**

1. **PUT** replaces everything and is **idempotent**: a full DTO with strict `@NotNull` validation.
2. **PATCH** changes part of it; separate absent from `null` with **JSON Merge Patch** or **`JsonNullable`**.
3. For concurrent edits use **`If-Match`/a version** to prevent lost updates.

## 1. What does "PUT replaces" mean?

```json
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```

The server replaces **the whole resource**. Forget `phone` and it gets cleared. It fits when the client holds the full object (a complete edit form), or for sub-collections like `PUT /roles/1/permissions` replacing the whole list.

## 2. Which PATCH formats exist?

| Format | Example | Traits |
|---|---|---|
| JSON Merge Patch (RFC 7386) | `{"phone": null}` = clear phone; absent = keep | Simple, can't address array elements |
| JSON Patch (RFC 6902) | `[{"op":"replace","path":"/phone","value":"0902"}]` | More powerful, more complex |

Content types: `application/merge-patch+json` and `application/json-patch+json`.

## 3. Why are PATCH DTOs tricky?

With Jackson, `String phone` **can't tell absent from `null`**. Options:

- **`JsonNullable<String>`** (the openapi-jackson-nullable library).
- Accept a **`JsonNode`/`Map`** and apply fields one by one.
- Split into explicit **action endpoints** (`POST /users/42/deactivate`).

Validation differs too: PATCH fields can't be `@NotNull`, but **if present they must be valid**.

## 4. Concurrent edits?

Both should use **`ETag`/`If-Match`** or `@Version` to avoid lost updates when two people edit at once.

## Follow-up questions

- **Is PATCH idempotent?** It depends: a merge patch that "sets values" is; an "increment" operation isn't.
- **Creating with PUT?** `PUT /files/{uuid}` with a client-chosen id is a natural idempotent create.
- **Should you always use PATCH?** Many APIs do, since clients rarely hold the full object; state the trade-off rather than a dogma.
- **Trap:** "One DTO for PUT and PATCH, ignoring `null` fields." Then clients can never clear a field.
