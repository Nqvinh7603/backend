---
title: "3 câu tự hỏi khi review code AI viết"
description: "Code AI viết thường đúng ở đường chạy thường và sai khi có hai request cùng lúc, khi bị gọi lại, hoặc khi lỗi giữa chừng. Ba câu hỏi ngắn để bắt các lỗi đó trong code Spring, kèm ví dụ và cách sửa."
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
```mermaid
flowchart LR
  C["Code AI viết, test xanh"] --> Q1["Hai request cùng lúc?"]
  Q1 --> Q2["Bị gọi lại lần hai?"]
  Q2 --> Q3["Lỗi ở giữa chừng?"]
  Q3 --> M["Merge"]
```

- Test của AI thường chỉ chạy **một luồng, một lần, không lỗi**; production thì ngược lại.
- Câu 1: **hai request cùng lúc** thì sao? Tìm đọc-rồi-ghi không có khoá ở database.
- Câu 2: **bị gọi lại** thì sao? Retry, webhook gửi lại, Kafka giao lại đều có thật.
- Câu 3: **lỗi ở giữa** thì dữ liệu còn đúng không? Xem ranh giới transaction và lời gọi ra ngoài.
- Mỗi câu một test: chạy song song, gọi hai lần, ném lỗi giữa chừng.

**Đọc tiếp nếu:** bạn duyệt PR do Copilot, Cursor hay Claude viết mỗi ngày.
:::

## 1. Vấn đề

Một PR AI viết 200 dòng, test xanh, mô tả tự tin. Ba tuần sau: đơn bị trừ tiền hai lần, kho bán quá 12 món. Code không sai ở đường chạy thường; nó sai ở ba chỗ test không bao giờ chạm tới.

## 2. Ba câu hỏi

Đoạn code mẫu AI viết cho "thanh toán đơn":

```java
@Transactional
public void pay(long orderId) {
    Order order = orderRepo.findById(orderId).orElseThrow();
    if (order.isPaid()) return;                       // (1) kiểm rồi mới làm
    paymentGateway.charge(order.total());             // (3) gọi tiền thật trong transaction
    order.markPaid();
    stockService.decrease(order.items());             // (3) lỗi ở đây thì sao?
}
```

### 2.1 Hai request cùng lúc thì sao?

Hai lần bấm "Thanh toán" cùng đọc `isPaid() = false`, cùng trừ tiền. `@Transactional` không biến **đọc rồi ghi** thành một bước, `synchronized` thì nhả khoá trước khi commit và vô dụng khi chạy 2 pod.

Sửa: để database chặn, ví dụ `UPDATE orders SET status = 'PAYING' WHERE id = ? AND status = 'NEW'`, trả 0 dòng là đã có người làm.

### 2.2 Bị gọi lại lần hai thì sao?

Client timeout rồi gửi lại, cổng thanh toán gửi webhook hai lần, Kafka giao lại sau rebalance. Mỗi lời gọi có tác dụng phụ cần một **idempotency key** (mã chống làm hai lần), lưu kèm unique constraint.

```java
paymentGateway.charge(order.total(), "order-" + orderId);   // cổng trả lại kết quả cũ nếu trùng key
```

### 2.3 Lỗi ở giữa chừng thì sao?

`charge` thành công rồi `decrease` ném lỗi: transaction rollback, đơn về "chưa trả", **tiền thì đã trừ**. Rollback không hoàn tác được lời gọi ra ngoài. Thêm nữa, gọi HTTP trong transaction giữ connection suốt lúc chờ.

Sửa: ghi trạng thái và một bản ghi **outbox** trong transaction ngắn, gọi cổng thanh toán sau commit, kết quả về thì cập nhật đơn.

| Câu hỏi | Dấu hiệu trong code | Test chứng minh |
| --- | --- | --- |
| Hai request cùng lúc? | `find` rồi `if` rồi `save` | 20 luồng gọi cùng lúc, đếm kết quả |
| Bị gọi lại? | gọi API trả tiền, gửi mail, không có key | gọi 2 lần, tác dụng phụ chỉ 1 |
| Lỗi giữa chừng? | HTTP/Kafka trong `@Transactional` | mock ném lỗi ở bước cuối, soát dữ liệu |

## 3. Làm việc với AI

**Giao cho AI:** viết test song song (`ExecutorService` + `CountDownLatch`), test gọi hai lần, test ném lỗi giữa chừng cho chính code nó vừa viết.

**Tự kiểm trong code AI viết:**

- [ ] Mọi chỗ đọc rồi ghi đều có unique constraint, điều kiện `WHERE` hoặc version.
- [ ] Lời gọi trả tiền, gửi mail, gửi message có idempotency key.
- [ ] Không có HTTP hay Kafka bên trong `@Transactional`.
- [ ] Không có `synchronized`, `parallelStream` hay thread pool tự chế quanh transaction.

## 4. Bài tập

### Bài 1: consumer "nhanh hơn"

AI sửa consumer Kafka: listener chỉ `executor.submit(...)` rồi trả về, lag giảm từ 50.000 xuống 0. Bạn duyệt PR, câu nào trong ba câu bắt được lỗi?

::::deep[Lời giải Bài 1]
Câu 3: pod chết khi pool còn việc thì offset đã commit, việc mất hẳn. Lag giảm vì commit sớm, không phải vì xử lý xong. Chi tiết: [Kafka consumer đẩy record sang thread pool](https://steelreed.com/interview/messaging-kafka/kafka-consumer-thread-pool-offset-loss/).
::::

## Tóm tắt

- Test của AI chạy một luồng, một lần, không lỗi; hãy hỏi ba câu còn lại.
- Hai request cùng lúc: để database chặn, đừng tin `if` trong code.
- Bị gọi lại: mọi tác dụng phụ cần idempotency key.
- Lỗi giữa chừng: rollback không hoàn tác lời gọi ra ngoài; gọi sau commit hoặc dùng outbox.

Câu phỏng vấn liên quan: [synchronized trên method @Transactional](https://steelreed.com/interview/transactions/synchronized-transactional-lock-before-commit/) · [@Cacheable làm lộ hồ sơ người khác](https://steelreed.com/interview/caching-redis/cacheable-key-leaks-user-data/) · [parallelStream trong @Transactional](https://steelreed.com/interview/concurrency/parallel-stream-inside-transactional/). Đọc thêm: [Duyệt code AI viết: checklist theo rủi ro](/posts/duyet-code-ai-viet).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| happy path | /ˈhæpi pæθ/ | đường chạy thường, không lỗi | "AI-generated tests mostly cover the happy path." |
| race condition | /reɪs kənˈdɪʃn/ | lỗi do hai luồng chạy xen nhau | "Two concurrent requests caused a race condition." |
| idempotency key | /ˌaɪdemˈpoʊtənsi kiː/ | mã chống làm hai lần | "We pass an idempotency key to the payment gateway." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ ra bên ngoài | "Rollback cannot undo an external side effect." |
| outbox | /ˈaʊtbɑːks/ | bảng chờ gửi, ghi cùng transaction | "We write to an outbox table and publish after commit." |
