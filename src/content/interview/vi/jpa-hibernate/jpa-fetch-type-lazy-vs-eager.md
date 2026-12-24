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

**LAZY** chỉ load quan hệ **khi code chạm tới**; **EAGER** load **ngay** cùng cha. Thực tế: đặt **mọi quan hệ LAZY**, cần đâu nạp đó.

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
3. LAZY truy cập sau khi đóng session thì lỗi.

## 1. EAGER dở ở đâu?

Giống mua điện thoại bắt buộc mua kèm ốp lưng: lúc nào cũng phải mang theo, kể cả khi không cần.

- Áp cho **mọi** truy vấn: màn hình chỉ cần tên đơn vẫn kéo theo customer.
- Với JPQL, Hibernate chạy thêm SELECT cho từng dòng: N+1 không tắt được.

## 2. Viết LAZY và nạp theo nhu cầu thế nào?

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);   // 1 query, có customer
```

## 3. LAZY có bẫy gì?

- Truy cập quan hệ sau khi transaction đóng: `LazyInitializationException`.
- `@OneToOne` phía không giữ foreign key (`mappedBy`) vẫn bị load ngay; dùng `@MapsId` hoặc map một chiều.
- Lombok `@Data`, Jackson hay log in cả object có thể vô tình chạm quan hệ LAZY.

## Câu hỏi nối tiếp

- **`getId()` trên proxy LAZY có query không?** Không, id có sẵn trong proxy.
- **Chặn số câu SQL tăng lại?** Viết test đếm câu SQL (datasource-proxy).
- **Bẫy:** "EAGER sinh một câu JOIN nên nhanh." Chỉ đúng với `find` theo id; query thường thành N+1.
