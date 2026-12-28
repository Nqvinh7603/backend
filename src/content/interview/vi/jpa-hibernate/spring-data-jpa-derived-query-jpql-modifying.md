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

Điều kiện đơn giản thì đặt tên method, phức tạp thì viết JPQL trong `@Query`. UPDATE, DELETE hàng loạt cần thêm `@Modifying` và không đi qua persistence context.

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

## 1. Khi nào chuyển từ derived query sang JPQL

`findByEmailAndStatus(email, status)` đọc tên là hiểu, Spring Data tự sinh phần `where`. Thêm vài điều kiện và một chỗ sắp xếp nữa thì cái tên còn khó đọc hơn câu query, lúc đó viết `@Query`. JPQL gọi theo entity và field của Java, không theo tên bảng và cột:

```java
@Query("select o from Order o where o.customer.id = :id")
List<Order> findByCustomer(Long id);
```

Cần thứ chỉ DB đó có, ví dụ toán tử tìm toàn văn `@@` của PostgreSQL, thì mới bật `nativeQuery = true`.

## 2. Cập nhật hàng loạt bằng `@Modifying`

Load 5.000 đơn lên rồi `setStatus` từng cái thì Hibernate gửi 5.000 câu UPDATE. `@Modifying` làm cùng việc đó bằng một câu:

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = :to where o.status = :from")
int changeStatus(Status from, Status to);   // trả số dòng bị đổi
```

Gọi ngoài transaction sẽ nhận `TransactionRequiredException`, nên method service phải có `@Transactional`.

## 3. Bulk update không cập nhật entity đã load

Đơn 42 load từ trước vẫn báo trạng thái cũ, vì câu UPDATE đi thẳng xuống DB. `clearAutomatically` dọn persistence context sau câu lệnh, để lần đọc kế tiếp lấy từ DB. `flushAutomatically` đẩy các thay đổi đang chờ xuống trước, không thì chúng mất theo. Cũng vì đi thẳng, `@Version` không tăng, `@PreUpdate` và cascade không chạy.

Riêng `deleteByStatus` sinh từ tên method thì ngược lại: nó load các entity lên rồi xoá từng cái, nên chậm khi có nhiều dòng.

## Câu hỏi nối tiếp

- **Lọc động nhiều điều kiện?** `Specification` hoặc Querydsl, thay vì hàng chục method `findBy…`.
- **JPQL hay native?** Ưu tiên JPQL: sai tên field là app không khởi động được, phát hiện sớm.
- **Bẫy:** Có ORM vẫn dính SQL injection nếu nối chuỗi người dùng nhập vào câu query. Truyền qua `:id` thì giá trị đó không bao giờ bị hiểu là lệnh.
