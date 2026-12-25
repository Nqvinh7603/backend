---
title: "JPA & Hibernate"
description: "Persistence context, dirty checking, quan hệ và fetch type, N+1, LazyInitializationException và ánh xạ JSON."
order: 110
concise: true
subtopics:
  - id: setup-mapping
    title: "Chọn công cụ và mapping cơ bản"
    description: "JPA, JDBC hay MyBatis, primary key, quản lý schema và lưu enum."
  - id: persistence-context
    title: "Persistence context"
    description: "First-level cache, trạng thái entity, dirty checking, flush và equals của entity."
  - id: relationships
    title: "Quan hệ giữa entity"
    description: "Owning side, cascade, many-to-many và kế thừa."
  - id: spring-data-queries
    title: "Spring Data: phân trang, DTO và truy vấn"
    description: "Pageable, trả DTO thay entity, derived query, JPQL và Specification."
  - id: queries-performance
    title: "Fetch và hiệu năng"
    description: "LAZY/EAGER, N+1, open-session-in-view, JOIN FETCH và batch insert."
  - id: mybatis
    tier: extended
    title: "MyBatis"
    description: "Mapper, dynamic SQL, resultMap, N+1, batch insert, phân trang, transaction và cache."
---
