---
title: "N+1 query là gì? Phát hiện và xử lý thế nào?"
level: mid
access: pro
order: 520
subtopic: queries-performance
tags: [n-plus-one, performance, fetching]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-fetch-type-lazy-vs-eager, jpa-entitygraph-vs-join-fetch, jpa-lazyinitializationexception-osiv, jpa-entity-vs-dto-api-response]
quiz:
  question: "`findAll()` lấy 100 `Order`, rồi vòng lặp gọi `order.getCustomer().getName()` (LAZY). Đổi `customer` sang EAGER thì sao?"
  options:
    - "Hết N+1, mọi thứ gộp vào một câu JOIN"
    - "Hết N+1 nhờ Hibernate tự gom thành một câu `IN`"
    - "Vẫn N+1: vẫn chạy thêm câu cho từng customer, chỉ sớm hơn"
    - "Lỗi vì `@ManyToOne` không đặt EAGER được"
  answer: 2
  why: "EAGER không biến `findAll()` thành JOIN; Hibernate vẫn chạy thêm câu cho từng customer, chỉ là chạy ngay lúc load. Sửa bằng `JOIN FETCH`, `@EntityGraph` hoặc `@BatchSize`."
  wrong:
    - "EAGER không sửa câu SQL của `findAll()`; query vẫn chỉ đọc bảng order, customer được nạp bằng câu riêng."
    - "Gom thành câu `IN` là việc của `@BatchSize`, phải tự bật. EAGER không làm điều đó."
    - "`@ManyToOne` đặt EAGER được, và đó còn là mặc định của nó."
---

## Trả lời ngắn

**N+1**: 1 query lấy N bản ghi, rồi mỗi bản ghi sinh thêm **một câu** đọc quan hệ: 100 đơn thành 101 câu SQL. Sửa bằng **lấy gộp một lần**.

```mermaid
flowchart TD
  A["1 query: 100 order"] --> B["vòng lặp gọi<br/>order.getCustomer"]
  B --> C["thêm 100 SELECT"]
  C --> J["sửa: JOIN FETCH<br/>còn 1 câu"]
```

**3 ý phải nói:**

1. Phát hiện bằng log SQL hoặc test đếm câu.
2. Sửa bằng `JOIN FETCH`, `@EntityGraph` hoặc `@BatchSize`.
3. Đổi sang EAGER không hết N+1.

## 1. N+1 trông thế nào?

Giống đi chợ mua 100 món mà mỗi món đi một chuyến, thay vì mang một danh sách đi một lần.

```java
List<Order> orders = orderRepo.findAll();         // 1 query
orders.forEach(o -> o.getCustomer().getName());   // +N query
```

Mỗi câu vài ms, cộng lại thành hàng trăm ms cho một request.

## 2. Sửa bằng cách nào?

| Cách | Khi dùng |
|---|---|
| `JOIN FETCH` / `@EntityGraph` | quan hệ to-one hoặc một collection → 1 câu |
| `@BatchSize(size = 50)` | nhiều collection → 1 + N/50 câu `IN (...)` |
| Projection DTO | màn hình chỉ đọc |
| Hai bước | phân trang: lấy id trước, nạp sau |

```java
@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();   // 1 query
```

## 3. Đổi sang EAGER có hết không?

Không. Với JPQL, EAGER vẫn chạy thêm câu cho từng dòng, chỉ là chạy sớm hơn, và áp lên mọi truy vấn.

## Câu hỏi nối tiếp

- **Phát hiện thế nào?** Bật log `org.hibernate.SQL`, viết test đếm câu SQL, xem APM thấy câu lặp lại.
- **Ngoài ORM có N+1 không?** Có: gọi HTTP hay Redis trong vòng lặp; chữa vẫn là gom lô.
- **Bẫy:** "N+1 chỉ do LAZY." EAGER cũng gây N+1.
