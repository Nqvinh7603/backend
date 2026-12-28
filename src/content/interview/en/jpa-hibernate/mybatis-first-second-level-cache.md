---
title: "How do MyBatis first- and second-level caches differ? When does a cache return wrong data?"
level: senior
access: pro_only
order: 700
subtopic: mybatis
tags: [mybatis, cache, first-level-cache, second-level-cache]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [jpa-persistence-context-first-level-cache, mybatis-spring-transaction-sqlsessiontemplate]
quiz:
  question: "The app runs 3 instances and `ProductMapper.xml` has `<cache/>`. Instance 1 updates a price. What does instance 2 read?"
  options:
    - "The new price, because `update` clears the cache on every instance"
    - "An error, because the second-level cache cannot run on several instances"
    - "The new price, because the second-level cache lives in one transaction"
    - "Possibly the old price, because each instance keeps its own in-memory cache"
  answer: 3
  why: "By default the second-level cache lives in each instance's heap. `update` only clears the cache on the instance that ran it; the others keep serving the old price, because a default `<cache/>` never expires (no `flushInterval`)."
  wrong:
    - "`update` clears the namespace cache only on the instance that ran it; the other instances are told nothing."
    - "Several instances run fine with no error; each just keeps its own cache, and those can disagree."
    - "Living within one transaction describes the first-level cache. The second-level cache lives per namespace, across sessions and transactions."
---

## Short answer

The first-level cache lives in one `SqlSession` (with Spring, one transaction) and is always on. The second-level cache is shared per namespace, is enabled with `<cache/>`, and easily serves stale data.

| | First level | Second level |
| --- | --- | --- |
| Scope | one `SqlSession` | one namespace, whole app |
| Default | on | off |
| Cleared by | insert/update/delete, commit | insert/update/delete in the same namespace |

**3 points to say:**

1. The first level only matters inside a transaction.
2. The second level lives in each instance's heap.
3. With several instances, turn the second level off.

## 1. Two calls to `findById(7)`, one query at the DB

The second call in the same transaction gets the earlier result from the first-level cache. That is usually fine, unless something changed the row in between without MyBatis knowing:

```java
@Transactional
void check() {
  mapper.findById(7);   // SQL runs: stock = 5
  jdbc.update("UPDATE product SET stock = 0 WHERE id = 7");
  mapper.findById(7);   // no SQL: still stock = 5
}
```

`JdbcTemplate` writes straight to the DB, so the cache is not cleared. When you need the fresh number, put `flushCache="true"` on that `select`, or switch `localCacheScope` to `STATEMENT` for the whole app.

## 2. Instance 1 changes the price, instance 2 keeps selling at the old one

By default the second-level cache sits in each JVM's heap. An `update` on instance 1 clears only instance 1's cache. Instance 2 is told nothing, and a default `<cache/>` never expires, so the old price can stay there for a long time.

A single instance can be wrong too. When `OrderMapper` updates the `product` table, `ProductMapper`'s cache is untouched because the two have different namespaces. The same goes for a DBA editing by hand or another job writing straight to the DB.

## 3. A table of provinces is a fair use

The second level suits lookup tables that almost never change, such as provinces or bank codes, in a single-instance app. Elsewhere prefer Redis with `@Cacheable`: every instance reads from one place, entries have a TTL, and writes delete the key.

## Follow-up questions

- **When does the second level get data?** When the session commits or closes.
- **Compared with Hibernate?** The first level is like the persistence context, but MyBatis has no dirty checking.
- **Trap:** Adding `<cache/>` while the app has one instance, then forgetting it. Once you scale to three, users reload the page and watch the price flip back and forth.
