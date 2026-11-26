---
title: "FetchType LAZY và EAGER khác nhau thế nào? Nên đặt mặc định ra sao?"
level: mid
access: free
order: 100
tags: [fetching, lazy-loading, proxy]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-n-plus-one-problem, jpa-lazyinitializationexception-osiv, jpa-owning-side-mappedby]
---

## Trả lời ngắn

LAZY chỉ load quan hệ khi code thực sự truy cập (qua proxy hoặc collection wrapper), EAGER load ngay cùng entity cha. Mặc định của JPA: `@ManyToOne` và `@OneToOne` là EAGER, `@OneToMany` và `@ManyToMany` là LAZY. Quy tắc thực tế: đặt mọi quan hệ là LAZY, rồi load theo từng use case bằng `JOIN FETCH` hoặc `@EntityGraph`.

## Giải thích sâu

EAGER là quyết định cố định ở mapping, áp dụng cho mọi truy vấn: một màn hình chỉ cần tên đơn hàng vẫn kéo theo customer, address… Tệ hơn, với JPQL, EAGER không được join sẵn mà Hibernate chạy thêm câu SELECT cho từng dòng, tức là N+1 không tắt được. Với LAZY, bạn chọn được fetch plan theo từng truy vấn.

```java
@ManyToOne(fetch = FetchType.LAZY)
private Customer customer;

@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);
```

`@OneToOne` phía inverse (`mappedBy`) luôn bị load ngay dù đặt LAZY: Hibernate phải biết giá trị là `null` hay một proxy, mà bảng của phía inverse không có cột khoá ngoại để biết, nên buộc phải query. Cách sửa: dùng `@MapsId` để chia sẻ khoá chính và chỉ map một chiều từ phía owning, bật bytecode enhancement (`@LazyToOne` cũ, enhancement lazy loading), hoặc đổi thành `@ManyToOne`/truy vấn riêng.

Proxy LAZY chỉ load được khi persistence context còn mở; truy cập sau khi transaction đóng gây `LazyInitializationException`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `getId()` trên proxy LAZY có query không? Không, id đã có sẵn trong proxy.
- Ý Senior: kiểm tra số câu SQL mỗi request trong test (datasource-proxy, Hypersistence `SQLStatementCountValidator`).
- **Hiểu lầm thường gặp:** EAGER sinh một câu JOIN nên hiệu quả. Chỉ đúng với `find` theo id; với query thường nó thành N+1.
