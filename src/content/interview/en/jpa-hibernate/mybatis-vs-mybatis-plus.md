---
title: "How does MyBatis differ from MyBatis-Plus? When do you use which?"
level: junior
access: free
order: 200
tags: [mybatis, mybatis-plus, orm]
posts: [orm-va-jpa]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, mybatis-dynamic-sql-xml-vs-annotation, mybatis-resulttype-vs-resultmap]
---

## Short answer

**MyBatis** is a **SQL mapper**: you write the SQL (XML or annotations) and MyBatis binds parameters and maps results into objects. **MyBatis-Plus** is an extension that runs **on top of** MyBatis: extend `BaseMapper<T>` and you get single-table CRUD, plus `LambdaQueryWrapper` for building conditions in code, a pagination plugin and soft delete with `@TableLogic`. Performance is the same because MyBatis is still underneath, and the two **can be mixed** in one mapper.

## 1. How does each write the same CRUD?

```java
// MyBatis: one SQL statement per operation
@Select("SELECT * FROM users WHERE id = #{id}") User selectById(Long id);

// MyBatis-Plus: extend it and get insert, selectById, updateById, deleteById...
@Mapper interface UserMapper extends BaseMapper<User> {}
userMapper.selectList(new LambdaQueryWrapper<User>()
    .like(name != null, User::getName, name)       // condition added only when name != null
    .eq(User::getStatus, Status.ACTIVE));
```

`User::getName` is a method reference: rename the field and the IDE flags it immediately; a string in XML wouldn't.

## 2. Where do they differ?

| Feature | MyBatis | MyBatis-Plus |
|---|---|---|
| Single-table CRUD | Hand-written | Built in via `BaseMapper` |
| Dynamic conditions | `<if>`, `<where>` in XML | `LambdaQueryWrapper` |
| Pagination | Write `LIMIT` + `COUNT` yourself | `PaginationInnerInterceptor` |
| Soft delete | Add `deleted = 0` yourself | `@TableLogic` |
| Complex multi-table queries | Strongest | Still hand-written SQL |

## 3. How do you choose?

- **Many simple CRUD tables, need speed**: MyBatis-Plus for CRUD, hand-written SQL for reports.
- **SQL-strong team, mostly complex queries**: plain MyBatis, every SQL statement readable in one place.
- **Relationship-heavy domain needing dirty checking**: consider JPA instead of either.

## 4. What traps does MyBatis-Plus have?

- **`@TableLogic` only applies to MP-generated statements**: hand-written XML SQL must add `deleted = 0` itself.
- **Wrappers in services** scatter query logic across the business layer, hard to find and review; keep them in the mapper or repository.
- **Update/delete with an empty wrapper** becomes a statement over **the whole table**; enable `BlockAttackInnerInterceptor` to block it.

## Summary

- MyBatis: hand-written SQL, result mapping.
- MyBatis-Plus: built-in CRUD, wrappers, pagination, soft delete, on top of MyBatis.
- They mix: CRUD via `BaseMapper`, complex SQL by hand.
- Watch soft delete in hand-written SQL and updates without conditions.

## Follow-up questions

- **How does MyBatis-Plus generate ids?** `@TableId(type = IdType.ASSIGN_ID)` generates Snowflake-style ids in the application; `AUTO` uses the auto-increment column.
- **How does MP pagination work?** The interceptor rewrites the SQL: adds a dialect-specific `LIMIT` and runs an extra `COUNT` query.
- **Compared with JPA?** MyBatis has no persistence context, implicit lazy loading or dirty checking: less "magic", but you handle updates yourself.
- **Trap:** "MyBatis-Plus can fully replace hand-written SQL." Multi-table queries and complex aggregates should still be written as SQL.
