---
title: "Derived query, @Query/JPQL và @Modifying trong Spring Data JPA dùng khi nào?"
level: mid
access: pro
order: 440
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
  wrong:
    - "Bulk update là SQL chạy thẳng xuống DB; entity đã nằm trong persistence context không được đụng tới."
    - "Không có gì chặn cả: câu update vẫn chạy và đổi dòng trong DB, chỉ có object `p` trong bộ nhớ là lỗi thời."
    - "`@Version` không làm entity tự refresh; bulk update còn bỏ qua luôn cả việc tăng version."
---

## Trả lời ngắn

**Derived query** sinh từ tên method, hợp điều kiện đơn giản; phức tạp thì **`@Query`** JPQL. **`@Modifying`** bắt buộc cho UPDATE/DELETE và **bỏ qua persistence context**.

```mermaid
flowchart TD
  Q{"Truy vấn thế nào?"} -->|"điều kiện đơn giản"| D["derived query"]
  Q -->|"join, OR, tổng hợp"| J["@Query JPQL"]
  Q -->|"UPDATE, DELETE hàng loạt"| M["@Query + @Modifying"]
```

**3 ý phải nói:**

1. JPQL viết theo entity và field.
2. Bulk update bỏ qua entity đang có trong bộ nhớ.
3. Luôn truyền tham số, không nối chuỗi.

## 1. JPQL khác SQL ở đâu?

Giống hỏi theo tên món trên thực đơn (entity, field) thay vì tên kệ trong bếp (bảng, cột).

```java
@Query("select o from Order o where o.customer.id = :id")
List<Order> findByCustomer(Long id);
```

Cần tính năng riêng của DB (ví dụ `ON CONFLICT`) thì mới dùng `nativeQuery = true`.

## 2. Bulk update viết thế nào?

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from")
int changeStatus(Status from, Status to);   // trả số dòng bị đổi
```

Phải chạy trong `@Transactional`.

## 3. Bulk update có tác dụng phụ gì?

- Entity đang load giữ **giá trị cũ**, nên dùng `clearAutomatically`.
- Không tăng `@Version`, không chạy `@PreUpdate`, không cascade.
- `deleteByStatus` (derived delete) không phải bulk: nó load rồi xoá từng entity.

## Câu hỏi nối tiếp

- **Lọc động nhiều điều kiện?** `Specification` hoặc Querydsl, thay vì hàng chục method `findBy…`.
- **JPQL hay native?** Ưu tiên JPQL: sai tên field là app không khởi động được, phát hiện sớm.
- **Bẫy:** "Dùng ORM là miễn nhiễm SQL injection." Chỉ khi luôn truyền tham số, không nối chuỗi.
