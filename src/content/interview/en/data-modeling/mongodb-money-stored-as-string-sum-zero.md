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

Spring Data MongoDB 4.x stores `BigDecimal` as a String by default. `$sum` ignores non-numeric values, so the total comes out 0. Store money as Decimal128, or as an integer in minor units.

| Stored as | `$sum` | Note |
|---|---|---|
| String `"19.99"` | Ignored | Default in 4.x |
| Decimal128 | Correct | Decimal number |
| Long | Correct | `1999` cents |

**3 points to say:**

1. `BigDecimal` becomes a String in 4.x.
2. `$sum` ignores non-numeric values.
3. Use Decimal128 or a long.

## 1. `$sum` returns 0 because `amount` is a String

The 19.99 payment is right there in `payments`, yet the revenue report for user 7 shows 0. Open the document in the database and you'll notice the quotes around the amount:

```js
db.payments.findOne()
// { _id: 1, userId: 7, amount: "19.99" }

db.payments.aggregate([
  { $group: { _id: "$userId", total: { $sum: "$amount" } } }
])
// { _id: 7, total: 0 }
```

`amount` is a String, so `$sum` quietly skips it. No error is raised, so the 0 goes straight into the report.

## 2. Storing `BigDecimal` as Decimal128

```java
@Document("payments")
class Payment {
  @Field(targetType = FieldType.DECIMAL128)
  BigDecimal amount;
}
```

Since 4.5 you can also set it once for the whole app through `BigDecimalRepresentation`. In 5.x Spring Data no longer picks a default for you, so you have to declare one; choose `DECIMAL128`.

The other way is a `long` in minor units, where $19.99 becomes `1999`. It adds up exactly, but every place that displays it has to remember to divide.

## 3. Migrating old documents from String to Decimal128

The annotation only affects later writes, so existing data needs a migration that changes the type. Until it finishes, the collection holds both types and `$sum` adds only the numeric ones. The total is now too low but no longer 0, which is even harder to notice.

## Follow-up questions

- **Why not `double`?** A double is binary and cannot hold 0.1 exactly. In Java, `0.1 + 0.2` gives `0.30000000000000004`.
- **How do you find documents that are still Strings?** `{ amount: { $type: "string" } }`.
- **How do you block it at the source?** Schema validation: `amount` must have `bsonType: "decimal"`.
- **Trap:** Seeing `BigDecimal` in the Java class and trusting the money. The mapping decides the type in the database, so open a document and look.
