---
title: "How do PUT and PATCH differ, and how does that affect DTO design?"
level: junior
access: free
order: 60
tags: [rest, http, dto]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring]
related: [safe-vs-idempotent-http-methods, bean-validation-request-dto, rest-dto-vs-jpa-entity]
---

## Short answer

PUT sends the full new representation and replaces the resource — omitted fields are cleared or reset, and PUT is idempotent. PATCH sends only what changes. For DTOs, PUT uses a complete DTO with strict `@NotNull` validation; PATCH must distinguish "field absent" from "field sent as `null` to clear it", so it usually uses JSON Merge Patch or a wrapper such as `Optional`/`JsonNullable`.

## Deep dive

### PUT: replace
```json
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```
The server replaces the whole resource. The client must send every field; forget `phone` and it gets wiped. These semantics fit when the client already holds the whole object (a full edit form) or for sub-collections like `PUT /roles/1/permissions` replacing the entire set.

### PATCH: partial update
Two standard formats:
- **JSON Merge Patch** (RFC 7386, `application/merge-patch+json`): `{"phone": null}` clears phone, absent fields stay. Simple, but cannot target array elements.
- **JSON Patch** (RFC 6902): a list of operations `[{"op":"replace","path":"/phone","value":"0902"}]`, more powerful but more complex.

### The PATCH DTO problem
With Jackson, `String phone` cannot tell absent from `null`. Options: `JsonNullable<String>` (openapi-jackson-nullable), accept a `JsonNode`/`Map`, or split into explicit action endpoints (`POST /users/42/deactivate`). Validation differs too: a PATCH field cannot be `@NotNull`, but if present it must be valid.

### Concurrency
Both should use `ETag`/`If-Match` or `@Version` to avoid lost updates when two people edit at the same time.

## Tips & follow-ups

- Follow-up: is PATCH idempotent? It depends — a "set value" merge patch is, an "increment" operation is not.
- Senior point: PUT with a client-chosen id (`PUT /files/{uuid}`) is a natural idempotent create.
- In practice many APIs use PATCH for all updates because clients rarely hold the full object; explain the trade-off rather than being dogmatic.
- **Common misconception:** sharing one DTO for PUT and PATCH and ignoring `null` fields. Then clients can never clear a field.
