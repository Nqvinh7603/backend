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

PUT sends all the new data, and a field you leave out is treated as removed. PATCH sends only what changes, so the DTO must tell a field that wasn't sent from one sent as `null`.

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

## 1. A PUT without `phone` wipes the phone number

The rename screen has only a name field, so the frontend sends `PUT /users/42` with just `name`. After the save, the `phone` column is `NULL`. The server followed the meaning of PUT: the body is the whole new user. To keep the phone number, send everything:

```http
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```

A screen that edits a single field is a better fit for PATCH.

## 2. JSON Merge Patch and JSON Patch

Merge Patch sends an object shaped like the real data. The body `{"phone": null}` removes `phone`, while the absent `name` stays as it is. JSON Patch sends a list of operations, such as `[{"op":"replace","path":"/phone","value":"0902"}]`, and can edit single elements of an array.

Most APIs should choose Merge Patch because it is easy for clients to write. Its weak spot is arrays: changing one element means sending the whole array again.

## 3. `String phone` can't tell absent from `null`

Whether Jackson reads `{}` or `{"phone": null}` into the DTO, `phone` ends up `null`, and the service can't tell whether to keep or remove it. You can declare `JsonNullable<String>`, which knows if the field was present, or take a `JsonNode` and apply it field by field. Operations with their own meaning get their own endpoint, like `POST /users/42/deactivate`.

When two people edit the same user, the later save overwrites the earlier one. Ask clients to send the ETag in `If-Match` and return `412` if it doesn't match.

## Follow-up questions

- **Is PATCH idempotent?** It depends on the operation. Setting `phone` to `0902` is; appending an element to an array isn't.
- **Can PUT create?** Yes, when the client picks the id, as in `PUT /files/{uuid}`.
- **Trap:** Sharing one DTO between PUT and PATCH and skipping every `null` field leaves clients no way to remove a phone number.
