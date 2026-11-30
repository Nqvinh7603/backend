---
title: "Derived query, @Query/JPQL và @Modifying trong Spring Data JPA dùng khi nào?"
level: mid
access: free
order: 430
subtopic: spring-data-queries
tags: [spring-data-jpa, jpql, query]
posts: [orm-va-jpa-phan-2, orm-va-jpa]
related: [jpa-dirty-checking-flush-commit, jpa-entity-vs-dto-api-response]
---

## Trả lời ngắn

**Derived query** sinh truy vấn từ tên method (`findByEmailAndStatus`), hợp với điều kiện đơn giản. Tên dài quá 2–3 điều kiện, cần join, `OR` phức tạp, aggregate hay projection thì chuyển sang **`@Query`** với **JPQL** (truy vấn trên entity và field Java) hoặc native SQL. **`@Modifying`** bắt buộc cho `@Query` UPDATE/DELETE, và có tác dụng phụ: **bỏ qua persistence context**.

## 1. JPQL khác SQL ở đâu?

- Viết theo **tên entity và field**: `select o from Order o where o.customer.id = :id`.
- Có **tính đa hình**, tự dịch sang dialect của DB.
- Không dùng được tính năng riêng của DB (window function nâng cao, `ON CONFLICT`, toán tử JSON): khi đó dùng `nativeQuery = true`.

## 2. Bulk update viết thế nào?

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from and o.createdAt < :before")
int expire(Status from, Status to, Instant before);   // trả số dòng bị đổi
```

Phải chạy trong transaction (`@Transactional`).

## 3. Bulk update có tác dụng phụ gì?

- **Entity trong context giữ giá trị cũ**: dùng `clearAutomatically`.
- **Thay đổi chưa flush có thể mất khi clear**: dùng `flushAutomatically`.
- **Không tăng `@Version`** (trừ khi tự `set o.version = o.version + 1`).
- **Không chạy `@PreUpdate`**, không cascade, không cập nhật đúng second-level cache theo từng entity.

## 4. Có bị SQL injection không?

- **Bind tham số** (`:status`, `?1`): an toàn, vì Hibernate dùng `PreparedStatement`.
- **Nối chuỗi** vào JPQL/native (`"... where name = '" + name + "'"`): bị injection.
- **Tên cột sort từ request** không qua whitelist: cũng bị.

## Tóm tắt

- Derived query cho điều kiện đơn giản.
- `@Query` JPQL cho join, aggregate, projection; native cho tính năng riêng DB.
- `@Modifying` cho UPDATE/DELETE, bỏ qua persistence context.
- Luôn bind tham số, whitelist cột sort.

## Câu hỏi nối tiếp

- **Lọc động nhiều điều kiện?** `Specification`/Criteria hoặc Querydsl, thay vì hàng chục method `findBy…`.
- **Phân trang kèm `JOIN FETCH` collection?** Hibernate phân trang trong bộ nhớ (cảnh báo HHH90003004).
- **Derived delete (`deleteByStatus`) có phải bulk không?** Không: nó load từng entity rồi xoá từng cái; muốn một câu thì dùng `@Modifying @Query`.
- **JPQL hay native query?** Ưu tiên JPQL: Spring Data dựng thử câu `@Query` JPQL lúc khởi động nên sai tên field là app không lên (fail fast). Native chỉ lỗi lúc chạy, gắn chặt một DB; dùng khi cần tính năng riêng của DB hoặc đã đo thấy nhanh hơn.
- **Bẫy:** "Dùng ORM là miễn nhiễm SQL injection." Chỉ khi luôn bind tham số.
