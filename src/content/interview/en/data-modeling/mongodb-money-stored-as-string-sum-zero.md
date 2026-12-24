---
title: "Spring Data MongoDB stores BigDecimal, so why does $sum return 0? How should you store money?"
level: mid
access: pro
order: 840
subtopic: mongodb
tags: [mongodb, nosql, bigdecimal, spring-data]
posts: [chon-database-sql-nosql-newsql]
related: [sql-data-types-money-int-varchar, double-entry-ledger-design, mongodb-missing-fields-schema-validation]
quiz:
  question: "The `amount` field is a String in every document. What does a `$group` with `$sum` on `amount` return?"
  options:
    - "An error, because Strings cannot be added"
    - "The right total, because MongoDB converts Strings to numbers"
    - "0, because `$sum` ignores non-numeric values"
    - "`null`, because there is no valid value"
  answer: 2
  why: "`$sum` adds numeric values and ignores the rest. Every `amount` is a String, so there is nothing to add: the total is 0 and no error is raised."
  wrong:
    - "No error is raised. That is why this bug is hard to see."
    - "`$sum` does not convert types. To add the values, store them as a numeric type."
    - "The result is 0, not `null`."
---

## Short answer

Spring Data MongoDB 4.x stores `BigDecimal` as a **String** by default. `$sum` ignores non-numeric values, so the total comes out 0. Store money as **Decimal128**, or as an integer in minor units.

| Stored as | `$sum` | Note |
|---|---|---|
| String `"19.99"` | Ignored | Default in 4.x |
| Decimal128 | Correct | Decimal number |
| Long | Correct | `1999` cents |

**3 points to say:**

1. `BigDecimal` becomes a String in 4.x.
2. `$sum` ignores non-numeric values.
3. Use Decimal128 or a long.

## 1. Why is the total 0?

```js
db.payments.findOne()
// { _id: 1, userId: 7, amount: "19.99" }

db.payments.aggregate([
  { $group: { _id: "$userId", total: { $sum: "$amount" } } }
])
// { _id: 7, total: 0 }
```

Every `amount` is a String, so `$sum` has no number to add. No error is raised, so the bug easily reaches the revenue report.

## 2. How do you fix it in Java?

```java
@Document("payments")
class Payment {
  @Field(targetType = FieldType.DECIMAL128)
  BigDecimal amount;
}
```

From 4.5 you can configure how `BigDecimal` is stored for the whole app. The default differs between versions, so check your version.

Another way: store a `long` in minor units, like a `BIGINT` column in SQL.

## 3. What about old data?

Changing the annotation only affects documents written afterwards. Old documents are still Strings, so you need a migration that changes the type.

Until then the collection holds both types and `$sum` adds only the numeric ones: a total that is too low, with no error.

## Follow-up questions

- **Why not `double`?** A double is binary and cannot hold 0.1 exactly. Add many of them and the total drifts.
- **How do you find documents that are still Strings?** `{ amount: { $type: "string" } }`.
- **How do you block it at the source?** Schema validation: `amount` must have `bsonType: "decimal"`.
- **Trap:** "We use `BigDecimal` in Java, so money is safe." The Java type and the type stored in the database are two different things.
