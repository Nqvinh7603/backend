---
title: "MongoDB: which documents does a filter on null match? How does schema validation stop bad documents?"
level: junior
access: pro
order: 820
subtopic: mongodb
tags: [mongodb, nosql, schema-validation, null]
posts: [chon-database-sql-nosql-newsql]
related: [database-constraints-vs-app-validation, json-column-vs-relational-columns, mongodb-embed-vs-reference]
quiz:
  question: "The `users` collection has documents with `phone: null` and documents with no `phone` field. What does `find({ phone: null })` return?"
  options:
    - "Only documents with `phone: null`"
    - "Only documents with no `phone` field"
    - "Nothing, because you cannot compare with null"
    - "Both kinds of document"
  answer: 3
  why: "`{ phone: null }` matches a field that is null or a field that does not exist. To separate them use `$type: 10` (null only) or `$exists: false` (missing only)."
  wrong:
    - "To get only null you have to write `{ phone: { $type: 10 } }`."
    - "To get only documents without the field, write `{ phone: { $exists: false } }`."
    - "That is how SQL treats `= NULL`. In MongoDB this filter does match."
---

## Short answer

`{ phone: null }` matches documents where `phone` is null **and** documents with no `phone` field. To make a collection reject bad documents, turn on **schema validation** with `$jsonSchema`.

| Filter | Matches |
|---|---|
| `{ phone: null }` | null and missing |
| `{ phone: { $type: 10 } }` | null only |
| `{ phone: { $exists: false } }` | missing only |

**3 points to say:**

1. `null` also matches a missing field.
2. `$type` and `$exists` separate the two.
3. `$jsonSchema` checks on write.

## 1. Why do some documents lack a field?

A collection does not enforce a structure. Old code never wrote `phone`, new code does, a script wrote `null`: three shapes of document in one collection.

```js
db.users.find({ phone: null })                // null + missing
db.users.find({ phone: { $type: 10 } })       // null only
db.users.find({ phone: { $exists: false } })  // missing only
```

## 2. What does schema validation look like?

```js
db.runCommand({
  collMod: "users",
  validator: { $jsonSchema: {
    required: ["email", "phone"],
    properties: { phone: { bsonType: "string" } }
  } },
  validationLevel: "moderate"
})
```

From then on, a write that produces a document without `phone`, or with a `phone` that is not a string, is rejected.

## 3. Which `validationLevel` and `validationAction`?

- `strict` (default): checks every insert and update.
- `moderate`: leaves documents that were already invalid alone.
- `validationAction`: `error` (default) rejects the write, the other values only log.

## Follow-up questions

- **How do you turn it on when old data is already bad?** Start with `moderate`, fix old documents step by step, then switch to `strict`.
- **How do you find documents with a real `phone`?** `{ phone: { $type: "string" } }`.
- **Is Bean Validation in the app enough?** No. A script or another service that writes straight to the database never passes through the app.
- **Trap:** "Validation is on, so the data is clean." Validation only checks writes; old documents stay wrong until you find and fix them.
