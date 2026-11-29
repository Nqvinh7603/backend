---
title: "N+1 query là gì? Phát hiện và xử lý thế nào?"
level: senior
access: free
order: 460
subtopic: queries-performance
tags: [n-plus-one, performance, fetching]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-fetch-type-lazy-vs-eager, jpa-entitygraph-vs-join-fetch, jpa-lazyinitializationexception-osiv, jpa-entity-vs-dto-api-response]
---

## Trả lời ngắn

**N+1** là khi 1 câu query lấy N bản ghi cha, rồi việc đọc quan hệ của từng bản ghi sinh thêm **N câu** nữa. 100 đơn hàng thành 101 câu SQL. Sửa bằng cách **lấy gộp một lần**: `JOIN FETCH`/`@EntityGraph`, batch fetching, hoặc projection DTO.

## 1. N+1 trông thế nào?

```java
List<Order> orders = orderRepo.findAll();         // 1 query
orders.forEach(o -> o.getCustomer().getName());   // +N query, mỗi order một câu
```

Mỗi câu chỉ vài ms, nhưng 100 câu cộng lại thành **hàng trăm ms** cho một request.

## 2. Phát hiện bằng cách nào?

- **Log SQL**: bật `org.hibernate.SQL`, hoặc Hibernate statistics (`generate_statistics`).
- **Test đếm số câu**: datasource-proxy hoặc Hypersistence Utils assert số câu SQL, chặn hồi quy trong CI.
- **APM** (New Relic, Datadog): thấy cùng một câu SELECT lặp lại trong một trace.

## 3. Sửa bằng cách nào?

| Cách | Khi dùng | Lưu ý |
|---|---|---|
| `JOIN FETCH` / `@EntityGraph` | Quan hệ to-one, hoặc một collection | Join collection nhân số dòng |
| `@BatchSize(size = 50)` / `default_batch_fetch_size` | Nhiều collection, có phân trang | N+1 thành 1 + N/50 câu `IN (...)` |
| Projection DTO | Màn hình chỉ đọc | Ít cột nhất, không vào persistence context |
| Hai bước | Phân trang + collection | Lấy id theo trang, rồi `JOIN FETCH ... where id in :ids` |

```java
@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();               // 1 query
```

## 4. Đổi sang EAGER có hết không?

**Không.** Với JPQL, EAGER vẫn sinh N+1, chỉ là chạy ngay sau query chính. Tệ hơn, nó áp lên **mọi** truy vấn của entity và không tắt được.

## Tóm tắt

- N+1: 1 query lấy cha + N query lấy quan hệ.
- Phát hiện: log SQL, test đếm số câu, APM.
- Sửa: `JOIN FETCH`/`@EntityGraph`, `@BatchSize`, projection DTO, hoặc tách hai bước khi phân trang.
- EAGER không phải cách sửa.

## Câu hỏi nối tiếp

- **`JOIN FETCH` collection kèm phân trang thì sao?** Hibernate tải hết rồi phân trang trong bộ nhớ (log cảnh báo "applying in memory"); dùng cách hai bước.
- **Fetch hai collection kiểu `List` cùng lúc?** Ném `MultipleBagFetchException`; dùng `Set`, hoặc `@BatchSize`.
- **`JOIN FETCH` collection làm trùng cha?** Hibernate 6 tự loại trùng entity; bản cũ cần `distinct`.
- **Bẫy:** "N+1 chỉ do LAZY." EAGER cũng gây N+1. Và N+1 còn xảy ra ngoài ORM, như gọi HTTP/Redis trong vòng lặp; cách chữa vẫn là gom lô.
