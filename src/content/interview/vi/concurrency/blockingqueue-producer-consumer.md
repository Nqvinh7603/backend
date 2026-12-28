---
title: "Viết producer-consumer trong Java thế nào? Vì sao nên dùng `BlockingQueue` có giới hạn thay vì tự viết `wait`/`notify`?"
level: mid
access: pro
order: 320
subtopic: thread-pools
tier: extended
tags: [blockingqueue, producer-consumer, backpressure]
posts: [executorservice-va-virtual-thread]
related: [executorservice-thread-pool-basics, synchronized-how-it-works, thread-safe-collections-java, interruptedexception-handling]
quiz:
  question: "Producer đọc file nhanh gấp 10 lần consumer ghi DB, hàng đợi là `new LinkedBlockingQueue<>()`. Chạy vài giờ thì chuyện gì xảy ra?"
  options:
    - "Producer tự chậm lại khi hàng đợi có sẵn 1000 phần tử"
    - "Hàng đợi ném exception ngay khi consumer không theo kịp"
    - "Consumer tự tạo thêm thread để đuổi kịp tốc độ của producer"
    - "Hàng đợi dài thêm mãi tới khi hết heap: OutOfMemoryError"
  answer: 3
  why: "Không truyền capacity thì `LinkedBlockingQueue` giới hạn ở `Integer.MAX_VALUE`, nên `put` gần như không bao giờ phải chờ. Truyền capacity để `put` chặn producer lại (backpressure)."
  wrong:
    - "Không có ngưỡng 1000 nào. Không truyền capacity thì `put` gần như không bao giờ chặn producer."
    - "Hàng đợi không biết consumer nhanh hay chậm, `put` cứ thế thêm vào. Kể cả queue có giới hạn bị đầy thì `put` cũng chờ chứ không ném."
    - "Hàng đợi không tạo thread. Số consumer là do bạn khởi động bao nhiêu thì có bấy nhiêu."
---

## Trả lời ngắn

`BlockingQueue` lo sẵn phần khoá và chờ: `put` chờ khi hàng đợi đầy, `take` chờ khi rỗng. Có giới hạn thì producer quá nhanh sẽ bị chặn lại (backpressure), heap không đầy.

```mermaid
flowchart TD
  P["Producer: put()"] --> Q["ArrayBlockingQueue(1000)"]
  Q --> C1["Consumer 1: take()"]
  Q --> C2["Consumer 2: take()"]
  Q -.->|"đầy: put() chờ"| P
```

**3 ý phải nói:**

1. Không cần tự viết `wait`/`notify`.
2. Luôn đặt capacity, không thì dễ OOM.
3. Dừng bằng poison pill hoặc `interrupt`.

## 1. `put` chặn producer khi hàng đợi đủ 1.000 đơn

Producer đọc đơn từ file rồi `put` vào hàng đợi, consumer `take` ra để ghi DB. Consumer ghi chậm hơn thì hàng đợi dần đủ 1.000 đơn, và lần `put` kế tiếp đứng chờ tới khi có chỗ trống.

```java
BlockingQueue<Order> queue = new ArrayBlockingQueue<>(1000);
queue.put(order);                       // producer: đầy thì chờ
while (true) {                          // consumer
    Order o = queue.take();             // rỗng thì chờ
    if (o == POISON) break;             // tín hiệu dừng
    process(o);
}
```

Tự viết bằng `wait`/`notify` thì phải giữ đúng khoá, kiểm tra lại điều kiện trong vòng `while` và đánh thức đúng thread. Sai một bước là có thread chờ mãi, rất khó tái hiện.

## 2. Hàng đợi đầy: `put`, `offer` và `add` phản ứng khác nhau

| Hàm | Khi đầy |
|---|---|
| `put` | chờ tới khi có chỗ |
| `offer(x, 100, MILLISECONDS)` | chờ có hạn, rồi trả `false` |
| `offer(x)` | trả `false` ngay |
| `add` | ném `IllegalStateException` |

Job chạy nền dùng `put` là hợp. Trong một HTTP request thì nên dùng `offer` có hạn, để người dùng nhận lỗi sớm thay vì chờ mãi.

## 3. Chọn `ArrayBlockingQueue` trước

Constructor của nó bắt truyền capacity nên bạn không thể quên. Khi nhiều thread tranh nhau khoá duy nhất của nó, hãy thử `LinkedBlockingQueue`: `put` và `take` dùng hai khoá riêng nên chạy song song được, nhưng phải nhớ truyền capacity. `SynchronousQueue` không chứa phần tử nào, `put` chờ tới khi có consumer nhận trực tiếp.

## Câu hỏi nối tiếp

- **Nhiều consumer thì gửi mấy poison pill?** Mỗi consumer một viên. Hoặc dùng [ExecutorService](https://steelreed.com/interview/concurrency/executorservice-thread-pool-basics/), bên trong cũng là producer-consumer.
- **Khi nào dùng Kafka thay vì `BlockingQueue`?** Khi việc phải qua nhiều process hoặc còn nguyên sau restart; `BlockingQueue` mất hết khi JVM tắt.
- **Bẫy:** Viết `new LinkedBlockingQueue<>()` không kèm capacity thì giới hạn là `Integer.MAX_VALUE`. `put` gần như không bao giờ chờ, producer nhanh sẽ làm đầy heap.
