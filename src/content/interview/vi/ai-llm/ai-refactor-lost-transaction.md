---
title: "AI tách hàm \"không đổi hành vi\" mà dữ liệu bị ghi dở: lỗi ở đâu và chặn thế nào?"
level: mid
access: pro
order: 620
subtopic: ai-written-code
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
---

## Trả lời ngắn

Thường là `@Transactional` bị **chuyển từ method public sang một method gọi nội bộ qua `this`**. Spring áp transaction **qua proxy**, nên gọi nội bộ **bỏ qua proxy** (self-invocation) và cả chuỗi chạy **không có transaction**: lỗi giữa chừng để lại dữ liệu ghi dở. Chặn bằng **test đặc tả có trước refactor** (ép lỗi giữa chừng, kiểm rollback) và **quy tắc ArchUnit** buộc `@Transactional` chỉ nằm trên method public tầng service.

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

## Tóm tắt

- `@Transactional` hoạt động qua proxy; gọi qua `this` thì mất.
- Test đặc tả có trước refactor: ép lỗi, kiểm rollback.
- ArchUnit: `@Transactional` chỉ trên method public tầng service.
- Soi kỹ các thay đổi "vô hại" trong refactor của AI.

## Câu hỏi nối tiếp

- **Gọi cổng thanh toán trong transaction có ổn không?** Không: giữ connection DB khi chờ mạng và không rollback được tiền; tách ra, dùng outbox hoặc idempotency key.
- **Sửa self-invocation thế nào?** Đặt `@Transactional` trên method public được gọi từ ngoài, hoặc tách sang bean khác.
- **Bẫy:** "Refactor không đổi hành vi nên không cần test mới." Chính vì tưởng vậy mà transaction biến mất không ai thấy.

::::deep[Vì sao proxy bỏ qua lời gọi qua `this`]
Spring tạo một proxy bọc bean; code bên ngoài gọi proxy, proxy mở transaction rồi gọi bean thật. Bên trong bean thật, `this.applyRefund()` gọi thẳng object, **không đi qua proxy**, nên annotation không được xử lý. Ngoài ra, trước Spring Framework 6, `@Transactional` trên method không public bị bỏ qua với proxy dựa trên class; từ 6.0 method protected/package-private được hỗ trợ, nhưng self-invocation vẫn không.
::::
