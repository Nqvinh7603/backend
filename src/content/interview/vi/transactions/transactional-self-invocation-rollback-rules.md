---
title: "Những cạm bẫy của @Transactional: self-invocation, checked exception, readOnly và timeout?"
level: mid
access: free
order: 140
tags: [spring, transactional, aop]
posts: [orm-va-jpa-phan-2, ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor]
related: [transactional-propagation-requires-new-nested, lost-update-write-skew-serializable, long-transaction-harm-idle-in-transaction]
---

## Trả lời ngắn

`@Transactional` hoạt động qua proxy AOP, nên gọi method trong cùng class (`this.save()`) đi thẳng vào object thật, bỏ qua proxy và không có transaction. Mặc định Spring chỉ rollback với `RuntimeException` và `Error`; checked exception vẫn commit, trừ khi khai báo `rollbackFor = Exception.class`. `readOnly`, `timeout`, `isolation` là gợi ý cho transaction manager và driver, có hiệu lực khi transaction được bắt đầu tại method đó.

## Giải thích sâu

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) {
        orders.forEach(this::place);      // self-invocation: KHÔNG có transaction
    }
    @Transactional public void place(Order o) { ... }
}
```

Cách sửa: tách method sang bean khác (cách sạch nhất), inject chính bean qua `@Lazy` self-reference, hoặc dùng `TransactionTemplate`. Cũng vì proxy, `@Transactional` trên method `private` hoặc `final` bị bỏ qua (Spring 6 hỗ trợ `protected`/package-private với CGLIB nhưng vẫn không có `private`).

Rollback rules: quy ước đến từ EJB, checked exception được coi là kết quả nghiệp vụ "có thể phục hồi". Nếu nuốt exception bằng `try/catch` bên trong method thì cũng không rollback. Muốn rollback thủ công: `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.

Các thuộc tính:

- `readOnly = true`: Hibernate tắt dirty checking/flush, driver có thể đặt connection read-only, có thể route sang replica qua `AbstractRoutingDataSource`.
- `timeout`: số giây tối đa; Spring áp dụng cho câu query qua `Statement.setQueryTimeout` và kiểm tra trước mỗi câu, không ngắt code Java đang chạy.
- `isolation`: chỉ áp dụng khi transaction mới bắt đầu; `Isolation.DEFAULT` dùng mặc định của DB. Tham gia transaction có sẵn thì setting bị bỏ qua.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `@Transactional` ở controller được không? Được nhưng không nên; đặt ở service để transaction ngắn và rõ ranh giới.
- Ý Senior: không gọi HTTP/Kafka trong transaction; dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.
- **Hiểu lầm thường gặp:** có exception là rollback. Checked exception mặc định vẫn commit.
