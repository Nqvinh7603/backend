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

Returning a `List` puts all 2 million objects on the heap. Use a **`Cursor`** (reads gradually), set **`fetchSize`**, and keep a transaction open while reading.

| Approach | Memory | Note |
| --- | --- | --- |
| `List<Order>` | all 2 million rows | easy `OutOfMemoryError` |
| `Cursor<Order>` | a few thousand rows | needs an open transaction |
| Keyset in chunks of 5,000 | one chunk | no long-held connection |

**3 points to say:**

1. A cursor reads gradually instead of loading everything.
2. `fetchSize` sets how many rows the driver pulls per trip.
3. PostgreSQL and MySQL each need specific settings to truly stream.

## 1. How do you use a Cursor?

Like reading a book page by page instead of photocopying it whole.

```java
@Transactional(readOnly = true)
public void export(Writer out) {
  try (Cursor<Order> c = orderMapper.streamAll()) {
    c.forEach(o -> writeCsv(out, o));   // heap barely grows
  }
}
```

## 2. Why can it still run out of memory with a Cursor?

The driver may still pull the whole result first:

- **PostgreSQL**: streams only inside a transaction (`autoCommit=false`) with `fetchSize > 0`, for example 1,000.
- **MySQL**: needs `fetchSize = Integer.MIN_VALUE`, or `useCursorFetch=true` with a positive `fetchSize`.

Set it on the statement: `@Options(fetchSize = 1000)`.

## 3. When do you pick keyset over a Cursor?

- The export runs for tens of minutes: a cursor holds a connection and a transaction the whole time.
- A long transaction stops PostgreSQL from cleaning up old row versions, so tables bloat.
- Keyset reads chunks of 5,000 with `WHERE id > ?`: each chunk is a short query, and after a failure you resume from the last id.

## Follow-up questions

- **Want a callback instead of a loop?** Use a `ResultHandler`: MyBatis calls you once per row.
- **Returning the file to a user?** Run a background job, write the file to storage, send a link; don't hold an HTTP request for 10 minutes.
- **Trap:** "A `Cursor` always streams." Without the right `fetchSize` the driver still loads everything.
