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
    - "Hàng đợi cứ phình ra tới khi hết heap: OutOfMemoryError"
  answer: 3
  why: "Không truyền capacity thì `LinkedBlockingQueue` giới hạn ở `Integer.MAX_VALUE`, nên `put` gần như không bao giờ phải chờ. Truyền capacity để `put` chặn producer lại (backpressure)."
  wrong:
    - "Không có ngưỡng 1000 nào. Không truyền capacity thì `put` gần như không bao giờ chặn producer."
    - "Hàng đợi không biết consumer nhanh hay chậm, `put` cứ thế thêm vào. Kể cả queue có giới hạn bị đầy thì `put` cũng chờ chứ không ném."
    - "Hàng đợi không tạo thread. Số consumer là do bạn khởi động bao nhiêu thì có bấy nhiêu."
---

## Trả lời ngắn

`BlockingQueue` gói sẵn khoá và chờ: **`put` chờ khi đầy**, **`take` chờ khi rỗng**. Hàng đợi **có giới hạn** tạo **backpressure** thay vì làm đầy heap.

```mermaid
flowchart TD
  P["Producer: put()"] --> Q["ArrayBlockingQueue(1000)"]
  Q --> C1["Consumer 1: take()"]
  Q --> C2["Consumer 2: take()"]
  Q -.->|"đầy: put() chờ"| P
```

**3 ý phải nói:**

1. Không cần tự viết `wait`/`notify`.
2. Luôn đặt giới hạn: vô hạn là OOM chậm.
3. Dừng bằng poison pill hoặc `interrupt`.

## 1. Code tối thiểu?

Giống băng chuyền sushi có số đĩa cố định: đầy chỗ thì đầu bếp chờ, hết đĩa thì khách chờ.

```java
BlockingQueue<Order> queue = new ArrayBlockingQueue<>(1000);
queue.put(order);                       // producer: đầy thì chờ
while (true) {                          // consumer
    Order o = queue.take();             // rỗng thì chờ
    if (o == POISON) break;             // tín hiệu dừng
    process(o);
}
```

## 2. Đầy thì mỗi hàm làm gì?

| Hàm | Khi đầy |
|---|---|
| `put` | chờ tới khi có chỗ |
| `offer(x, 100, MILLISECONDS)` | chờ có hạn, rồi trả `false` |
| `offer(x)` | trả `false` ngay |
| `add` | ném `IllegalStateException` |

## 3. Chọn loại hàng đợi nào?

- **`ArrayBlockingQueue`**: mảng cố định, một khoá; luôn có giới hạn.
- **`LinkedBlockingQueue`**: hai khoá, put và take chạy song song; nhớ truyền capacity.
- **`SynchronousQueue`**: không chứa gì, trao tay thẳng từ producer sang consumer.

## Câu hỏi nối tiếp

- **Nhiều consumer thì gửi mấy poison pill?** Mỗi consumer một viên; hoặc dùng [ExecutorService](https://steelreed.com/interview/concurrency/executorservice-thread-pool-basics/), vốn cũng là producer-consumer.
- **Khi nào dùng Kafka thay vì `BlockingQueue`?** Khi cần qua nhiều process hoặc sống sót khi restart; `BlockingQueue` mất hết khi JVM tắt.
- **Bẫy:** "`new LinkedBlockingQueue<>()` là đủ." Không truyền capacity thì giới hạn là `Integer.MAX_VALUE`: producer nhanh làm đầy heap.
