---
title: "A MyBatis mapper interface has no implementing class, so who runs the SQL? How do namespace and id fit together?"
level: junior
access: pro
order: 610
subtopic: mybatis
tags: [mybatis, mapper, proxy, spring-boot]
posts: [mybatis-co-ban-spring-boot]
related: [mybatis-dynamic-sql-xml-vs-annotation, mybatis-resulttype-vs-resultmap, jpa-vs-hibernate-vs-jdbc-mybatis]
quiz:
  question: "Calling `userMapper.findById(7)` throws `Invalid bound statement (not found)`. What is the most common cause?"
  options:
    - "The `users` table has no row with id 7"
    - "There is no `UserMapperImpl` class implementing the interface"
    - "The XML `namespace` or `id` does not match the interface and method"
    - "The connection pool has run out of idle connections"
  answer: 2
  why: "MyBatis looks up the SQL by the key `namespace.id`. One wrong letter, or an XML file outside `mapper-locations`, and it is not found. No implementing class is needed: the proxy does that job."
  wrong:
    - "With no matching row the method just returns `null`. This error happens before any SQL runs."
    - "A mapper needs no implementing class: MyBatis creates a proxy for the interface at runtime."
    - "An exhausted pool gives a timeout while getting a connection. This error says MyBatis could not find the SQL statement."
---

## Short answer

MyBatis creates a **proxy** (a stand-in object) for the interface. When you call a method, the proxy looks up the SQL by the key **`namespace` + `id`** and runs it.

```mermaid
flowchart TD
  C["userMapper.findById(7)"] --> P["Proxy created by MyBatis"]
  P --> K["Key: com.shop.UserMapper.findById"]
  K --> X["SQL in UserMapper.xml"]
  X --> D["SqlSession runs it, returns User"]
```

**3 points to say:**

1. No implementing class; the proxy does the work.
2. `namespace` is the interface's full name, `id` is the method name.
3. Spring Boot finds mappers via `@Mapper` or `@MapperScan`.

## 1. What does the proxy do when you call a method?

Like a switchboard: you ask for a department, the operator looks it up and connects you. The proxy looks up the SQL by interface and method name.

```xml
<mapper namespace="com.shop.UserMapper">         <!-- the interface's full name -->
  <select id="findById" resultType="User">        <!-- id = method name -->
    SELECT id, user_name FROM users WHERE id = #{id}
  </select>
</mapper>
```

## 2. How does Spring Boot wire mappers into the app?

- **Starter**: `mybatis-spring-boot-starter` builds the `SqlSessionFactory` from the `DataSource`.
- **Scanning**: interfaces marked `@Mapper`, or `@MapperScan("com.shop.mapper")` for a whole package.
- **Finding XML**: `mybatis.mapper-locations: classpath:mapper/*.xml`.
- **Injection**: a mapper is a bean like any other.

## 3. How do you fix `Invalid bound statement (not found)`?

Check in this order:

1. `namespace` matches the interface's full name.
2. `id` matches the method name, case included.
3. The XML file is inside `mapper-locations` and packed into the jar.

## Follow-up questions

- **Can two methods share a name (overloads)?** Avoid it. The key only holds the method name, so give them different names.
- **One method with both `@Select` and XML?** MyBatis fails at startup with a duplicate key.
- **Trap:** "A mapper holds a connection for the app's whole life." Each call borrows one via `SqlSessionTemplate` and returns it to the pool.
