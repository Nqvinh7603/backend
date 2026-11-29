---
title: "FetchType LAZY và EAGER khác nhau thế nào? Nên đặt mặc định ra sao?"
level: mid
access: free
order: 410
subtopic: queries-performance
tags: [fetching, lazy-loading, proxy]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-n-plus-one-problem, jpa-lazyinitializationexception-osiv, jpa-owning-side-mappedby]
---

## Trả lời ngắn

**LAZY** chỉ load quan hệ **khi code thực sự truy cập** (qua proxy hoặc collection wrapper); **EAGER** load **ngay** cùng entity cha. Mặc định JPA: `@ManyToOne`, `@OneToOne` là **EAGER**; `@OneToMany`, `@ManyToMany` là **LAZY**. Quy tắc thực tế: đặt **mọi quan hệ LAZY**, rồi load theo từng use case bằng `JOIN FETCH` hoặc `@EntityGraph`.

## 1. EAGER dở ở đâu?

- **Cố định ở mapping**, áp cho mọi truy vấn: màn hình chỉ cần tên đơn vẫn kéo theo customer, address…
- **Với JPQL không được join sẵn**: Hibernate chạy thêm SELECT cho từng dòng, tức **N+1 không tắt được**.

LAZY cho bạn chọn fetch plan theo từng truy vấn.

## 2. Viết LAZY + fetch theo use case thế nào?

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);   // 1 query, có customer
```

## 3. Vì sao `@OneToOne` LAZY vẫn bị load ngay?

Ở **phía inverse** (`mappedBy`), bảng không có cột khoá ngoại. Hibernate phải biết giá trị là `null` hay một proxy, nên **buộc phải query**. Cách sửa:

- **`@MapsId`**: chia sẻ khoá chính, chỉ map một chiều từ phía owning.
- **Bytecode enhancement** với lazy loading.
- Đổi thành `@ManyToOne` hoặc truy vấn riêng.

## 4. LAZY có bẫy gì?

Proxy chỉ load được khi **persistence context còn mở**. Truy cập sau khi transaction đóng gây **`LazyInitializationException`**.

## Tóm tắt

- LAZY: load khi truy cập; EAGER: load ngay.
- Mặc định: to-one EAGER, to-many LAZY.
- Đặt mọi quan hệ LAZY, fetch theo use case.
- `@OneToOne` phía inverse không LAZY được nếu không xử lý thêm.

## Câu hỏi nối tiếp

- **`getId()` trên proxy LAZY có query không?** Không, id đã có sẵn trong proxy.
- **Chặn hồi quy số câu SQL?** Test đếm câu: datasource-proxy, Hypersistence `SQLStatementCountValidator`.
- **`@LazyToOne` còn dùng không?** Đã deprecated từ Hibernate 6.2; bật bytecode enhancement là đủ.
- **Đã đặt LAZY mà log vẫn thấy query quan hệ?** Có code chạm vào nó: `toString()`/`equals()` của Lombok `@Data`, Jackson serialize entity, hoặc log in cả object. Loại quan hệ khỏi `toString`/`equals`, trả DTO.
- **Bẫy:** "EAGER sinh một câu JOIN nên hiệu quả." Chỉ đúng với `find` theo id; với query thường nó thành N+1.
