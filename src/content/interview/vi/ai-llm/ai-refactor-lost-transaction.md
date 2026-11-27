---
title: "AI tách hàm \"không đổi hành vi\" mà dữ liệu bị ghi dở: lỗi ở đâu và chặn thế nào?"
level: mid
access: pro
order: 120
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
---

## Trả lời ngắn

Thường là `@Transactional` bị chuyển từ method public sang một method gọi nội bộ qua `this`. Spring áp transaction qua proxy, nên gọi nội bộ bỏ qua proxy (self-invocation) và cả chuỗi chạy không có transaction: lỗi giữa chừng để lại dữ liệu ghi dở. Chặn bằng test đặc tả có trước refactor (ép lỗi giữa chừng, kiểm rollback) và quy tắc ArchUnit buộc `@Transactional` chỉ nằm trên method public của tầng service.

## Giải thích sâu

```java
public void refund(long orderId) {          // trước refactor: @Transactional ở đây
    Order order = orders.findById(orderId).orElseThrow();
    validate(order);
    applyRefund(order);                      // gọi qua this: không qua proxy
}

@Transactional                               // không có tác dụng khi gọi như trên
void applyRefund(Order order) { ... }
```

- Test chứng minh: test tích hợp cho bước `save` ném lỗi sau khi đã gọi cổng thanh toán, assert thay đổi trước đó rollback; hoặc assert `TransactionSynchronizationManager.isActualTransactionActive()`.
- Quy tắc ArchUnit:

```java
@ArchTest
static final ArchRule transactional_only_on_public_service_methods =
        methods().that().areAnnotatedWith(Transactional.class)
                .should().bePublic()
                .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");
```

- Các thay đổi "trông vô hại" khác cần soi trong refactor của AI: đổi thứ tự validate, nuốt exception, đổi giá trị mặc định, gộp hai truy vấn thành một.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Gọi cổng thanh toán trong transaction có ổn không?" → giữ connection DB khi chờ mạng và không rollback được tiền; tách ra, dùng outbox hoặc idempotency key.
- Ý ghi điểm: nói được quy tắc ArchUnit không chứng minh hết self-invocation nhưng chặn dạng hay gặp nhất, và để agent tự đọc lỗi mà sửa.
