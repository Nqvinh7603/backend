---
title: "3 câu tự hỏi khi review code AI viết"
description: "Code AI viết hay qua hết test rồi hỏng khi khách bấm nút hai lần, khi một lời gọi bị gửi lại, hoặc khi lỗi rơi vào giữa chừng. Bài này đọc một hàm thanh toán Spring bằng đúng ba câu hỏi đó."
date: 2026-12-13
area: spring
level: mid
access: free
kind: practice
series: backend-advanced
tags: [code-review, ai-generated-code, transactional, idempotency, race-condition]
coverIcon: "lucide:scan-eye"
---

:::summary
Khi duyệt code AI viết, thử hình dung hai request vào cùng lúc, rồi một lời gọi bị gửi lại, rồi một lỗi ném ra ở giữa. Test đi kèm PR thường chỉ chạy một luồng, một lần, và mọi bước đều suôn sẻ. Cả ba câu hỏi đều viết được thành test, nên cứ bắt AI viết nốt rồi hãy bấm duyệt.
:::

Một PR do AI viết: 200 dòng, test xanh, phần mô tả viết rất tự tin. Bạn đọc một lượt, thấy ổn, bấm duyệt. Ba tuần sau có đơn bị trừ tiền hai lần, còn kho thì bán lố 12 món.

Đoạn thanh toán trong PR đó trông thế này:

```java
@Transactional
public void pay(long orderId) {
    Order order = orderRepo.findById(orderId).orElseThrow();
    if (order.isPaid()) return;                       // trả rồi thì thôi
    paymentGateway.charge(order.total());             // gọi sang cổng thanh toán, tiền thật
    order.markPaid();
    stockService.decrease(order.items());
}
```

Đọc từ trên xuống thì chẳng có gì để chê. Test đi kèm cũng đi đúng đường đó: một người mua, bấm một lần, kho còn hàng. Muốn thấy lỗi, bạn đọc lại thêm ba lượt, mỗi lượt với một tình huống khác.

## Hai request cùng lúc làm khách bị trừ tiền hai lần

