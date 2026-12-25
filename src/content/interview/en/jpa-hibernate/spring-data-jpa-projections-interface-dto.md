---
title: "What is a projection in Spring Data JPA? How does an interface projection differ from a DTO projection?"
level: mid
access: pro
order: 450
subtopic: spring-data-queries
tags: [spring-data-jpa, projection, dto]
posts: [dto-response-va-validation-rest-spring]
related: [jpa-entity-vs-dto-api-response, spring-data-jpa-derived-query-jpql-modifying, jpa-n-plus-one-problem]
quiz:
  question: "An interface projection has `@Value(\"#{target.firstname + ' ' + target.lastname}\") String getFullName()`. How does Spring Data treat the query?"
  options:
    - "It selects only the `firstname` and `lastname` columns"
    - "It fails because a projection may not use `@Value`"
    - "It computes `fullName` inside the SQL statement"
    - "It cannot optimize: the expression may use any field of the entity"
  answer: 3
  why: "A projection with `@Value` is an open projection. The SpEL expression can read any attribute of the entity, so Spring Data cannot know in advance which columns are needed and cannot narrow the query."
  wrong:
    - "Only a closed projection, where every getter matches an entity property, gets its columns narrowed."
    - "`@Value` on a projection getter is valid; it makes the projection open."
    - "The SpEL expression runs in Java on the loaded object, not in SQL."
---

## Short answer

A projection lets a repository return **part of the data** instead of the whole entity. Interface projection: you declare getters and Spring creates a proxy. DTO projection: a class or record that receives the data through its constructor, with no proxy.

| | Interface | DTO / record |
|---|---|---|
| Declared as | Getters | Constructor |
| Proxy | Yes | No |
| Nested projections | Yes | No |

**3 points to say:**

1. Fetch only the columns you need.
2. Only closed projections get an optimized query.
3. A record is the shortest DTO projection.

## 1. What does the code look like?

```java
interface NamesOnly {                 // interface projection
    String getFirstname();
    String getLastname();
}

record NameDto(String firstname, String lastname) { }   // DTO projection

interface PersonRepository extends Repository<Person, UUID> {
    List<NamesOnly> findByLastname(String lastname);
    List<NameDto> findByFirstname(String firstname);
}
```

## 2. Closed versus open projections?

- **Closed:** every getter matches a property of the entity. Spring Data knows which columns are needed and can optimize the query.
- **Open:** a getter uses `@Value` with SpEL to compute a new value. No optimization is possible.

## 3. When do you use one?

For read-only APIs: lists, search boxes, reports. To change data, load the entity.

## Follow-up questions

- **What is a dynamic projection?** The method takes an extra `Class<T> type`, and the caller picks the return type at runtime.
- **What if the DTO has several constructors?** Mark the one to use with `@PersistenceCreator`.
- **Trap:** "A nested projection also fetches just a few columns." A nested property that needs a join pulls in the whole child entity.
