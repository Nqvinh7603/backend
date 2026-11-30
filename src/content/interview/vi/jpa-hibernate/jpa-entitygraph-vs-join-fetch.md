---
title: "@EntityGraph khác JOIN FETCH thế nào? Fetch nhiều collection cùng lúc có bẫy gì?"
level: mid
access: pro
order: 540
subtopic: queries-performance
tags: [entity-graph, join-fetch, fetching, performance]
posts: [jpa-persistence-context-va-n-plus-1, phan-trang-va-loc-dong-jpa-specification]
related: [jpa-n-plus-one-problem, jpa-fetch-type-lazy-vs-eager, spring-data-pagination-pageable]
---

## Trả lời ngắn

Cả hai đều nói với Hibernate: **"truy vấn này nạp luôn quan hệ X"**, để giữ mapping LAZY mà vẫn tránh N+1. **`JOIN FETCH`** viết trong JPQL, linh hoạt; **`@EntityGraph`** khai báo trên method repository, dùng được với cả derived query và luôn sinh **`LEFT JOIN`**. Bẫy nằm ở collection: fetch **hai collection `List`** ném `MultipleBagFetchException`, fetch collection kèm **phân trang** thì Hibernate cắt trang trong bộ nhớ.

## 1. Viết hai cách thế nào?

```java
@EntityGraph(attributePaths = {"customer", "items"})
List<Order> findByStatus(Status status);                    // derived query + LEFT JOIN

@Query("select o from Order o join fetch o.customer where o.createdAt >= :from")
List<Order> findRecentWithCustomer(Instant from);           // JPQL tường minh
```

Lồng nhiều tầng: `attributePaths = {"items", "items.product"}`.

## 2. Chọn cái nào?

| Tiêu chí | `@EntityGraph` | `JOIN FETCH` |
|---|---|---|
| Viết ở đâu | Annotation trên method | Trong câu JPQL |
| Dùng với derived query, `findById` | Được | Không |
| Kiểu join | Luôn LEFT | Tự chọn INNER hoặc LEFT |
| Hợp với | Fetch plan thay đổi theo use case | Query đã có điều kiện phức tạp |

## 3. Fetch nhiều collection có gì sai?

- **Hai `List` (bag)**: `MultipleBagFetchException`, Hibernate không biết dòng nào trùng.
- **Đổi sang `Set` cho hết lỗi**: chạy được nhưng sinh **tích Descartes**. 1 đơn × 50 dòng hàng × 20 thanh toán = 1.000 dòng trả về cho một đơn.
- **Cách đúng**: mỗi query fetch một collection (cùng persistence context nên kết quả tự ghép lại), hoặc `@BatchSize`/`default_batch_fetch_size` cho collection còn lại.

## 4. Fetch collection kèm phân trang thì sao?

Hibernate không thể `LIMIT` trên dòng join, nên **tải toàn bộ** rồi cắt trang trong RAM và log cảnh báo HHH90003004. Trên bảng lớn đây là cách làm sập heap. Làm hai bước:

```java
Page<Long> ids = repo.findIdsByStatus(status, pageable);          // phân trang chỉ trên id
List<Order> orders = repo.findWithItemsByIdIn(ids.getContent());  // @EntityGraph("items")
```

Có thể bật `hibernate.query.fail_on_pagination_over_collection_fetch=true` để biến cảnh báo thành exception ngay từ lúc test.

## Tóm tắt

- `@EntityGraph` và `JOIN FETCH` đều nạp quan hệ cho một truy vấn cụ thể.
- `@EntityGraph`: annotation, derived query, luôn LEFT JOIN.
- `JOIN FETCH`: JPQL, tự chọn kiểu join.
- Không fetch nhiều collection trong một câu; không fetch collection kèm phân trang.

## Câu hỏi nối tiếp

- **Thêm điều kiện lên alias của collection đã fetch được không?** `join fetch o.items i where i.status = 'X'` cho ra entity với collection **thiếu phần tử**; Hibernate coi đó là trạng thái thật và cache trong persistence context, sửa rồi lưu tiếp thì dễ ghi sai. Lọc thì dùng DTO projection.
- **`INNER JOIN FETCH` có bẫy gì?** Đơn không có dòng hàng nào biến mất khỏi kết quả.
- **`type = FETCH` khác `LOAD`?** `FETCH` (mặc định): thuộc tính không liệt kê coi như LAZY; `LOAD`: thuộc tính không liệt kê theo mapping.
- **Bẫy:** "Đổi `List` thành `Set` là sửa xong `MultipleBagFetchException`." Lỗi hết nhưng số dòng nhân lên, chậm hơn cả N+1.
