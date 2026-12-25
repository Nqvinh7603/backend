---
title: "JPA & Hibernate"
description: "Persistence context, dirty checking, relationships and fetch types, N+1, LazyInitializationException and JSON mapping."
order: 110
concise: true
subtopics:
  - id: setup-mapping
    title: "Choosing a tool and basic mapping"
    description: "JPA, JDBC or MyBatis, primary keys, schema management and storing enums."
  - id: persistence-context
    title: "The persistence context"
    description: "First-level cache, entity states, dirty checking, flush and entity equality."
  - id: relationships
    title: "Entity relationships"
    description: "Owning side, cascades, many-to-many and inheritance."
  - id: spring-data-queries
    title: "Spring Data: paging, DTOs and queries"
    description: "Pageable, DTOs instead of entities, derived queries, JPQL and Specifications."
  - id: queries-performance
    title: "Fetching and performance"
    description: "LAZY vs EAGER, N+1, open-session-in-view, JOIN FETCH and batch inserts."
  - id: mybatis
    tier: extended
    title: "MyBatis"
    description: "Mappers, dynamic SQL, resultMap, N+1, batch inserts, paging, transactions and caching."
---
