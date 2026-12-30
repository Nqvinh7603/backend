---
title: "Bị hỏi \"@Transactional không chạy\" khi phỏng vấn thì trả lời thế nào: 5 nguyên nhân và câu trả lời mẫu"
description: "Đoạn code có @Transactional mà lỗi xong dữ liệu vẫn nằm trong bảng. Cách lần ra nguyên nhân từ cái proxy của Spring, câu trả lời gọn trong nửa phút, và ba câu người phỏng vấn hay hỏi tiếp."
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
`@Transactional` chạy nhờ một lớp bọc quanh bean, gọi là proxy. Gặp ca không rollback thì xem hai thứ theo thứ tự: lời gọi có đi qua proxy không, rồi exception nào đã ra khỏi method. Nói được như vậy kèm cách sửa là đủ cho câu này ở mức mid.
:::

Người phỏng vấn đưa bạn đoạn code dưới đây và kể: tối qua nhập 500 đơn, tới đơn thứ 213 thì ổ đĩa đầy, hàm báo lỗi rồi dừng. Đơn 213 đáng lẽ phải biến mất. Sáng ra nó vẫn nằm trong bảng, chỉ thiếu hoá đơn.

```java
@Service
class OrderService {
    public void importAll(List<Order> orders) throws IOException {
        for (Order o : orders) place(o);
    }

    @Transactional
    public void place(Order o) throws IOException {
        orderRepo.save(o);
        invoiceFile.write(o);   // ổ đĩa đầy: IOException
    }
}
```

"Method `place` có `@Transactional`, vì sao không rollback?" Đoạn này có hai lỗi, nhiều người tìm ra một rồi dừng.

## Gọi method trong cùng class không đi qua proxy

**`@Transactional` chỉ chạy khi lời gọi đi qua proxy, mà gọi method trong cùng class thì đi thẳng, không có transaction nào được mở.**

- Controller gọi `place`: gặp proxy, object Spring bọc bên ngoài `OrderService`. Proxy mở transaction, gọi method thật, rồi commit hoặc rollback.
- `importAll` gọi `place(o)`: tức là `this.place(o)`, proxy không biết. `save` tự lưu xong trước khi tới lượt ghi hoá đơn.

Nên chuyển `place` sang bean khác, ví dụ `OrderWriter`, rồi inject vào. Chỉ vài dòng cần transaction thì bọc bằng `TransactionTemplate`. Cách khác có ở [bài so sánh](https://steelreed.com/interview/transactions/transactional-self-invocation-fixes-compared/).

## Checked exception không làm transaction rollback

**Mặc định Spring chỉ rollback với `RuntimeException` và `Error`. Gặp checked exception như `IOException` thì nó vẫn commit.**

Vì vậy tách bean xong, đơn 213 vẫn nằm trong bảng. Có hai cách sửa:

- Một method: thêm `rollbackFor = Exception.class` vào annotation.
- Cả app, từ Spring 6.2: `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`.

Quy tắc đầy đủ nằm ở [cạm bẫy của @Transactional](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/).

## Câu trả lời mẫu khi @Transactional không có tác dụng

**Trả lời theo thứ tự đi tìm lỗi: lời gọi có qua proxy không, exception loại gì, có bị catch không, có chạy ở thread khác không.**

> "`@Transactional` chạy nhờ proxy của Spring, nên trước hết em xem lời gọi có đi qua proxy không. Gọi method trong cùng class, hay method là private, final thì không có transaction. Nếu đã đi qua rồi thì em xem exception: mặc định chỉ RuntimeException và Error làm rollback, checked exception vẫn commit nếu chưa khai rollbackFor. Sau đó em xem có chỗ nào catch mất exception, hoặc phần ghi đang chạy ở thread khác."

Mỗi vế có thể bị hỏi sâu thêm một bước:

| Trường hợp | Chuyện xảy ra |
| --- | --- |
| `private` | Bị bỏ qua, không báo lỗi. Đừng nói "bắt buộc phải public": từ Spring 6, `protected` và package-private vẫn có transaction với proxy CGLIB |
| `final` | Code chạy trên object proxy, nơi `orderRepo` là `null`, thường ném `NullPointerException` ([JDK dynamic proxy và CGLIB](https://steelreed.com/interview/spring-boot/spring-jdk-dynamic-proxy-vs-cglib/)) |
| `catch` rồi chỉ ghi log | Proxy vẫn commit. Hãy ném lại, hoặc gọi `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()` |
| `@Async`, [parallel stream](https://steelreed.com/interview/concurrency/parallel-stream-inside-transactional/) | Chạy ở thread khác nên không rollback theo. Mỗi thread phải tự mở transaction |

## Câu hỏi tiếp về REQUIRES_NEW, readOnly và synchronized

**Ba câu hỏi tiếp đều xoay quanh việc ai mở transaction, lúc nào commit và Hibernate có gửi `UPDATE` hay không.**

| Câu hỏi | Trả lời |
| --- | --- |
| Method ngoài đã catch lỗi, sao vẫn gặp `UnexpectedRollbackException`? | Hai method chung transaction (`REQUIRED`), lỗi bên trong đánh dấu cả transaction phải rollback. Phần được phép lỗi riêng thì dùng `REQUIRES_NEW`, đổi lại mỗi request giữ hai connection ([xem thêm](https://steelreed.com/interview/transactions/transactional-propagation-requires-new-nested/)) |
| `readOnly = true` có chặn lệnh ghi không? | Với entity của Hibernate thì không báo lỗi mà cũng không có `UPDATE`, thay đổi bị mất ([xem thêm](https://steelreed.com/interview/transactions/transactional-readonly-what-it-does/)) |
| Thêm `synchronized` để khỏi bán trùng được không? | Không. Khoá nhả ra trước khi proxy commit, request kế tiếp có thể đọc số cũ ([xem thêm](https://steelreed.com/interview/transactions/synchronized-transactional-lock-before-commit/)) |

## Tự chạy lại lỗi @Transactional trước buổi phỏng vấn

**Dựng lại đoạn code đầu bài và đếm số dòng sau mỗi lần sửa, bạn sẽ thấy tận mắt hai lỗi tách rời nhau.**

In `TransactionSynchronizationManager.isActualTransactionActive()` trong `place`:

1. Chưa sửa: `false`, còn một dòng.
2. Tách bean: `true`, vẫn một dòng.
3. Thêm `rollbackFor`: `true`, không còn dòng nào.

Còn thời gian thì đọc tiếp propagation, `readOnly` và timeout ở [phần phỏng vấn transaction](https://steelreed.com/interview/transactions/).
