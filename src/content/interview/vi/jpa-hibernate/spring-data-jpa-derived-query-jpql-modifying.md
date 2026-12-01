---
title: "Derived query, @Query/JPQL và @Modifying trong Spring Data JPA dùng khi nào?"
level: mid
access: free
order: 430
subtopic: spring-data-queries
tags: [spring-data-jpa, jpql, query]
posts: [orm-va-jpa-phan-2, orm-va-jpa]
related: [jpa-dirty-checking-flush-commit, jpa-entity-vs-dto-api-response]
quiz:
  question: "Trong một transaction, bạn load `Product p`, rồi chạy `@Modifying` `update Product set price = 0`. Đọc lại `p.getPrice()` thấy gì?"
  options:
    - "0, vì bulk update tự cập nhật các entity managed"
    - "Lỗi vì `p` đang managed nên không bulk update được"
    - "Giá cũ: bulk update bỏ qua persistence context"
    - "0, nhưng chỉ khi entity có `@Version`"
  answer: 2
  why: "Bulk update chạy SQL thẳng xuống DB, không đụng entity trong context nên `p` giữ giá trị cũ. Dùng `clearAutomatically = true` hoặc load lại nếu cần giá trị mới."
---

## Trả lời ngắn

**Derived query** sinh truy vấn từ tên method (`findByEmailAndStatus`), hợp với điều kiện đơn giản; cần join, `OR` phức tạp, aggregate hay projection thì dùng **`@Query`** với **JPQL** hoặc native SQL. **`@Modifying`** bắt buộc cho UPDATE/DELETE và **bỏ qua persistence context**.

```mermaid
flowchart TD
  Q{"Truy vấn thế nào?"} -->|"điều kiện đơn giản"| D["derived query<br/>findByEmailAndStatus"]
  Q -->|"join, OR, aggregate"| J["@Query JPQL"]
  Q -->|"tính năng riêng DB"| N["@Query native"]
  Q -->|"UPDATE, DELETE hàng loạt"| M["@Query + @Modifying<br/>bỏ qua context"]
```

**3 ý phải nói:**

1. **JPQL** truy vấn trên **entity và field Java**, không phải bảng và cột; native chỉ khi cần tính năng riêng của DB.
2. Bulk update **bỏ qua context**: entity giữ giá trị cũ (dùng **`clearAutomatically`**), không tăng `@Version`, không chạy `@PreUpdate`.
3. **Luôn bind tham số** (`:status`, `?1`) và **whitelist cột sort**; nối chuỗi vào JPQL vẫn bị SQL injection.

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

## Câu hỏi nối tiếp

- **Lọc động nhiều điều kiện?** `Specification`/Criteria hoặc Querydsl, thay vì hàng chục method `findBy…`.
- **Phân trang kèm `JOIN FETCH` collection?** Hibernate phân trang trong bộ nhớ (cảnh báo HHH90003004).
- **Derived delete (`deleteByStatus`) có phải bulk không?** Không: nó load từng entity rồi xoá từng cái; muốn một câu thì dùng `@Modifying @Query`.
- **JPQL hay native query?** Ưu tiên JPQL: Spring Data dựng thử câu `@Query` JPQL lúc khởi động nên sai tên field là app không lên (fail fast). Native chỉ lỗi lúc chạy, gắn chặt một DB; dùng khi cần tính năng riêng của DB hoặc đã đo thấy nhanh hơn.
- **Bẫy:** "Dùng ORM là miễn nhiễm SQL injection." Chỉ khi luôn bind tham số.
