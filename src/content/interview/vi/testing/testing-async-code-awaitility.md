---
title: "Test code bất đồng bộ (@Async, Kafka listener) thế nào mà không dùng Thread.sleep?"
level: mid
access: pro
order: 240
subtopic: integration-tests
tier: extended
tags: [awaitility, async, kafka, flaky-test, integration-test]
posts: [test-spring-boot-slice-va-testcontainers, spring-kafka-spring-amqp-thuc-chien]
related: [spring-async-pitfalls, testcontainers-vs-h2-integration-tests, wiremock-third-party-api-tests, agent-disables-flaky-tests]
quiz:
  question: "Test gửi event lên Kafka rồi `Thread.sleep(2000)` trước khi kiểm DB. Trên CI thỉnh thoảng đỏ. Sửa thế nào?"
  options:
    - "Tăng lên `Thread.sleep(10000)` cho chắc"
    - "Dùng `await().atMost(10, SECONDS).untilAsserted(...)`: kiểm lặp lại tới khi đúng hoặc hết hạn"
    - "Gọi thẳng method listener trong test, bỏ qua Kafka"
    - "Đánh dấu test chỉ chạy trên máy dev"
  answer: 1
  why: "Awaitility hỏi lại mỗi 100 ms (mặc định) và qua ngay khi điều kiện đúng, nên nhanh khi máy nhanh và chờ đủ khi CI chậm. Sleep dài chỉ làm bộ test chậm mà vẫn có thể đỏ."
  wrong:
    - "Lần chạy nào cũng mất thêm 10 giây, và CI chậm hơn mức đó thì test vẫn đỏ."
    - "Hợp cho unit test logic, nhưng khi đó topic, deserialize và cấu hình listener không còn được kiểm."
    - "Bỏ test khỏi CI là mất lưới chặn; lỗi chỉ lộ ra sau khi merge."
---

## Trả lời ngắn

**Awaitility** kiểm lại điều kiện mỗi 100 ms (mặc định), **qua ngay khi đúng**, đỏ khi **hết hạn**. Unit test thì cho code **chạy đồng bộ**.

| Cách | Máy nhanh | CI chậm |
| --- | --- | --- |
| `Thread.sleep(2000)` | chờ thừa 2 s | vẫn có thể đỏ |
| Awaitility, tối đa 10 s | qua sau vài trăm ms | chờ thêm, vẫn xanh |
| Executor đồng bộ (unit test) | không chờ | không chờ |

**3 ý phải nói:**

1. Chờ theo điều kiện, không theo thời gian.
2. Unit test: thay executor bằng bản chạy đồng bộ.
3. Integration test: Awaitility có hạn tối đa rõ ràng.

## 1. Viết thế nào?

Giống chờ nước sôi: nhìn ấm vài giây một lần, không hẹn giờ cứng 5 phút.

```java
kafkaTemplate.send("orders", event);

await().atMost(Duration.ofSeconds(10))
       .untilAsserted(() -> assertThat(repo.findById(id)).isPresent());
```

## 2. Unit test thì sao?

- Tiêm `Executor` thay vì tự tạo; test truyền `Runnable::run` hoặc `SyncTaskExecutor` để chạy ngay.
- `CompletableFuture`: test gọi `get(5, SECONDS)` (`join()` không có timeout), không sleep.
- Code có hẹn giờ: tiêm `Clock` và đẩy giờ, xem [test code dùng now()](https://steelreed.com/interview/testing/inject-clock-time-dependent-tests/).

## Câu hỏi nối tiếp

- **Kiểm "không có gì xảy ra" thế nào?** `await().during(2, SECONDS).until(...)`: điều kiện phải đúng suốt khoảng đó.
- **Test async chạy song song lẫn nhau?** Mỗi test dùng id, topic hay key riêng để không đọc nhầm dữ liệu.
- **Bẫy:** "Tăng sleep là hết flaky." Bộ test chậm thêm mà CI lúc tải cao vẫn đỏ.
