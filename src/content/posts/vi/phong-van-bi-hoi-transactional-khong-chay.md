---
title: "Bị hỏi \"@Transactional không chạy\" khi phỏng vấn thì trả lời thế nào: 5 nguyên nhân và câu trả lời mẫu"
description: "Câu \"vì sao @Transactional không rollback\" gần như vòng phỏng vấn Spring nào cũng có. Người hỏi muốn nghe bạn hiểu proxy. Câu trả lời mẫu 30 giây, 5 nguyên nhân hay gặp kèm cách sửa, và các câu hỏi nối tiếp thường đi kèm."
date: 2026-12-21
area: spring
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "springboot"
tags: [interview, spring, transactional, proxy, transactions]
---

:::summary
- Người hỏi không cần bạn đọc thuộc tài liệu. Họ muốn nghe: **`@Transactional` chạy nhờ proxy**, cái gì không đi qua proxy thì không có transaction.
- **Nguyên nhân 1:** method gọi method trong cùng class (`this.save()`), không qua proxy.
- **Nguyên nhân 2 và 3:** method `private` hoặc `final`; checked exception mặc định **không rollback**.
- **Nguyên nhân 4 và 5:** tự `try/catch` nuốt exception; việc chạy trên **thread khác** (`@Async`, parallel stream).
- Nói được nguyên nhân **và cách sửa** cho từng cái là qua câu này ở mức mid.

**Đọc tiếp nếu:** bạn sắp phỏng vấn Spring Boot và mới chỉ biết "thêm `@Transactional` là có transaction".
:::

## 1. Người hỏi muốn nghe gì

Câu hỏi thường có dạng: "Em thêm `@Transactional` rồi mà lỗi giữa chừng dữ liệu vẫn lưu, vì sao?". Đây là câu lọc người dùng framework theo thói quen với người hiểu nó chạy thế nào.

Ý chốt chỉ có một: Spring bọc bean bằng một **proxy**. Proxy mở transaction trước khi gọi method thật và commit hoặc rollback sau đó. Lời gọi nào **không đi qua proxy** thì không có transaction.

## 2. Câu trả lời mẫu 30 giây

> "`@Transactional` chạy nhờ proxy của Spring AOP. Nên nó không có tác dụng khi gọi method trong cùng class, khi method là private hoặc final, hay khi object không phải Spring bean. Thêm nữa, mặc định Spring chỉ rollback với RuntimeException và Error; checked exception thì vẫn commit, trừ khi khai `rollbackFor`. Và nếu em tự catch exception mà không ném lại thì Spring không biết có lỗi, nên vẫn commit."

## 3. Năm nguyên nhân hay gặp

| # | Nguyên nhân | Cách sửa |
|---|---|---|
| 1 | Gọi `this.method()` trong cùng class | tách sang bean khác, hoặc `TransactionTemplate` |
| 2 | Method `private` hoặc `final` | để method `public`, không `final` |
| 3 | Ném checked exception | `rollbackFor = Exception.class` |
| 4 | `try/catch` nuốt exception | ném lại, hoặc `setRollbackOnly()` |
| 5 | Chạy trên thread khác | mỗi thread tự mở transaction của mình |

Ôn kỹ từng cái:

- [Cạm bẫy của @Transactional: self-invocation, checked exception, readOnly](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/)
- [So sánh các cách sửa self-invocation](https://steelreed.com/interview/transactions/transactional-self-invocation-fixes-compared/)
- [JDK dynamic proxy và CGLIB](https://steelreed.com/interview/spring-boot/spring-jdk-dynamic-proxy-vs-cglib/)
- [Parallel stream bên trong @Transactional](https://steelreed.com/interview/concurrency/parallel-stream-inside-transactional/)

## 4. Câu hỏi nối tiếp thường gặp

**"Method bên trong lỗi, method ngoài catch rồi chạy tiếp, lúc commit lại nổ `UnexpectedRollbackException`. Vì sao?"**
Method trong dùng chung transaction (`REQUIRED`) nên lỗi của nó đánh dấu cả transaction chỉ được rollback. Phần được phép lỗi riêng thì dùng `REQUIRES_NEW`. Ôn: [REQUIRES_NEW và NESTED](https://steelreed.com/interview/transactions/transactional-propagation-requires-new-nested/).

**"`readOnly = true` có chặn được lệnh ghi không?"**
Không hẳn. Sửa entity trong đó thì mất lặng lẽ, không báo lỗi. Ôn: [readOnly thật ra làm gì](https://steelreed.com/interview/transactions/transactional-readonly-what-it-does/).

**"Đặt `synchronized` lên method `@Transactional` có chống trùng được không?"**
Không, khoá nhả ra trước khi proxy commit. Ôn: [synchronized và @Transactional](https://steelreed.com/interview/transactions/synchronized-transactional-lock-before-commit/).

## 5. Ôn theo thứ tự nào

1. Proxy là gì, vì sao gọi trong cùng class thì mất transaction.
2. Quy tắc rollback: unchecked rollback, checked thì commit.
3. Propagation `REQUIRED` và `REQUIRES_NEW`.
4. `readOnly`, timeout và transaction dài.

Toàn bộ câu hỏi về transaction, sắp từ dễ tới khó: [Ôn phỏng vấn transaction](https://steelreed.com/interview/transactions/).
