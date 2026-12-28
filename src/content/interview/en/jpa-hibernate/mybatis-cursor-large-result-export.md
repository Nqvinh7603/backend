---
title: "Exporting a 2-million-row report with MyBatis without running out of memory: Cursor, fetchSize or keyset?"
level: senior
access: max
order: 690
subtopic: mybatis
tags: [mybatis, cursor, fetch-size, memory, export]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [mybatis-pagination-pagehelper-keyset, mybatis-spring-transaction-sqlsessiontemplate]
quiz:
  question: "A mapper returns `Cursor<Order>` to export 2 million rows, but the calling service has no `@Transactional`. What happens?"
  options:
    - "It works, just a little slower"
    - "The cursor closes as soon as the mapper returns, so reading fails"
    - "MyBatis silently switches to loading everything into a `List`"
    - "The DB opens a new transaction for every row read"
  answer: 1
  why: "Without a transaction, `SqlSessionTemplate` closes the session right after the call, and the cursor with it. `@Transactional(readOnly = true)` keeps the session alive for the whole read."
  wrong:
    - "With no transaction the session closes right after the mapper call and the cursor with it, so the read loop fails, not just slows."
    - "MyBatis does not change the return type: a mapper declared with `Cursor` gives a `Cursor`, only an already closed one."
    - "The DB opens no transaction per row; a cursor needs one connection held open while reading, and that one was already released."
---

## Short answer

Returning a `List` puts all 2 million objects on the heap. Use a `Cursor` to read gradually, set `fetchSize`, and keep a transaction open until the read is done.

| Approach | Memory | Note |
| --- | --- | --- |
| `List<Order>` | all 2 million rows | easy `OutOfMemoryError` |
| `Cursor<Order>` | a few thousand rows | needs an open transaction |
| Keyset in chunks of 5,000 | one chunk | no long-held connection |

**3 points to say:**

1. A cursor reads gradually instead of loading everything.
2. `fetchSize` sets how many rows the driver pulls per trip.
3. PostgreSQL and MySQL each need specific settings to truly stream.

## 1. Read row by row with `Cursor` and write to a file

The export job calls a mapper that returns `List<Order>`. The heap climbs and ends in an `OutOfMemoryError` before the CSV has a single line. With a `Cursor`, each row is written to the file and then dropped:

```java
@Transactional(readOnly = true)
public void export(Writer out) {
  try (Cursor<Order> c = orderMapper.streamAll()) {
    c.forEach(o -> writeCsv(out, o));   // heap barely grows
  }
}
```

Keep the `@Transactional`. Without it the session closes as soon as the mapper returns, the cursor closes with it, and the `forEach` fails.

## 2. Configure `fetchSize` so the driver really streams

If the heap fills up even with a `Cursor`, look at the driver. PostgreSQL's streams only inside a transaction (`autoCommit=false`) with `fetchSize > 0`. MySQL needs `fetchSize = Integer.MIN_VALUE`, or `useCursorFetch=true` in the URL plus a positive `fetchSize`. Set it on the statement: `@Options(fetchSize = 1000)`.

## 3. For long exports, read in chunks with keyset

A cursor holds one connection and one transaction for the whole read. On PostgreSQL a long transaction also stops vacuum from removing old row versions, so tables bloat.

At that point, read 5,000 rows at a time with `WHERE id > ? ORDER BY id LIMIT 5000`. Two million rows become 400 short queries, and after a failure you resume from the last id. The price: edits made between two chunks can slip in.

## Follow-up questions

- **Want a callback instead of a loop?** Use a `ResultHandler`: MyBatis calls you once per row.
- **Returning the file to a user?** Run a background job, write the file to storage and send a link; don't hold an HTTP request for 10 minutes.
- **Trap:** Switch to `Cursor` but forget `fetchSize`, and the driver still loads everything. It only shows on a big production table.
