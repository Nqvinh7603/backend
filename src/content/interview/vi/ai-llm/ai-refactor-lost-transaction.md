---
title: "AI tách hàm \"không đổi hành vi\" mà dữ liệu bị ghi dở: lỗi ở đâu và chặn thế nào?"
level: mid
access: pro
order: 720
subtopic: ai-written-code
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
quiz:
  question: "AI tách phần ghi DB sang method `@Transactional` mới và gọi qua `this.saveAll(...)` trong cùng class. Lỗi giữa chừng thì sao?"
  options:
    - "Rollback bình thường, vì annotation vẫn nằm trên method đó"
    - "Spring báo lỗi lúc khởi động vì gọi nội bộ method `@Transactional`"
    - "Transaction được mở hai lần lồng nhau nên rollback hai lần"
    - "Không có transaction: gọi qua `this` bỏ qua proxy, dữ liệu ghi dở"
  answer: 3
  why: "`@Transactional` chạy qua proxy; self-invocation đi thẳng vào object nên không có transaction nào được mở. Spring không báo lỗi gì, nên cần test ép lỗi giữa chừng và kiểm rollback."
---

## Trả lời ngắn

Thường là `@Transactional` bị chuyển sang **method gọi nội bộ qua `this`**: gọi nội bộ **bỏ qua proxy**, nên cả chuỗi chạy **không có transaction** và lỗi giữa chừng để lại dữ liệu ghi dở.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy Spring"]
  P --> A["refund: mất annotation"]
  A -->|"this.applyRefund"| B["applyRefund: @Transactional"]
  B --> X["Không qua proxy,<br/>không transaction"]
```

**3 ý phải nói:**

1. `@Transactional` chạy qua **proxy**; gọi qua **`this`** (self-invocation) thì mất. Chi tiết ở [Cạm bẫy của @Transactional](/interview/transactions/transactional-self-invocation-rollback-rules/).
2. Chặn bằng **test đặc tả có trước refactor**: ép lỗi giữa chừng, kiểm **rollback**.
3. **ArchUnit**: `@Transactional` chỉ trên **method public tầng service**; soi kỹ mọi thay đổi "vô hại" trong refactor của AI.

## 1. Code sau refactor trông thế nào?

```java
public void refund(long orderId) {          // trước refactor: @Transactional ở đây
    Order order = orders.findById(orderId).orElseThrow();
    validate(order);
    applyRefund(order);                      // gọi qua this: không qua proxy
}

@Transactional                               // không có tác dụng khi gọi như trên
void applyRefund(Order order) { ... }
```

## 2. Chứng minh bằng test thế nào?

- **Test tích hợp**: cho bước `save` ném lỗi sau khi đã gọi cổng thanh toán, assert thay đổi trước đó **rollback**.
- Hoặc assert `TransactionSynchronizationManager.isActualTransactionActive()` trong method.
- Test phải **có trước refactor**, để nó bắt được thay đổi hành vi.

## 3. Quy tắc ArchUnit

```java
@ArchTest
static final ArchRule transactional_only_on_public_service_methods =
        methods().that().areAnnotatedWith(Transactional.class)
                .should().bePublic()
                .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");
```

Không chứng minh hết self-invocation, nhưng **chặn dạng hay gặp nhất**, và để agent **tự đọc lỗi mà sửa**.

## 4. Thay đổi "trông vô hại" khác cần soi?

- **Đổi thứ tự validate**.
- **Nuốt exception**.
- **Đổi giá trị mặc định**.
- **Gộp hai truy vấn** thành một.

## Câu hỏi nối tiếp

- **Gọi cổng thanh toán trong transaction có ổn không?** Không: giữ connection DB khi chờ mạng và không rollback được tiền; tách ra, dùng outbox hoặc idempotency key.
- **Bẫy:** "Refactor không đổi hành vi nên không cần test mới." Chính vì tưởng vậy mà transaction biến mất không ai thấy.
