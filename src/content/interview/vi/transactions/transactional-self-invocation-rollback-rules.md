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

`@Transactional` chạy qua **proxy AOP**, nên gọi method trong cùng class (`this.save()`) **bỏ qua proxy** và không có transaction. Mặc định Spring chỉ rollback với **`RuntimeException` và `Error`**; **checked exception vẫn commit**, trừ khi khai báo `rollbackFor = Exception.class`. `readOnly`, `timeout`, `isolation` chỉ có hiệu lực khi **transaction được bắt đầu tại method đó**.

## 1. Self-invocation trông thế nào?

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) {
        orders.forEach(this::place);      // gọi nội bộ: KHÔNG có transaction
    }
    @Transactional public void place(Order o) { ... }
}
```

**Sửa**: tách method sang bean khác (sạch nhất), inject chính bean qua `@Lazy` self-reference, hoặc dùng `TransactionTemplate`. Cũng vì proxy, `@Transactional` trên method **`private`** hay `final` bị bỏ qua (từ Spring 6, CGLIB hỗ trợ `protected`/package-private).

## 2. Quy tắc rollback ra sao?

- **RuntimeException, Error**: rollback.
- **Checked exception**: commit (quy ước từ EJB: coi là kết quả nghiệp vụ có thể phục hồi).
- **Nuốt exception** bằng try/catch bên trong: không rollback.
- **Rollback thủ công**: `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.

## 3. readOnly, timeout, isolation làm gì?

- **`readOnly = true`**: Hibernate tắt dirty checking/flush, driver có thể đặt connection read-only, có thể route sang replica qua `AbstractRoutingDataSource`.
- **`timeout`**: số giây tối đa; áp cho câu query qua `Statement.setQueryTimeout` và kiểm trước mỗi câu, **không ngắt code Java** đang chạy.
- **`isolation`**: chỉ áp khi transaction mới bắt đầu; `DEFAULT` dùng mặc định của DB. Tham gia transaction có sẵn thì bị bỏ qua.

## Tóm tắt

- Gọi `this.method()` bỏ qua proxy: không transaction.
- Không có transaction trên method `private`.
- Checked exception mặc định vẫn commit.
- readOnly/timeout/isolation chỉ hiệu lực ở nơi transaction bắt đầu.

## Câu hỏi nối tiếp

- **`@Transactional` ở controller được không?** Được nhưng không nên; đặt ở service để transaction ngắn, ranh giới rõ.
- **Gọi HTTP/Kafka sau khi lưu?** Không gọi trong transaction; dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.
- **Timeout có dừng vòng lặp Java đang chạy không?** Không; nó chỉ áp lên câu SQL.
- **Bẫy:** "Có exception là rollback." Checked exception mặc định vẫn commit.
