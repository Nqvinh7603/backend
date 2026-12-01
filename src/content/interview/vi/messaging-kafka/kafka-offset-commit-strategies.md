---
title: "Commit offset trong Kafka thế nào cho đúng: auto-commit có an toàn không, auto.offset.reset dùng khi nào?"
level: mid
access: pro
order: 410
subtopic: consumer
tags: [kafka, consumer, offset-commit]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-consumer-group-rebalance-va-liveness]
related: [messaging-delivery-semantics, idempotent-kafka-consumer, kafka-consumer-liveness-max-poll]
quiz:
  question: "Consumer bật `enable.auto.commit=true`, `poll()` rồi đẩy record sang thread pool xử lý. Service crash ngay sau một lần auto-commit. Rủi ro là gì?"
  options:
    - "Record bị xử lý lặp, vì auto-commit chỉ chạy sau khi xử lý xong"
    - "Không rủi ro gì, auto-commit chờ thread pool xong mới commit"
    - "Consumer đọc lại từ đầu topic theo `auto.offset.reset`"
    - "Record đã được commit nhưng chưa xử lý xong sẽ bị mất"
  answer: 3
  why: "Auto-commit commit những gì `poll()` đã trả về, không biết xử lý xong chưa, nên record còn trong thread pool bị mất. `auto.offset.reset` chỉ dùng khi group chưa có offset."
---

## Trả lời ngắn

`enable.auto.commit=true` **commit định kỳ** (mặc định 5 giây) những gì `poll()` đã trả về, **không biết đã xử lý xong chưa**, nên có thể mất hoặc lặp. Dữ liệu quan trọng: **tắt auto-commit, commit thủ công sau khi xử lý xong**.

```mermaid
flowchart TD
  P["poll lấy batch"] --> X["Xử lý xong từng record"]
  X --> C["commitAsync trong vòng lặp"]
  C --> P
  X -->|"đóng hoặc bị thu hồi"| S["commitSync"]
  P -->|"group chưa có offset"| A["Dùng auto.offset.reset"]
```

**3 ý phải nói:**

1. Auto-commit **không biết bạn xử lý xong chưa**: xử lý ở thread khác có thể **mất**, crash trước lần commit thì **xử lý lại**.
2. Dữ liệu quan trọng: **`commitAsync` trong vòng lặp, `commitSync` khi đóng/rebalance**; không commit trong **`onPartitionsLost`**.
3. **`auto.offset.reset`** chỉ dùng khi group **chưa có offset** (hoặc offset đã hết retention).

## 1. Commit thủ công viết thế nào?

```java
props.put("enable.auto.commit", "false");
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    for (var r : records) handle(r);              // idempotent
    if (!records.isEmpty()) consumer.commitAsync();
}
// khi tắt: consumer.commitSync() trong finally
```

- **`commitAsync`** nhanh nhưng không retry (tránh offset cũ đè offset mới); **`commitSync`** lúc đóng hoặc khi rebalance.
- Offset commit là **"offset tiếp theo cần đọc"**, tức `lastProcessed + 1`. Spring Kafka lo việc này với `AckMode.BATCH` hoặc `MANUAL`.

## 2. Auto-commit có phải luôn nguy hiểm?

**Không hẳn.** Nếu **xử lý đồng bộ trong vòng poll**, auto-commit vẫn là at-least-once, vì commit xảy ra trong lần `poll()` kế tiếp. Rủi ro **mất dữ liệu** đến khi bạn **đẩy record sang thread pool rồi poll tiếp**.

## 3. Commit lúc rebalance thế nào?

| Callback | Tình huống | Làm gì |
|---|---|---|
| `onPartitionsRevoked` | Partition bị lấy lại có trật tự | Commit offset đã xử lý |
| `onPartitionsLost` | Consumer bị coi là chết, partition có thể đã sang người khác | **Không commit**, chỉ dọn tài nguyên |

## 4. `auto.offset.reset` chọn gì?

| Giá trị | Hợp với |
|---|---|
| `earliest` | Service mới cần xử lý lịch sử |
| `latest` | Chỉ quan tâm hiện tại (notification realtime); group mới bỏ qua mọi message trước khi join lần đầu |
| `none` | Ném lỗi, để con người quyết định |

## Câu hỏi nối tiếp

- **Exactly-once với DB?** Lưu offset trong cùng transaction DB với kết quả, và `seek()` tới đó khi khởi động.
- **Có nên commit từng record?** Tốn request; commit theo batch hoặc theo thời gian.
- **Bẫy:** "`earliest` làm consumer đọc lại từ đầu mỗi lần restart." Nó chỉ có tác dụng khi chưa có offset đã commit.
