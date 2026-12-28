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

At startup MyBatis creates a proxy (a stand-in object) for the interface. When you call a method, the proxy joins `namespace` and `id` into a key, looks up the SQL under that key and runs it.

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

## 1. The proxy finds SQL by `namespace` and `id`

In the debugger, the class of `userMapper` is called something like `$Proxy…`, which you never wrote. The proxy takes the call, joins the interface name and the method name into `com.shop.UserMapper.findById`, and looks for the SQL stored under exactly that key:

```xml
<mapper namespace="com.shop.UserMapper">         <!-- the interface's full name -->
  <select id="findById" resultType="User">        <!-- id = method name -->
    SELECT id, user_name FROM users WHERE id = #{id}
  </select>
</mapper>
```

The 7 is bound to `#{id}` and the row is mapped to a `User`. If there is no row, the method returns `null`.

## 2. How Spring Boot registers mappers as beans

`mybatis-spring-boot-starter` takes the existing `DataSource` and builds a `SqlSessionFactory`. It then scans for interfaces marked `@Mapper` and registers each as a bean, so a service injects a mapper like anything else. With many mappers, one `@MapperScan("com.shop.mapper")` covers the whole package.

If the XML files live outside the interface's package, say where: `mybatis.mapper-locations: classpath:mapper/*.xml`.

## 3. Fixing `Invalid bound statement (not found)`

The app starts normally and this error only appears when the method is called. It says MyBatis has no SQL under that key, so nothing has been sent to the DB yet. Check in this order:

1. `namespace` matches the interface's full name. Moving a package and forgetting the XML is a common cause.
2. `id` matches the method name, case included.
3. The XML file is inside `mapper-locations` and packed into the jar.

## Follow-up questions

- **Can two methods share a name (overloads)?** Avoid it. The key only holds the method name, so give them different names.
- **One method with both `@Select` and XML?** MyBatis fails at startup with a duplicate key.
- **Trap:** Thinking that because the mapper bean lives as long as the app, it holds a connection that long too. Outside a transaction, each call borrows one through `SqlSessionTemplate` and returns it to the pool.
