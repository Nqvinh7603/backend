---
title: "Command pattern là gì? Trong Java backend bạn gặp nó ở đâu?"
level: mid
access: pro
order: 550
subtopic: behavioral-patterns
tier: extended
tags: [command, behavioral-pattern, executor, queue]
posts: []
related: [executorservice-thread-pool-basics, kafka-dual-write-outbox, strategy-pattern-spring]
quiz:
  question: "Hệ thống cần xếp hàng lệnh \"gửi email\" để worker chạy sau, sống sót qua restart. Cách nào đúng?"
  options:
    - "Giữ lambda `Runnable` trong một `BlockingQueue` của JVM"
    - "Submit lambda vào `ExecutorService` với pool đủ lớn"
    - "Lưu lệnh thành dữ liệu (loại + tham số) trong DB hoặc broker, worker đọc ra chạy"
    - "Gọi trực tiếp trong `@Async` vì Spring tự lưu lại lệnh"
  answer: 2
  why: "Command trong bộ nhớ (lambda, `Runnable`) mất khi JVM chết. Muốn queue bền, log hay retry thì lệnh phải được lưu thành dữ liệu serialize được, như bảng job hay command message."
  wrong:
    - "`BlockingQueue` nằm trong bộ nhớ JVM, restart là mất hết lệnh đang chờ."
    - "Hàng đợi của `ExecutorService` cũng nằm trong bộ nhớ; pool lớn không giúp lệnh sống qua restart."
    - "`@Async` chỉ chạy method trên thread khác, không lưu gì cả; JVM chết là lệnh mất."
---

## Trả lời ngắn

Command gói một yêu cầu thành object có method `execute()`. Nhờ vậy lệnh có thể xếp hàng, chạy sau, chạy lại hoặc hoàn tác.

```mermaid
flowchart TD
  C["Client tạo lệnh"] --> Q["Hàng đợi / log lệnh"]
  Q --> W["Invoker: executor, worker"]
  W -->|"execute()"| R["Receiver làm việc thật"]
  W -->|"lỗi"| T["Retry hoặc undo"]
```

**3 ý phải nói:**

1. Tách nơi tạo lệnh khỏi nơi chạy lệnh.
2. Gặp ở executor, job queue, command message.
3. Queue bền thì phải lưu lệnh thành dữ liệu.

## 1. `Callable` gửi vào `ExecutorService` là một command

Dòng đầu tiên dưới đây chưa tạo báo cáo nào. Nó chỉ gói lời gọi `build(month)` vào object `job`. Báo cáo được tạo khi một thread trong pool lấy `job` ra chạy, và code gọi nhận kết quả qua `Future`.

```java
Callable<Report> job = () -> reportService.build(month);   // lệnh = object
Future<Report> f = executor.submit(job);                   // executor là người chạy
```

## 2. Lệnh gửi email phải còn sau khi restart

Lambda trên nằm trong bộ nhớ, JVM tắt là mất. Với việc không được phép mất, hãy lưu lệnh thành dữ liệu như `{type: "SEND_EMAIL", orderId: 42}` trong bảng job hoặc topic Kafka, rồi để worker đọc ra và chạy.

Lưu đơn hàng và lưu lệnh cần chung một transaction, thường làm bằng [outbox](https://steelreed.com/interview/messaging-kafka/kafka-dual-write-outbox/). Worker có thể chạy lại một lệnh sau khi lỗi, nên handler phải idempotent: chạy hai lần cho kết quả như một lần.

## 3. Undo bằng stack và lệnh bù

```java
interface Command { void execute(); void undo(); }
Deque<Command> history = new ArrayDeque<>();
void run(Command c) { c.execute(); history.push(c); }
void undoLast()    { history.pop().undo(); }
```

Cách này hợp với trình soạn thảo, nơi mọi thay đổi nằm trong bộ nhớ. Backend thì không rút lại được khoản tiền đã trừ, nên phải chạy thêm một lệnh bù là hoàn tiền.

## Câu hỏi nối tiếp

- **Command khác Strategy thế nào?** Command mô tả việc cần làm và mang sẵn dữ liệu. Strategy là một cách làm, thay được bằng cách khác.
- **Command message khác event?** Command gửi tới một nơi xử lý. Event báo việc đã xảy ra, nhiều bên cùng nghe được.
- **Bẫy:** Dùng `@Async` để gửi email quan trọng thì mỗi lần restart có thể mất các lệnh đang chờ, vì hàng đợi của nó nằm trong bộ nhớ.
