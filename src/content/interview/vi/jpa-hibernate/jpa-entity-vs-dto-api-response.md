---
title: "Vì sao không nên trả entity JPA thẳng ra API? Dùng DTO và projection thế nào?"
level: junior
access: free
order: 110
tags: [dto, projection, jackson]
posts: [jpa-anh-xa-e-learning-va-json, jpa-persistence-context-va-n-plus-1]
related: [jpa-lazyinitializationexception-osiv, jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem]
---

## Trả lời ngắn

Entity là mô hình lưu trữ, còn response là hợp đồng API; buộc chúng vào nhau gây nhiều lỗi: lộ field nhạy cảm (`passwordHash`), đổi schema là vỡ API, Jackson chạm vào quan hệ LAZY gây N+1 hoặc `LazyInitializationException`, quan hệ hai chiều gây lặp vô hạn. Hãy map sang DTO (Java `record`), hoặc query thẳng ra DTO bằng projection để chỉ SELECT cột cần thiết.

## Giải thích sâu

Các lỗi điển hình khi serialize entity:

- Lặp vô hạn / `StackOverflowError`: `Order.items` → `OrderItem.order` → `Order`… Băng tạm bằng `@JsonManagedReference`/`@JsonBackReference` hoặc `@JsonIgnore`, nhưng đó là vá triệu chứng.
- `No serializer found for class ...ByteBuddyInterceptor`: Jackson gặp proxy LAZY chưa load và cố serialize field nội bộ `hibernateLazyInitializer` của proxy.
- Mỗi getter LAZY mà Jackson gọi là một câu SELECT (nếu OSIV bật) hoặc một exception (nếu tắt).

Projection trong Spring Data JPA:

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);
```

Ngoài constructor expression còn có interface projection (`interface OrderView { Long getId(); }`). Projection không đưa entity vào persistence context: không snapshot, không dirty checking, ít cột, ít bộ nhớ. Dùng entity khi cần sửa và lưu; dùng projection cho màn hình đọc và danh sách.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: interface projection có property lồng nhau (open projection, `@Value` SpEL) có thể load cả entity, mất lợi ích; ưu tiên record + JPQL.
- Hỏi tiếp: map entity sang DTO ở đâu? Trong service, bên trong transaction; MapStruct giúp bớt code tay.
- **Hiểu lầm thường gặp:** thêm `@JsonIgnore` là đủ. Bạn vẫn để lộ cấu trúc DB thành hợp đồng API.
