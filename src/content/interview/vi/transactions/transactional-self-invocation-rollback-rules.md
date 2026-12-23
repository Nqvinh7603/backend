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
  wrong:
    - "Mặc định chỉ `RuntimeException` và `Error` làm rollback. `IOException` không thuộc hai loại đó."
    - "`public` liên quan tới việc proxy có chặn được method hay không, không đổi luật rollback."
    - "Exception ra khỏi method là Spring kết thúc transaction ngay, không đợi timeout."
---

## Trả lời ngắn

`@Transactional` chạy qua **proxy** (lớp bọc ngoài bean), nên gọi method trong cùng class (`this.save()`) **bỏ qua proxy** và không có transaction. Mặc định chỉ rollback với **`RuntimeException` và `Error`**: checked exception **vẫn commit**.

```mermaid
flowchart TD
  C["Bean khác gọi place"] --> P["Proxy mở transaction"]
  P --> M["Method chạy"]
  M -->|"RuntimeException, Error"| RB["Rollback"]
  M -->|"xong, hoặc checked exception"| CM["Commit"]
  S["this.place trong class"] -->|"bỏ qua proxy"| N["Không có transaction"]
```






**3 ý phải nói:**

1. Gọi `this.method()` thì không có transaction.
2. Checked exception mặc định vẫn commit.
3. `timeout` không ngắt code Java đang chạy.

## 1. Self-invocation trông thế nào?

Giống gọi thẳng vào phòng giám đốc mà không qua lễ tân: lễ tân (proxy) không biết nên không ghi sổ.

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) { orders.forEach(this::place); } // không có transaction
    @Transactional public void place(Order o) { ... }
}
```

Sửa: **tách sang bean khác** hoặc dùng `TransactionTemplate`. Method `private` cũng bị bỏ qua.

## 2. Quy tắc rollback ra sao?

- **RuntimeException, Error**: rollback.
- **Checked exception** (như `IOException`): commit, trừ khi `rollbackFor = Exception.class`. Đổi cho cả app (Spring 6.2+): `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`.
- **Bắt exception rồi nuốt**: không rollback.

## 3. readOnly, timeout làm gì?

- **`readOnly = true`**: Hibernate bỏ kiểm tra thay đổi; **không tự** sang replica, phải tự cấu hình định tuyến.
- **`timeout`**: chỉ áp lên câu SQL, **không dừng** vòng lặp Java.
- Cả hai chỉ có tác dụng ở nơi **transaction bắt đầu**.

## Câu hỏi nối tiếp

- **Đặt `@Transactional` ở controller được không?** Được nhưng không nên; đặt ở service cho ranh giới rõ.
- **Gọi Kafka/HTTP sau khi lưu?** `@TransactionalEventListener(phase = AFTER_COMMIT)` nếu mất được; không được mất thì outbox.
- **Bẫy:** "Có exception là rollback." Checked exception mặc định vẫn commit.
