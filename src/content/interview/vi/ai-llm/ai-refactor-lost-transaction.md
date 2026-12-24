---
title: "AI tách hàm \"không đổi hành vi\" mà dữ liệu bị ghi dở: lỗi ở đâu và chặn thế nào?"
level: mid
access: pro
order: 730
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
  wrong:
    - "Annotation chỉ có tác dụng khi lời gọi đi qua proxy của Spring; gọi qua `this` thì nó bị bỏ qua."
    - "Spring không phát hiện self-invocation: ứng dụng khởi động bình thường và chạy không có transaction."
    - "Không có transaction nào được mở, nên chẳng có gì để rollback; các dòng đã ghi vẫn nằm lại."
---

## Trả lời ngắn

Thường là `@Transactional` nằm ở **method gọi qua `this`**: **bỏ qua proxy**, nên chạy **không có transaction** và lỗi giữa chừng để lại dữ liệu ghi dở.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy Spring"]
  P --> A["refund: mất annotation"]
  A -->|"this.applyRefund"| B["applyRefund: @Transactional"]
  B --> X["Không qua proxy,<br/>không transaction"]
```

**3 ý phải nói:**

1. Self-invocation làm mất `@Transactional`.
2. Viết test ép lỗi giữa chừng trước khi refactor.
3. ArchUnit giữ luật cho cả người lẫn AI.

## 1. Code sau refactor trông thế nào?

Giống gửi thư bảo đảm phải qua bưu điện (proxy): tự tay đưa cho người nhận thì không có bảo đảm nào.

```java
public void importOrders(List<Order> orders) {
    validate(orders);
    this.saveAll(orders);   // gọi qua this: không qua proxy, không có transaction
}
@Transactional public void saveAll(List<Order> orders) { ... }
```

Chi tiết ở [Cạm bẫy của @Transactional](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/).

## 2. Chứng minh bằng test thế nào?

- Cho repository ném lỗi ở bản ghi thứ 3.
- Kiểm database không còn bản ghi nào của lần import đó (rollback).
- Viết test này **trước** khi để AI refactor.

## 3. Quy tắc ArchUnit

`@Transactional` chỉ đặt trên method `public` ở tầng service, và không gọi method transactional qua `this`.

## Câu hỏi nối tiếp

- **Thay đổi "trông vô hại" khác cần soi?** Đổi thứ tự gọi, nuốt exception, đổi `@Async`, đổi kiểu trả về.
- **Spring có báo lỗi không?** Không, code vẫn chạy bình thường, chỉ thiếu transaction.
- **Bẫy:** "Test xanh sau refactor nghĩa là hành vi giữ nguyên." Test không ép lỗi giữa chừng sẽ không thấy mất rollback.
