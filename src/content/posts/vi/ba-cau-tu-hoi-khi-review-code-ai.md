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

Một PR do AI viết: 200 dòng, test xanh. Bạn đọc một lượt, thấy ổn, bấm duyệt. Ba tuần sau có đơn bị trừ tiền hai lần, còn kho thì bán lố 12 món. Đoạn thanh toán trong PR đó:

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

Test đi kèm chỉ có một người mua, bấm một lần, kho còn hàng. Muốn thấy lỗi, bạn đọc lại thêm ba lượt, mỗi lượt với một tình huống khác.

## Hai request cùng lúc làm khách bị trừ tiền hai lần

**Khách bấm hai lần thì hai request cùng đọc ra `isPaid() = false` và cùng trừ tiền. Hãy để database chặn bằng câu `UPDATE` có điều kiện.**

| Cách | Chặn được không | Vì sao |
| --- | --- | --- |
| `@Transactional` | Không | Ở mức cô lập mặc định, hai transaction vẫn đọc được cùng một trạng thái cũ |
| `synchronized` | Không đủ | Khoá nhả ra khi [transaction còn chưa commit](https://steelreed.com/interview/transactions/synchronized-transactional-lock-before-commit/), và app chạy hai pod thì mỗi pod giữ một khoá riêng |
| `UPDATE orders SET status = 'PAYING' WHERE id = ? AND status = 'NEW'` | Được | Cả hai request đều phải đi qua database. Sửa được một dòng thì đi tiếp, nhận về 0 dòng thì dừng |

Khi duyệt PR, cứ thấy `find`, rồi `if`, rồi `save` là nên hỏi câu này.

## Gọi lại cổng thanh toán sau timeout cần idempotency key

**Timeout không cho biết tiền đã trừ hay chưa, nên mọi lần gọi lại phải mang cùng một idempotency key, tức một mã cố định cho đúng việc này.**

Có thể cổng đã thu tiền nhưng câu trả lời bị mất. Gọi lại thì có thể thu hai lần, không gọi lại thì đơn kẹt.

```java
paymentGateway.charge(order.total(), "order-" + orderId);   // cổng trả lại kết quả cũ nếu trùng key
```

- Thấy `UUID.randomUUID()` sinh ra ngay trước lời gọi thì coi như chưa có key, vì mỗi lần gọi lại là một mã khác.
- Bên nhận cũng bị trùng: cổng gửi webhook hai lần, Kafka giao lại message sau rebalance. Lưu mã sự kiện vào một cột có unique constraint, lần thứ hai insert không được thì bỏ qua.

## Rollback không hoàn được tiền đã thu qua cổng thanh toán

**Rollback chỉ hoàn tác được những gì nằm trong database của bạn. `decrease` ném lỗi thì đơn về "chưa trả", còn tiền của khách đã đi.**

Gọi cổng trong transaction còn giữ một connection suốt lúc chờ. Pool mặc định của Spring Boot có 10 connection, nên cổng chậm lại là mười khách đang trả tiền đủ làm cả app đứng chờ.

Tách ra hai bước:

1. Một transaction ngắn: đổi trạng thái đơn, trừ kho, ghi một dòng vào bảng outbox nói rằng đơn này cần thu tiền. Hết hàng thì lỗi ngay ở đây, khi khách chưa bị trừ tiền.
2. Commit xong, một job đọc outbox, gọi cổng rồi cập nhật đơn. Thu không được thì trả hàng về kho.

Đổi lại, khách thấy đơn "đang xử lý" một lúc, và bạn phải quét thêm những đơn kẹt lâu ở trạng thái đó. Vì là tiền của khách nên phần việc này đáng làm.

## Ba test cho race condition, gọi lại và lỗi giữa chừng

**Bạn đặt ra ba câu hỏi, còn việc viết test thì giao lại cho AI được, miễn là test phải đỏ trên code đang lỗi.**

- Cho 20 luồng gọi `pay` cùng lúc trên một đơn (`ExecutorService` và `CountDownLatch`). Cổng thanh toán giả chỉ được nhận một lời gọi.
- Cho lần gọi đầu timeout rồi gọi lại. Hai lời gọi sang cổng phải mang cùng một key.
- Cho bước cuối ném lỗi, rồi đọc lại database xem đơn, kho và tiền có khớp nhau không.

Test đầu tiên phải chạy với database thật, chẳng hạn qua Testcontainers, vì repository giả không khoá dòng nào. Chạy cả ba trên code cũ trước: test nào đã xanh ở đó thì chưa kiểm đúng chỗ.

Hai lỗi nữa cũng lọt qua test một luồng: [`parallelStream` trong `@Transactional`](https://steelreed.com/interview/concurrency/parallel-stream-inside-transactional/), và [`@Cacheable` trả nhầm hồ sơ người khác](https://steelreed.com/interview/caching-redis/cacheable-key-leaks-user-data/). Danh sách đầy đủ hơn: [checklist duyệt code AI theo rủi ro](https://steelreed.com/posts/duyet-code-ai-viet/).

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
