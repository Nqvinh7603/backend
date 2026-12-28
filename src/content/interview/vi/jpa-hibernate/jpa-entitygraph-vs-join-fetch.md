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

Cả hai đều bảo Hibernate nạp luôn một quan hệ trong lần query này để tránh N+1. `JOIN FETCH` viết trong JPQL, `@EntityGraph` là annotation đặt trên method repository.

```mermaid
flowchart TD
  F{"Nạp cái gì?"} -->|"1 quan hệ"| A["JOIN FETCH<br/>hoặc @EntityGraph"]
  F -->|"2 collection List"| B["lỗi MultipleBag<br/>mỗi query 1 collection"]
  F -->|"collection + phân trang"| P["cắt trang trong RAM<br/>lấy id trước"]
```

**3 ý phải nói:**

1. Mỗi query chỉ nạp một collection.
2. Nạp collection kèm phân trang thì phân trang id trước.
3. `@EntityGraph` dùng LEFT JOIN.

## 1. Cách viết `@EntityGraph` và `JOIN FETCH`

Trang quản lý đơn cần tên khách và các món trong đơn. Method đặt tên kiểu `findByStatus` không có JPQL để sửa, nên gắn `@EntityGraph` là gọn nhất. Đã phải viết `@Query` rồi thì ghi `join fetch` luôn trong đó:

```java
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);

@Query("select o from Order o join fetch o.customer where o.createdAt >= :from")
List<Order> findRecent(Instant from);
```

`join fetch` không ghi gì thêm là INNER JOIN, nên đơn không có dòng hàng sẽ rớt khỏi kết quả nếu bạn fetch `items`. Muốn giữ thì viết `left join fetch`.

## 2. Fetch hai collection làm số dòng nhân lên

Đơn có 50 dòng hàng và 20 lần thanh toán. Fetch cả hai collection trong một câu thì SQL trả 50 × 20 = 1.000 dòng cho đúng một đơn.

Nếu cả hai khai kiểu `List`, Hibernate chặn từ đầu bằng `MultipleBagFetchException`. Cách nên làm là fetch một collection, collection còn lại để `@BatchSize` lo hoặc nạp bằng query thứ hai.

## 3. Phân trang kèm fetch collection: lấy id trước

`LIMIT 20` trên câu JOIN sẽ đếm dòng hàng và cắt ngang một đơn. Hibernate vì thế bỏ `LIMIT`, tải hết về rồi cắt trang trong RAM, log cảnh báo HHH90003004. Tự tách thành hai bước:

```java
Page<Long> ids = repo.findIdsByStatus(status, pageable);           // phân trang trên id
List<Order> orders = repo.findWithItemsByIdIn(ids.getContent());   // rồi mới nạp items
```

Câu thứ hai dùng `IN` nên không giữ thứ tự của trang, nhớ thêm `ORDER BY`.

## Câu hỏi nối tiếp

- **Lọc trên collection đã fetch được không?** Không nên. Entity cầm một collection thiếu phần tử, sửa rồi lưu dễ sai. Cần lọc thì query ra DTO.
- **Làm sao để phân trang trong RAM báo lỗi luôn?** Bật `hibernate.query.fail_on_pagination_over_collection_fetch`.
- **Bẫy:** Đổi `List` sang `Set` thì hết exception, nhưng 1.000 dòng kia vẫn chạy từ DB về, có khi chậm hơn cả N+1.
