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

A projection lets a repository return a few columns instead of the whole entity. Declare it as an interface and Spring creates a proxy; declare it as a record or class and the data goes through the constructor.

| | Interface | DTO / record |
|---|---|---|
| Declared as | Getters | Constructor |
| Proxy | Yes | No |
| Nested projections | Yes | No |

**3 points to say:**

1. Fetch only the columns you need.
2. Only closed projections get an optimized query.
3. A record is the shortest DTO projection.

## 1. Select only needed columns with an interface or record

The `person` table has 30 columns, and the search suggestions show only first and last name. Returning `List<Person>` reads all 30 columns and throws away 28. Declare just the two properties and the SELECT has two columns:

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

Reach for the record first. There is no proxy, it prints readably in logs, and a test can build one with `new`. Keep the interface for when you need nested projections.

## 2. Closed projections vs open projections

When every getter matches a property of the entity (a closed projection), Spring Data knows exactly which columns to select. Add a `getFullName()` getter with `@Value("#{target.firstname + ' ' + target.lastname}")` and it becomes an open projection. That expression could read any field of `target`, so Spring Data loads the full entity and computes the value in Java.

To join the names and keep the query small, write a method on the record or a `default` method on the interface.

## 3. When to use a projection and when to load the entity

Lists, search boxes and reports are all good fits. Hibernate doesn't track changes on a projection, so to modify data you have to load the entity.

## Follow-up questions

- **What is a dynamic projection?** The method takes an extra `Class<T> type`, and the caller picks the return type at runtime.
- **What if the DTO has several constructors?** Mark the one to use with `@PersistenceCreator`.
- **Trap:** `getAddress().getCity()` looks like one column, but the nested property needs a join, so the whole `Address` entity comes along.
