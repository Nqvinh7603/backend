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

Awaitility kiểm lại điều kiện mỗi 100 ms (mặc định), đúng thì qua ngay, hết hạn thì đỏ. Unit test thì cho code chạy đồng bộ.

| Cách | Máy nhanh | CI chậm |
| --- | --- | --- |
| `Thread.sleep(2000)` | chờ thừa 2 s | vẫn có thể đỏ |
| Awaitility, tối đa 10 s | qua sau vài trăm ms | chờ thêm, vẫn xanh |
| Executor đồng bộ (unit test) | không chờ | không chờ |

**3 ý phải nói:**

1. Chờ theo điều kiện, không theo thời gian.
2. Unit test: thay executor bằng bản đồng bộ.
3. Integration test: Awaitility với hạn tối đa rõ ràng.

## 1. Chờ Kafka listener ghi DB bằng Awaitility

`kafkaTemplate.send()` trả về trước khi listener kịp đọc message. Kiểm DB ngay dòng sau thì gần như chắc chắn chưa có gì. Listener nhanh hay chậm còn tuỳ máy, nên test phải hỏi lại nhiều lần:

```java
kafkaTemplate.send("orders", event);

await().atMost(Duration.ofSeconds(10))
       .untilAsserted(() -> assertThat(repo.findById(id)).isPresent());
```

Assert sai thì Awaitility đợi 100 ms rồi thử lại. Listener xong sau 300 ms thì test qua ngay sau đó; mốc 10 giây chỉ dùng tới khi có lỗi thật hoặc máy quá chậm.

## 2. Unit test chạy `@Async` và `CompletableFuture` đồng bộ

Service nên nhận `Executor` từ ngoài vào. Test truyền `Runnable::run` hoặc `SyncTaskExecutor` của Spring, việc chạy luôn trên thread của test và gọi xong là kiểm được. Gọi thẳng `new` một class có `@Async` cũng chạy đồng bộ, vì annotation này chỉ có tác dụng qua proxy của Spring.

Method trả `CompletableFuture` thì gọi `get(5, SECONDS)`. Đừng dùng `join()`, vì nó không có timeout và có thể treo cả bộ test. Code chờ tới giờ mới chạy thì tiêm `Clock`, xem [test code dùng now()](https://steelreed.com/interview/testing/inject-clock-time-dependent-tests/).

## Câu hỏi nối tiếp

- **Kiểm "không có gì xảy ra" thế nào?** `await().during(2, SECONDS).until(...)`: điều kiện phải đúng suốt 2 giây.
- **Các test async ảnh hưởng nhau thì sao?** Mỗi test dùng id, topic hay key riêng để không đọc nhầm dữ liệu.
- **Bẫy:** Tăng sleep từ 2 lên 10 giây thì lần nào cũng mất đủ 10 giây, mà CI tải cao vẫn có thể đỏ.