Mạng chậm, khách bấm "Thanh toán" thêm cái nữa. Hai request cùng đọc ra `isPaid() = false`, cùng đi tiếp và cùng trừ tiền. `@Transactional` không ngăn được, vì ở mức cô lập mặc định hai transaction vẫn đọc được cùng một trạng thái cũ. Thêm `synchronized` cũng không đủ: khoá nhả ra khi [transaction còn chưa commit](https://steelreed.com/interview/transactions/synchronized-transactional-lock-before-commit/), và app chạy hai pod thì mỗi pod giữ một khoá riêng.

Cả hai request đều phải đi qua database, nên để database chặn: `UPDATE orders SET status = 'PAYING' WHERE id = ? AND status = 'NEW'`. Request nào sửa được một dòng thì đi tiếp, nhận về 0 dòng thì dừng vì đã có người làm rồi. Khi duyệt PR, cứ thấy `find`, rồi `if`, rồi `save` là nên hỏi câu này.

## Gọi lại cổng thanh toán sau timeout cần idempotency key

Giờ chỉ còn một request đi tiếp. Nó gọi cổng thanh toán, chờ một lúc rồi timeout. Tiền đã trừ chưa? Bạn không biết được: có thể lời gọi chưa tới nơi, cũng có thể cổng đã thu tiền nhưng câu trả lời bị mất trên đường về. Gọi lại thì có thể thu hai lần, không gọi lại thì đơn kẹt ở đó.

Vì vậy lời gọi phải mang theo một idempotency key, tức một mã cố định cho đúng việc này, để cổng nhận ra lần gọi sau là của cùng một việc:

```java
paymentGateway.charge(order.total(), "order-" + orderId);   // cổng trả lại kết quả cũ nếu trùng key
```

Key phải giống hệt nhau ở mọi lần gọi lại. Thấy `UUID.randomUUID()` sinh ra ngay trước lời gọi thì coi như chưa có key.

Bên nhận cũng gặp chuyện này: cổng gửi webhook hai lần, Kafka giao lại message sau rebalance. Lưu mã sự kiện vào một cột có unique constraint, lần thứ hai insert không được thì bỏ qua.

## Rollback không hoàn được tiền đã thu qua cổng thanh toán

`charge` chạy xong, `decrease` ném lỗi vì hết hàng. Transaction rollback, đơn quay về "chưa trả", còn tiền của khách thì đã đi. Rollback chỉ hoàn tác được những gì nằm trong database của bạn.

Còn một lỗi khó thấy hơn. Suốt lúc chờ cổng trả lời, transaction giữ một connection. Pool mặc định của Spring Boot có 10 connection, nên cổng chậm lại là mười khách đang trả tiền đủ làm cả app đứng chờ.

Cách sửa là tách ra hai bước. Bước đầu là một transaction ngắn: đổi trạng thái đơn, trừ kho, và ghi một dòng vào bảng outbox nói rằng đơn này cần thu tiền. Nếu hết hàng thì lỗi xảy ra ngay ở đây, khi khách chưa bị trừ tiền. Commit xong mới tới bước hai: một job đọc outbox, gọi cổng, có kết quả thì cập nhật đơn, thu không được thì trả hàng về kho.

Đổi lại, khách sẽ thấy đơn "đang xử lý" một lúc, và bạn phải quét thêm những đơn kẹt lâu ở trạng thái đó. Vì đây là tiền của khách nên phần việc thêm đó đáng làm.

## Ba test cho race condition, gọi lại và lỗi giữa chừng

Bạn là người đặt ra ba câu hỏi, còn việc viết test thì giao lại cho AI được:

- Cho 20 luồng gọi `pay` cùng lúc trên một đơn (`ExecutorService` và `CountDownLatch`). Cổng thanh toán giả chỉ được nhận một lời gọi.
- Cho lần gọi đầu timeout rồi gọi lại. Hai lời gọi sang cổng phải mang cùng một key.
- Cho bước cuối ném lỗi, rồi đọc lại database xem đơn, kho và tiền có khớp nhau không.

Test đầu tiên phải chạy với database thật, chẳng hạn qua Testcontainers, vì repository giả không khoá dòng nào cả. Và nhớ chạy cả ba trên code cũ trước. Test vừa viết mà đã xanh trên code đang lỗi thì nó chưa kiểm đúng chỗ.

Hai lỗi nữa cũng lọt qua test một luồng theo kiểu này: [`parallelStream` trong `@Transactional`](https://steelreed.com/interview/concurrency/parallel-stream-inside-transactional/), và [`@Cacheable` trả nhầm hồ sơ người khác](https://steelreed.com/interview/caching-redis/cacheable-key-leaks-user-data/). Danh sách đầy đủ hơn để soát PR có ở [checklist duyệt code AI theo rủi ro](https://steelreed.com/posts/duyet-code-ai-viet/).

## Bài tập

### Bài 1: Kafka consumer đẩy việc sang thread pool

AI sửa một Kafka consumer: listener chỉ gọi `executor.submit(...)` rồi trả về ngay, lag giảm từ 50.000 xuống 0. Bạn duyệt PR này. Câu nào trong ba câu trên bắt được lỗi?

::::deep[Lời giải Bài 1]
Câu thứ ba, lỗi ở giữa chừng. Listener trả về là offset được commit, trong khi việc vẫn còn nằm trong pool. Pod chết đúng lúc đó thì số việc ấy mất hẳn, Kafka không giao lại nữa. Lag về 0 chỉ vì commit sớm. Chi tiết ở câu [Kafka consumer đẩy record sang thread pool](https://steelreed.com/interview/messaging-kafka/kafka-consumer-thread-pool-offset-loss/).
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| happy path | /ˈhæpi pæθ/ | đường chạy thường, không lỗi | "AI-generated tests mostly cover the happy path." |
| race condition | /reɪs kənˈdɪʃn/ | lỗi do hai luồng chạy xen nhau | "Two concurrent requests caused a race condition." |
| idempotency key | /ˌaɪdemˈpoʊtənsi kiː/ | mã chống làm hai lần | "We pass an idempotency key to the payment gateway." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ ra bên ngoài | "Rollback cannot undo an external side effect." |
| outbox | /ˈaʊtbɑːks/ | bảng chờ gửi, ghi cùng transaction | "We write to an outbox table and publish after commit." |
