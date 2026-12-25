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

An N+1 **doesn't turn tests red**; it only gets slow with real data. Guard it with a **query-count test**: seed many rows, assert a **fixed** statement count.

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

## 1. How do you count statements?

Like a water meter: nobody sees a dripping tap, but the meter shows it.

- **Hibernate Statistics**: set `hibernate.generate_statistics=true` and read `getPrepareStatementCount()`. Built in, counts only what Hibernate runs.
- **datasource-proxy**: wraps the `DataSource` and counts every statement, `JdbcTemplate` included.
- **p6spy**: logs each statement; better for eyeballing than for asserts.

## 2. What does the test look like?

```java
@Test
void listRecentOrdersUsesFixedQueries() {
    seedOrders(20);                               // 20 orders, 3 items each
    stats.clear();                                // emf.unwrap(SessionFactory.class).getStatistics()
    orderService.listRecent();
    assertThat(stats.getPrepareStatementCount()).isLessThanOrEqualTo(2);  // N+1 gives 21
}
```

Run it against a real DB (`@DataJpaTest` + Testcontainers) so the SQL matches prod.

## 3. What about code the tests don't cover?

- Turn statistics on in staging: Hibernate logs "Session Metrics" with the JDBC statement count per session.
- An APM (Sentry, Datadog…) flags requests that run the same SELECT many times.

## Follow-up questions

- **What threshold?** Exactly today's count; anyone who adds a query turns the test red and has to look again.
- **Statistics in prod?** They cost a little; usually only on in tests and staging.
- **Trap:** "The test passes with 1 row, so there's no N+1." One row makes N+1 just 2 statements; see [what N+1 is](https://steelreed.com/en/interview/jpa-hibernate/jpa-n-plus-one-problem/).
