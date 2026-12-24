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

The **first-level cache** lives in one `SqlSession` (with Spring: one transaction) and is always on. The **second-level cache** is shared per namespace, must be enabled with `<cache/>`, and easily serves stale data.

| | First level | Second level |
| --- | --- | --- |
| Scope | one `SqlSession` | one namespace, whole app |
| Default | on | off |
| Cleared by | insert/update/delete, commit | insert/update/delete in the same namespace |

**3 points to say:**

1. The first level only matters inside a transaction.
2. The second level lives in each instance's heap.
3. With several instances, turn the second level off.

## 1. When does the first level return wrong data?

Like checking a price in notes you copied earlier instead of the original price list.

```java
@Transactional
void check() {
  mapper.findById(7);   // SQL runs: stock = 5
  jdbc.update("UPDATE product SET stock = 0 WHERE id = 7");
  mapper.findById(7);   // no SQL: still stock = 5
}
```

Fix: `flushCache="true"` on the `select`, or `localCacheScope: STATEMENT`.

## 2. When does the second level return wrong data?

- **Several instances**: each has its own cache; an update on one does not clear the others.
- **Another namespace**: `OrderMapper` updating the `product` table does not clear `ProductMapper`'s cache.
- **Writes from outside the app**: a DBA editing by hand, another job writing straight to the DB.

## 3. When do you turn the second level on?

For lookup tables that almost never change (provinces, bank codes) in a single-instance app. Otherwise use Redis + `@Cacheable` with a TTL, and delete the key on writes.

## Follow-up questions

- **When does the second level get data?** When the session commits or closes, not right after the `select`.
- **Compared with Hibernate?** The first level is like the persistence context, but MyBatis has no dirty checking.
- **Trap:** "The second level is shared across instances." By default it lives in one JVM's heap.
