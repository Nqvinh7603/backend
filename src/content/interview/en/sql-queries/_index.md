---
title: "SQL & Query Tuning"
description: "SQL statements, joins, NULLs, window functions, CTEs, indexes, reading execution plans, pagination and connection pools."
order: 100
concise: true
subtopics:
  - id: sql-basics
    title: "SQL basics"
    description: "DDL/DML, keys, execution order, GROUP BY, UNION, views, stored procedures and triggers."
  - id: joins-subqueries
    title: "JOINs, NULLs and subqueries"
    description: "JOIN types, ON vs WHERE, fan-out, NULL traps, EXISTS vs IN."
  - id: window-cte-classics
    title: "Window functions, CTEs and classic queries"
    description: "ROW_NUMBER, CTEs, Nth salary, top-N per group, duplicates, trees."
  - id: indexes
    title: "Indexes"
    description: "B+trees, sargability, composite, covering, clustered, indexing big tables."
  - id: query-tuning
    title: "Reading plans and tuning queries"
    description: "EXPLAIN, row estimates, join algorithms, paging, slow queries and search on big tables."
  - id: connection-pool
    title: "Connection pools"
    description: "HikariCP, pool exhaustion, finding connection leaks and pool sizing."
  - id: oracle
    tier: extended
    title: "Oracle"
    description: "Empty strings are NULL, ROWNUM, VARCHAR2 in bytes, MERGE, DDL that commits, bind variables, undo and ORA-01555, foreign keys without an index."
---
