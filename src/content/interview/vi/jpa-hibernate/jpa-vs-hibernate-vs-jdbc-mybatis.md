---
title: "JPA, Hibernate, JdbcTemplate và MyBatis khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: free
order: 10
tags: [orm, jdbc, hibernate]
posts: [orm-va-jpa]
related: [jpa-persistence-context-first-level-cache, spring-data-jpa-derived-query-jpql-modifying]
---

## Trả lời ngắn

JPA (Jakarta Persistence) là đặc tả: bộ annotation và interface như `EntityManager`. Hibernate là một implementation của JPA, có thêm nhiều tính năng riêng. JdbcTemplate là lớp mỏng trên JDBC: bạn viết SQL, nó lo connection và mapping `ResultSet`. MyBatis nằm giữa: SQL viết tay trong XML/annotation, map kết quả vào object. Chọn JPA cho CRUD theo domain, JdbcTemplate/MyBatis khi SQL phức tạp hoặc cần kiểm soát từng câu.

## Giải thích sâu

| | JPA/Hibernate | JdbcTemplate | MyBatis |
|---|---|---|---|
| Viết SQL | Sinh tự động, JPQL/Criteria | Tự viết | Tự viết, tách khỏi code |
| Trạng thái | Persistence context, dirty checking, lazy loading | Không | Không (chỉ cache đơn giản) |
| Năng suất CRUD | Cao | Thấp | Trung bình |
| Kiểm soát SQL | Thấp, dễ sinh câu bất ngờ | Toàn quyền | Toàn quyền |

ORM giải quyết "object-relational impedance mismatch": quan hệ, kế thừa, identity giữa object và bảng. Cái giá là sự "ma thuật": N+1, flush ngầm, `LazyInitializationException`. Thực tế nhiều team dùng cả hai: Spring Data JPA cho phần ghi theo aggregate, JdbcTemplate hoặc jOOQ cho báo cáo và truy vấn đọc nặng.

Entity JPA cần constructor không tham số (ít nhất `protected`) vì Hibernate tạo instance bằng reflection rồi mới set field, và để tạo proxy lazy (lớp con sinh lúc chạy). Vì lý do proxy, class và method của entity cũng không nên `final`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói rõ "JPA là spec, Hibernate là implementation"; Spring Data JPA là lớp repository nằm trên JPA.
- Ý ghi điểm Senior: chọn theo dạng truy vấn — aggregate ghi dùng ORM, read model/báo cáo dùng SQL thuần (CQRS nhẹ).
- Hỏi tiếp: vì sao entity cần no-arg constructor, vì sao không nên `final`?
- **Hiểu lầm thường gặp:** dùng ORM thì không cần biết SQL. Ngược lại, phải đọc được SQL Hibernate sinh ra (bật `show_sql` hoặc datasource-proxy) mới dùng an toàn.
