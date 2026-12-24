---
title: "@EntityGraph khác JOIN FETCH thế nào? Fetch nhiều collection cùng lúc có bẫy gì?"
level: mid
access: pro
order: 540
subtopic: queries-performance
tags: [entity-graph, join-fetch, fetching, performance]
posts: [jpa-persistence-context-va-n-plus-1, phan-trang-va-loc-dong-jpa-specification]
related: [jpa-n-plus-one-problem, jpa-fetch-type-lazy-vs-eager, spring-data-pagination-pageable]
quiz:
  question: "Query `JOIN FETCH` collection `items` kèm `Pageable` size 20. Hibernate làm gì?"
  options:
    - "Thêm `LIMIT 20` vào câu JOIN, trả đúng 20 đơn"
    - "Tải hết rồi cắt trang trong RAM, log cảnh báo HHH90003004"
    - "Ném `MultipleBagFetchException`"
    - "Tự tách thành hai câu: lấy id trước, fetch sau"
  answer: 1
  why: "LIMIT trên câu JOIN sẽ cắt giữa collection, nên Hibernate bỏ LIMIT, tải hết rồi phân trang trong bộ nhớ. Hibernate không tự tách hai bước; bạn phải phân trang trên id trước."
  wrong:
    - "`LIMIT 20` trên câu JOIN đếm theo dòng item, sẽ cắt giữa một đơn; vì thế Hibernate không đưa `LIMIT` vào SQL."
    - "`MultipleBagFetchException` là lỗi khi fetch hai collection kiểu `List` cùng lúc. Ở đây chỉ có một collection."
    - "Hibernate không tự tách câu query; lấy id theo trang trước rồi fetch sau là việc bạn phải tự viết."
---

## Trả lời ngắn

Cả hai bảo Hibernate **"nạp luôn quan hệ X"** để tránh N+1. **`JOIN FETCH`** viết trong JPQL; **`@EntityGraph`** là annotation trên method repository.

```mermaid
flowchart TD
  F{"Nạp cái gì?"} -->|"1 quan hệ"| A["JOIN FETCH<br/>hoặc @EntityGraph"]
  F -->|"2 collection List"| B["lỗi MultipleBag<br/>mỗi query 1 collection"]
  F -->|"collection + phân trang"| P["cắt trang trong RAM<br/>lấy id trước"]
```

**3 ý phải nói:**

1. Mỗi query chỉ nạp một collection.
2. Nạp collection kèm phân trang thì phân trang id trước.
3. `@EntityGraph` luôn dùng LEFT JOIN.

## 1. Viết hai cách thế nào?

Giống dặn người đi chợ "mua luôn rau" cho một chuyến (fetch plan theo lần gọi), thay vì đi lại nhiều lần.

```java
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);

@Query("select o from Order o join fetch o.customer where o.createdAt >= :from")
List<Order> findRecent(Instant from);
```

## 2. Nạp nhiều collection có gì sai?

- Hai `List` một lúc: lỗi `MultipleBagFetchException`.
- Đổi sang `Set` cho hết lỗi: số dòng nhân lên (1 đơn × 50 dòng hàng × 20 thanh toán = 1.000 dòng).
- Cách đúng: mỗi query một collection, hoặc `@BatchSize` cho collection còn lại.

## 3. Nạp collection kèm phân trang thì sao?

Hibernate không `LIMIT` được trên dòng join, nên **tải hết rồi cắt trong RAM** (cảnh báo HHH90003004). Làm hai bước:

```java
Page<Long> ids = repo.findIdsByStatus(status, pageable);           // phân trang trên id
List<Order> orders = repo.findWithItemsByIdIn(ids.getContent());   // rồi mới nạp items
```

## Câu hỏi nối tiếp

- **Lọc trên collection đã fetch được không?** Không nên: entity nhận collection thiếu phần tử, sửa rồi lưu dễ sai; lọc thì dùng DTO.
- **`INNER JOIN FETCH` có bẫy gì?** Đơn không có dòng hàng biến mất khỏi kết quả.
- **Bẫy:** "Đổi `List` thành `Set` là xong." Hết lỗi nhưng số dòng nhân lên, có khi chậm hơn cả N+1.
