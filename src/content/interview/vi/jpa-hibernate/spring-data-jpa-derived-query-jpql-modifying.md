---
title: "Derived query, @Query/JPQL và @Modifying trong Spring Data JPA dùng khi nào?"
level: mid
access: free
order: 120
tags: [spring-data-jpa, jpql, query]
posts: [orm-va-jpa-phan-2, orm-va-jpa]
related: [jpa-dirty-checking-flush-commit, jpa-entity-vs-dto-api-response]
---

## Trả lời ngắn

Derived query sinh câu truy vấn từ tên method (`findByEmailAndStatus`), hợp với điều kiện đơn giản. Khi tên dài quá 2–3 điều kiện, cần join, `OR` phức tạp, aggregate hay projection, chuyển sang `@Query` với JPQL (truy vấn trên entity và field Java) hoặc native SQL. `@Modifying` bắt buộc cho `@Query` UPDATE/DELETE và có tác dụng phụ: bỏ qua persistence context.

## Giải thích sâu

JPQL khác SQL: viết theo tên entity và field (`select o from Order o where o.customer.id = :id`), có tính đa hình và tự dịch sang dialect của DB. Không dùng được tính năng riêng của DB (window function nâng cao, `ON CONFLICT`, JSON operator) → khi đó dùng `nativeQuery = true`.

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from and o.createdAt < :before")
int expire(Status from, Status to, Instant before);
```

Tác dụng phụ của bulk update:

- Chạy thẳng xuống DB, entity managed trong context vẫn giữ giá trị cũ → dùng `clearAutomatically`.
- Thay đổi chưa flush có thể bị mất khi clear → `flushAutomatically`.
- Không tăng `@Version` (trừ khi tự `set o.version = o.version + 1`), không chạy lifecycle callback/`@PreUpdate`, không cascade, không cập nhật second-level cache đúng từng entity.
- Cần chạy trong transaction (`@Transactional`).

SQL injection: tham số binding (`:status`, `?1`) với Hibernate là an toàn vì dùng `PreparedStatement`. Vẫn bị injection nếu nối chuỗi vào JPQL/native (`"... where name = '" + name + "'"`), hoặc nhận tên cột sort từ request không qua whitelist.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: lọc động nhiều điều kiện dùng `Specification`/Criteria hoặc Querydsl thay vì hàng chục method `findBy…`.
- Hỏi tiếp: phân trang với `JOIN FETCH` collection có vấn đề gì? Hibernate phân trang trong bộ nhớ (cảnh báo HHH90003004).
- **Hiểu lầm thường gặp:** dùng ORM là miễn nhiễm SQL injection. Chỉ khi luôn bind tham số.
