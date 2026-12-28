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

N+1 là một query lấy N bản ghi, rồi mỗi bản ghi thêm một câu đọc quan hệ. 100 đơn của 100 khách thành 101 câu SQL.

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

## 1. Nhận ra N+1 qua log SQL

Bật log `org.hibernate.SQL` rồi mở trang danh sách đơn. Câu đầu đọc bảng order, sau đó là một dãy SELECT customer giống hệt nhau, chỉ khác id. Đoạn code gây ra lỗi này trông rất bình thường:

```java
List<Order> orders = orderRepo.findAll();         // 1 query
orders.forEach(o -> o.getCustomer().getName());   // +N query
```

Giả sử mỗi câu đi về mất 2 ms thì 100 câu đã là 200 ms. Trên máy dev bảng có 5 đơn nên không ai để ý.

## 2. Sửa N+1 bằng `JOIN FETCH` hoặc `@BatchSize`

Quan hệ to-one như `customer` thì dùng `JOIN FETCH`:

```java
@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();   // 1 query
```

`@EntityGraph` cho kết quả tương tự mà không cần viết JPQL. Khi phải nạp nhiều collection, JOIN hết sẽ làm số dòng nhân lên, nên dùng `@BatchSize(size = 50)`: Hibernate gom 50 id vào một câu `IN (...)`, 100 đơn tốn thêm 2 câu cho mỗi collection.

Trang chỉ đọc thì query thẳng ra DTO. Có phân trang kèm collection thì query id trước, nạp chi tiết sau.

## 3. Đổi sang EAGER không hết N+1

`findAll()` chạy bằng JPQL và EAGER không sửa câu đó thành JOIN. Hibernate vẫn đọc bảng order trước, rồi SELECT từng khách ngay lúc load thay vì chờ vòng lặp. Trang không cần tên khách giờ cũng chạy thêm các câu đó.

## Câu hỏi nối tiếp

- **Làm sao để N+1 không quay lại?** Viết test đếm câu SQL cho endpoint quan trọng.
- **Ngoài ORM có N+1 không?** Có, gọi HTTP hay Redis trong vòng lặp cũng vậy, và cũng chữa bằng gom lô.
- **Bẫy:** Đổ hết cho LAZY là chẩn đoán nhầm, rồi đổi sang EAGER và số câu SQL vẫn y nguyên.
