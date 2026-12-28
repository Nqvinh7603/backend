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

`{ phone: null }` matches documents where `phone` is null and also documents with no `phone` field. To make a collection reject bad documents, turn on schema validation with `$jsonSchema`.

| Filter | Matches |
|---|---|
| `{ phone: null }` | null and missing |
| `{ phone: { $type: 10 } }` | null only |
| `{ phone: { $exists: false } }` | missing only |

**3 points to say:**

1. `null` also matches a missing field.
2. `$type` and `$exists` separate the two.
3. `$jsonSchema` checks on write.

## 1. Filtering on null also returns documents without `phone`

The `users` collection enforces no structure. The first version of the code never wrote `phone`, the next one did, and then an import script wrote `null` for people without a number. All three shapes sit side by side, and `find({ phone: null })` picks up the first and the third.

```js
db.users.find({ phone: null })                // null + missing
db.users.find({ phone: { $type: 10 } })       // null only
db.users.find({ phone: { $exists: false } })  // missing only
```

The number 10 is the BSON code for the null type.

## 2. Turning on schema validation with `$jsonSchema`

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

From here on, an insert without `phone` is rejected. So is the script that writes `null`, because null is not a string.

## 3. Choosing `validationLevel` when bad documents exist

`validationLevel` defaults to `strict`, which checks every insert and update. If an old document lacks `phone`, even an update that only touches `email` is blocked. With `moderate`, documents that were already invalid are left alone, so you can fix them gradually and then switch to `strict`.

`validationAction` decides what happens to a bad document: `error` (the default) rejects it, `warn` lets it through and logs it, `errorAndLog` (since 8.1) rejects it and logs it.

## Follow-up questions

- **How do you find documents with a real `phone`?** `{ phone: { $type: "string" } }`.
- **Is Bean Validation in the app enough?** No. A script or another service that writes straight to the database never goes through the app.
- **Trap:** Documents that were already wrong are still there after you turn validation on, because it only checks writes. You have to find and fix them yourself.
