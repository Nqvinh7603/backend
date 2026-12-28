---
title: "You fixed an N+1. How do you stop it from coming back a few sprints later?"
level: mid
access: pro
order: 550
subtopic: queries-performance
tier: extended
tags: [n-plus-one, testing, hibernate-statistics, performance]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-n-plus-one-problem, jpa-entitygraph-vs-join-fetch, jpa-fetch-type-lazy-vs-eager, spring-boot-slice-tests]
quiz:
  question: "A query-count test for `GET /orders` seeds only 1 order and asserts at most 2 statements. Why can it still let an N+1 slip through?"
  options:
    - "With 1 order, N+1 produces just 2 statements, same as the correct query"
    - "Hibernate cannot count the SELECTs triggered by lazy associations"
    - "Hibernate statistics only count INSERT and UPDATE statements"
    - "Query-count tests only give correct numbers when run in production"
  answer: 0
  why: "N+1 is 1 list query plus N child queries. N = 1 gives 2 statements, the same as the correct version. Seed many rows so the count grows with N and shows up."
  wrong:
    - "A lazy association's SELECT goes through JDBC like any other statement, so the counter sees it."
    - "Statistics count every prepared statement, SELECTs included; the gap is the tiny seed data."
    - "Counting SQL works fine in a test against a real DB or Testcontainers; you only need to seed enough rows."
---

## Short answer

Functional tests stay green with an N+1, because the data returned is correct. To guard against it, write a query-count test: seed many rows and assert a fixed number of statements.

```mermaid
flowchart TD
  A["Seed 20 orders"] --> B["Call the service / endpoint"]
  B --> C["Count SQL statements"]
  C --> D{"≤ 2 statements?"}
  D -->|"yes"| E["Pass"]
  D -->|"no"| F["Fail: a query repeats"]
```

**3 points to say:**

1. Functional tests don't see N+1.
2. The count must not grow with the number of rows.
3. Staging and prod: the APM flags repeated SELECTs.

## 1. Functional tests can't detect an N+1

A PR adds the customer name to the order list. The code calls `order.getCustomer().getName()` in a loop, the JSON is right and CI is green. A dev machine has a handful of orders, so nothing feels slow. In production a page of 20 orders runs 1 query for the list and up to 20 more for the customers.

## 2. Counting SQL statements with Hibernate Statistics

Set `hibernate.generate_statistics=true` in the test config and read the counter:

```java
@Test
void listRecentOrdersUsesFixedQueries() {
    seedOrders(20);                               // 20 orders, 3 items each
    em.flush(); em.clear();                       // otherwise orders stay in the context and hide the N+1
    stats.clear();                                // emf.unwrap(SessionFactory.class).getStatistics()
    orderService.listRecent();
    assertThat(stats.getPrepareStatementCount()).isLessThanOrEqualTo(2);  // N+1 gives 21
}
```

Run it against a real DB (`@DataJpaTest` with Testcontainers) so the SQL matches production. With 1 seeded order an N+1 also runs just 2 statements and the test passes, so seed many.

Statistics count only what Hibernate runs. If the service also uses `JdbcTemplate`, switch to datasource-proxy, which wraps the `DataSource` and counts every statement. p6spy logs each statement and is better for reading by eye.

## 3. Watching for repeated SELECTs in staging and production

Not every endpoint has a query-count test. In staging, turn statistics on so Hibernate logs "Session Metrics" with the JDBC statement count of each session. In production, an APM such as Sentry or Datadog flags requests that run the same SELECT many times.

## Follow-up questions

- **What threshold?** Exactly today's count. Anyone who adds a query turns the test red and has to look again.
- **Statistics in prod?** Possible, at a small cost; usually they are on only in tests and staging.
- **Trap:** Forget `em.clear()` after seeding and the entities come from memory, so the test passes while the code still has an [N+1](https://steelreed.com/en/interview/jpa-hibernate/jpa-n-plus-one-problem/).
