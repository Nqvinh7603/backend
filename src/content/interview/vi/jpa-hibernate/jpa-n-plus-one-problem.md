---
title: "N+1 query là gì? Phát hiện và xử lý thế nào?"
level: senior
access: free
order: 140
tags: [n-plus-one, performance, fetching]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-fetch-type-lazy-vs-eager, jpa-lazyinitializationexception-osiv, jpa-entity-vs-dto-api-response]
---

## Trả lời ngắn

N+1 là khi một câu query lấy N bản ghi cha, rồi việc truy cập quan hệ của từng bản ghi sinh thêm N câu query nữa. 100 đơn hàng thành 101 câu SQL, mỗi câu vài ms cộng lại thành hàng trăm ms. Phát hiện bằng đếm số câu SQL mỗi request; sửa bằng `JOIN FETCH`/`@EntityGraph`, batch fetching, hoặc projection DTO.

## Giải thích sâu

```java
List<Order> orders = orderRepo.findAll();                 // 1 query
orders.forEach(o -> o.getCustomer().getName());           // +N query
```

Phát hiện:

- Log SQL (`org.hibernate.SQL`) hoặc Hibernate statistics (`generate_statistics`).
- Test assert số câu (datasource-proxy, Hypersistence Utils) để chặn hồi quy trong CI.
- APM (New Relic, Datadog) thấy cùng một câu SELECT lặp lại trong một trace.

Cách sửa và trade-off:

| Cách | Khi dùng | Lưu ý |
|---|---|---|
| `JOIN FETCH` / `@EntityGraph` | Quan hệ to-one, hoặc một collection | Join collection nhân số dòng; phân trang bị làm trong bộ nhớ; hai bag cùng lúc gây `MultipleBagFetchException` |
| `@BatchSize(size = 50)` / `default_batch_fetch_size` | Nhiều collection, có phân trang | N+1 thành 1 + N/50 câu `IN (...)` |
| Projection DTO | Màn hình chỉ đọc | Ít cột nhất, không vào context |
| Hai bước | Phân trang + collection | Query id theo trang, rồi `JOIN FETCH ... where id in :ids` |

EAGER không phải cách sửa: với JPQL nó vẫn sinh N+1 và áp lên mọi truy vấn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: N+1 cũng xảy ra ngoài ORM, như gọi HTTP/Redis trong vòng lặp; cách chữa tương tự là gom lô.
- Hỏi tiếp: `JOIN FETCH` collection làm trùng cha? Hibernate 6 tự loại trùng entity, bản cũ cần `distinct`.
- **Hiểu lầm thường gặp:** N+1 chỉ do LAZY. EAGER cũng gây N+1, chỉ là không tắt được.
