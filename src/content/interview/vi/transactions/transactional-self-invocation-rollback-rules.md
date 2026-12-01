---
title: "Những cạm bẫy của @Transactional: self-invocation, checked exception, readOnly và timeout?"
level: mid
access: free
order: 410
subtopic: spring-transactional
tags: [spring, transactional, aop]
posts: [orm-va-jpa-phan-2, ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor]
related: [transactional-propagation-requires-new-nested, lost-update-write-skew-serializable, long-transaction-harm-idle-in-transaction]
quiz:
  question: "Cấu hình mặc định: method `@Transactional` ghi 2 dòng rồi ném `IOException` (checked exception) ra ngoài. Hai dòng đó thế nào?"
  options:
    - "Bị rollback, vì mọi exception đều làm rollback"
    - "Được commit, vì mặc định chỉ rollback với `RuntimeException` và `Error`"
    - "Bị rollback, nhưng chỉ khi method là `public`"
    - "Treo transaction tới khi hết timeout rồi rollback"
  answer: 1
  why: "Mặc định Spring chỉ rollback với unchecked exception (`RuntimeException`, `Error`); checked exception vẫn commit trừ khi khai báo `rollbackFor = Exception.class`."
---

## Trả lời ngắn

`@Transactional` chạy qua **proxy AOP**, nên gọi method trong cùng class (`this.save()`) **bỏ qua proxy** và không có transaction. Mặc định chỉ rollback với **`RuntimeException` và `Error`**: **checked exception vẫn commit**.

```mermaid
flowchart TD
  C["Bean khác gọi place"] --> P["Proxy mở transaction"]
  P --> M["Method chạy"]
  M -->|"RuntimeException, Error"| RB["Rollback"]
  M -->|"xong, hoặc checked exception"| CM["Commit"]
  S["this.place trong class"] -->|"bỏ qua proxy"| N["Không có transaction"]
```

**3 ý phải nói:**

1. Gọi **`this.method()`** bỏ qua proxy nên **không có transaction**; method `private`/`final` cũng bị bỏ qua; sửa bằng **tách sang bean khác** hoặc `TransactionTemplate`.
2. **Checked exception vẫn commit**, trừ khi khai báo `rollbackFor = Exception.class`; nuốt exception bằng try/catch bên trong thì **không rollback**.
3. **`readOnly`, `timeout`, `isolation`** chỉ hiệu lực ở nơi **transaction bắt đầu**; `timeout` không ngắt code Java đang chạy.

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

## 4. Một lời gọi `@Transactional` chạy qua những bước nào?

1. Gọi vào **proxy**; proxy hỏi `PlatformTransactionManager` mở transaction (hoặc tham gia transaction đang có, theo propagation).
2. Connection được **gắn vào thread** hiện tại, nên mọi repository trong method dùng chung connection đó.
3. Method chạy xong: **commit**. Ném exception thuộc diện rollback: **rollback**. Rồi trả connection về pool.

Vì vậy đặt ở tầng service: "lưu đơn, trừ kho, ghi lịch sử" thành công cùng nhau hoặc không thành công cái nào.

## Câu hỏi nối tiếp

- **`@Transactional` ở controller được không?** Được nhưng không nên; đặt ở service để transaction ngắn, ranh giới rõ.
- **Gọi HTTP/Kafka sau khi lưu?** Không gọi trong transaction; dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox.
- **Timeout có dừng vòng lặp Java đang chạy không?** Không; nó chỉ áp lên câu SQL.
- **Bẫy:** "Có exception là rollback." Checked exception mặc định vẫn commit.
