---
title: "FetchType LAZY và EAGER khác nhau thế nào? Nên đặt mặc định ra sao?"
level: mid
access: pro
order: 510
subtopic: queries-performance
tags: [fetching, lazy-loading, proxy]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-n-plus-one-problem, jpa-lazyinitializationexception-osiv, jpa-owning-side-mappedby]
quiz:
  question: "`OrderItem` có `@ManyToOne Product product`, không ghi `fetch`. Một query JPQL lấy 100 `OrderItem`. Điều gì xảy ra?"
  options:
    - "`product` là LAZY nên không có thêm câu nào"
    - "Hibernate tự JOIN `product` vào cùng câu JPQL"
    - "Mặc định EAGER, thêm một SELECT cho mỗi product: N+1"
    - "Lỗi vì `@ManyToOne` bắt buộc phải ghi `fetch`"
  answer: 2
  why: "To-one mặc định là EAGER; với `find` theo id nó thành JOIN, nhưng với JPQL Hibernate chạy thêm câu cho mỗi product. Đặt LAZY rồi fetch theo use case."
  wrong:
    - "LAZY là mặc định của `@OneToMany` và `@ManyToMany`. Quan hệ to-one như `@ManyToOne` mặc định là EAGER."
    - "JOIN tự động chỉ có khi `find` theo id. Với JPQL, Hibernate chạy đúng câu bạn viết rồi nạp `product` bằng câu riêng."
    - "`fetch` là thuộc tính tuỳ chọn; không ghi thì `@ManyToOne` lấy mặc định EAGER, không có lỗi nào."
---

## Trả lời ngắn

LAZY chỉ load quan hệ khi code chạm tới, EAGER load ngay cùng cha. Nên đặt mọi quan hệ là LAZY, chỗ nào cần thì nạp ở query đó.

```mermaid
flowchart TD
  Q["query N order"] --> E{"customer EAGER?"}
  E -->|"có"| N["thêm N câu SELECT<br/>N+1"]
  E -->|"LAZY"| L["chỉ load khi chạm"]
  L --> J["cần thì JOIN FETCH"]
```

**3 ý phải nói:**

1. Quan hệ to-one mặc định là EAGER.
2. EAGER với JPQL thường thành N+1.
3. Chạm LAZY sau khi đóng session thì lỗi.

## 1. `@ManyToOne` mặc định là EAGER

JPA quy định to-one (`@ManyToOne`, `@OneToOne`) mặc định EAGER, còn collection mặc định LAZY. Vì vậy `Order` có `@ManyToOne Customer customer` không ghi `fetch` thì lần nào đọc đơn cũng kéo theo khách, kể cả trang chỉ hiện mã đơn.

Với `em.find` theo id, Hibernate gộp khách vào bằng một JOIN, nhìn log thấy ổn. Sang JPQL thì khác: nó chạy đúng câu bạn viết, thấy `customer` phải có ngay, rồi SELECT riêng từng khách. 100 đơn của 100 khách là thêm 100 câu.

## 2. Đặt LAZY trên entity, fetch ở từng query

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);   // 1 query, có customer
```

Entity đã để LAZY thì query nào cần khách cứ xin thêm bằng `@EntityGraph` hay `JOIN FETCH`. Chiều ngược lại khó hơn nhiều, vì đã đặt EAGER trên entity thì từng query không tắt đi được.

## 3. Các lỗi thường gặp khi dùng LAZY

- Chạm vào quan hệ khi transaction đã đóng thì gặp `LazyInitializationException`.
- `@OneToOne` ở phía `mappedBy` vẫn bị load ngay dù ghi LAZY, vì Hibernate phải hỏi DB mới biết bên kia có hay null. Map một chiều từ phía giữ foreign key, thường kèm `@MapsId`.
- `toString()` do Lombok `@Data` sinh ra, Jackson, hay một dòng log in cả object đều có thể chạm LAZY ngoài ý muốn.

## Câu hỏi nối tiếp

- **`getId()` trên proxy LAZY có query không?** Không, proxy đã cầm sẵn id.
- **Làm sao biết số câu SQL tăng trở lại?** Viết test đếm câu SQL, ví dụ bằng datasource-proxy.
- **Bẫy:** Thử `findById` thấy một câu JOIN rồi kết luận EAGER nhanh. Trang danh sách chạy bằng JPQL và ở đó nó thành N+1.
