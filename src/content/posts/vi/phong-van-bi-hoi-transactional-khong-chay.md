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

"Method `place` có `@Transactional` đàng hoàng, vì sao không rollback?" Nhiều người tìm ra một lỗi rồi dừng. Đoạn này có hai.

## Gọi method trong cùng class không đi qua proxy

Lỗi đầu tiên nằm ở dòng gọi `place(o)`. Spring không sửa code của `OrderService`. Lúc khởi động, nó tạo thêm một object bọc bên ngoài, gọi là proxy, và đưa object đó cho bất cứ ai inject `OrderService`. Controller gọi `place` thì gặp proxy trước. Proxy mở transaction, gọi method thật, xong thì commit hoặc rollback.

`importAll` thì đang đứng sẵn bên trong object thật. Dòng `place(o)` nghĩa là `this.place(o)`, đi thẳng tới method, proxy không biết có lời gọi này. Không có transaction nào được mở, nên `save` tự lưu xong phần của nó trước khi tới lượt ghi hoá đơn.

Cách sửa mình chọn trước là chuyển `place` sang bean khác, ví dụ `OrderWriter`, rồi inject vào. Khi chỉ vài dòng cần transaction thì bọc đúng mấy dòng đó bằng `TransactionTemplate`, khỏi thêm class. Mấy cách còn lại có ở [bài so sánh](https://steelreed.com/interview/transactions/transactional-self-invocation-fixes-compared/).

## Checked exception không làm transaction rollback

Tách bean xong rồi chạy lại, đơn 213 vẫn nằm trong bảng. Lần này transaction có mở thật. Lỗi thứ hai là loại exception: `invoiceFile.write` ném `IOException`, một checked exception, mà mặc định Spring chỉ rollback với `RuntimeException` và `Error`. Gặp `IOException` thì nó commit, rồi mới để exception đi ra ngoài.

Thêm `rollbackFor = Exception.class` vào annotation là hết. Từ Spring 6.2 có thể đổi cho cả app bằng `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`, đỡ phải nhớ ở từng method. Quy tắc đầy đủ nằm ở [cạm bẫy của @Transactional](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/).

## Câu trả lời mẫu khi @Transactional không có tác dụng

Nhiều người phỏng vấn không đưa code mà chỉ hỏi miệng: "em kể vài trường hợp `@Transactional` không có tác dụng". Bạn có khoảng nửa phút:

> "`@Transactional` chạy nhờ proxy của Spring, nên trước hết em xem lời gọi có đi qua proxy không. Gọi method trong cùng class, hay method là private, final thì không có transaction. Nếu đã đi qua rồi thì em xem exception: mặc định chỉ RuntimeException và Error làm rollback, checked exception vẫn commit nếu chưa khai rollbackFor. Sau đó em xem có chỗ nào catch mất exception, hoặc phần ghi đang chạy ở thread khác."

Kể theo thứ tự đi tìm lỗi như vậy dễ nhớ hơn học thuộc năm nguyên nhân. Vế nào cũng có thể bị hỏi sâu thêm một bước.

Method `private` bị bỏ qua mà không có lỗi nào hiện ra. Đừng nói "bắt buộc phải public", vì từ Spring 6, method `protected` và package-private cũng có transaction khi proxy được tạo bằng CGLIB. Với `final` thì chuyện còn lạ hơn: proxy không ghi đè được method đó, nên code chạy ngay trên object proxy, nơi `orderRepo` đang là `null`. Thường bạn thấy `NullPointerException` trước khi kịp nghĩ tới transaction. Lý do nằm ở [JDK dynamic proxy và CGLIB](https://steelreed.com/interview/spring-boot/spring-jdk-dynamic-proxy-vs-cglib/).

`catch` rồi chỉ ghi log thì proxy thấy method kết thúc bình thường và commit. Hãy ném lại. Buộc phải giữ exception ở trong thì gọi `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.

Transaction gắn với thread đã mở nó. Phần ghi nằm trong `@Async` hay [parallel stream](https://steelreed.com/interview/concurrency/parallel-stream-inside-transactional/) chạy ở thread khác, trên connection khác, nên method ngoài rollback thì phần đó vẫn còn. Mỗi thread phải tự mở transaction của mình.

## Câu hỏi tiếp về REQUIRES_NEW, readOnly và synchronized

"Method trong lỗi, method ngoài catch rồi chạy tiếp, tới lúc commit lại gặp `UnexpectedRollbackException`." Hai method dùng chung một transaction (`REQUIRED` là mặc định), method trong ném lỗi là cả transaction bị đánh dấu chỉ được rollback. Phần nào được phép lỗi riêng, như ghi nhật ký, thì cho chạy với `REQUIRES_NEW`. Nhớ nói thêm nhược điểm: mỗi request giữ hai connection cùng lúc. Xem [REQUIRES_NEW và NESTED](https://steelreed.com/interview/transactions/transactional-propagation-requires-new-nested/).

"`readOnly = true` có chặn được lệnh ghi không?" Với entity của Hibernate thì bạn gọi setter thoải mái, không có lỗi, và cũng không có câu UPDATE nào. Thay đổi bị mất mà không có thông báo nào, nguy hiểm hơn là bị chặn. Xem [readOnly thật ra làm gì](https://steelreed.com/interview/transactions/transactional-readonly-what-it-does/).

"Thêm `synchronized` vào method `@Transactional` để khỏi bán trùng được không?" Không được, vì khoá nhả ra khi method kết thúc, còn proxy commit sau đó. Request kế tiếp có thể chạy vào đúng khoảng giữa đó và đọc số cũ. Xem [synchronized và @Transactional](https://steelreed.com/interview/transactions/synchronized-transactional-lock-before-commit/).

## Tự chạy lại lỗi @Transactional trước buổi phỏng vấn

Dựng lại đoạn code đầu bài trên máy mình, in `TransactionSynchronizationManager.isActualTransactionActive()` trong `place`, rồi đếm số dòng trong bảng sau mỗi lần sửa. Bạn sẽ thấy `false` và một dòng, rồi `true` mà vẫn một dòng, cuối cùng là `true` và không còn dòng nào.

Còn thời gian thì đọc tiếp propagation, `readOnly` và timeout ở [phần phỏng vấn transaction](https://steelreed.com/interview/transactions/).
