---
title: "How do PUT and PATCH differ, and how does that affect DTO design?"
level: junior
access: pro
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
  wrong:
    - "Absent means unchanged. Treating a missing field as deleted is PUT semantics."
    - "PATCH exists to send a part, so no field is required to be in the body."
    - "Replacing the whole resource is PUT's job. PATCH only changes the fields present in the body."
---

## Short answer

**PUT** sends **all the new data**: a field you leave out is treated as removed. **PATCH** sends **only what changes**, so it must tell **"not sent"** apart from **"sent as `null`"**.

```mermaid
flowchart TD
  R["user: name, phone, email"] -->|"PUT name + phone"| P["email gone<br/>or reset to default"]
  R -->|"PATCH"| M{"phone field?"}
  M -->|"has a value"| U["update phone"]
  M -->|"sent null"| X["clear phone"]
  M -->|"not sent"| K["keep as is"]
```


**3 points to say:**

1. PUT replaces everything and is idempotent.
2. PATCH: absent differs from `null`.
3. Concurrent edits use `If-Match`.

## 1. What does "PUT replaces" mean?

Like handing in a whole new form (PUT) versus a note saying "only change my phone number" (PATCH).

```http
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```

Forget to send `phone` and `phone` is removed.

## 2. What PATCH formats exist?

| Format | Example | Notes |
|---|---|---|
| JSON Merge Patch | `{"phone": null}` = remove; absent = keep | Simple |
| JSON Patch | `[{"op":"replace","path":"/phone","value":"0902"}]` | More powerful, more complex |

## 3. Why is a PATCH DTO tricky?

With Jackson, `String phone` **can't tell absent from `null`**. Options: use `JsonNullable<String>`, take a `JsonNode` and apply field by field, or use action endpoints (`POST /users/42/deactivate`).

## Follow-up questions

- **Is PATCH idempotent?** It depends: "set a value" is, "increment" isn't.
- **Can PUT create?** Yes, `PUT /files/{uuid}` with a client-chosen id.
- **Trap:** "One DTO for PUT and PATCH, skip `null` fields." Then clients can never clear a field.
