---
title: "Command pattern là gì? Trong Java backend bạn gặp nó ở đâu?"
level: mid
access: free
order: 550
subtopic: behavioral-patterns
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
  why: "Command trong bộ nhớ (lambda, `Runnable`) mất khi JVM chết. Muốn queue bền, log hay retry thì lệnh phải được lưu thành dữ liệu tuần tự hoá được, như bảng job hay command message."
---

## Trả lời ngắn

**Command** biến **một yêu cầu thành object** (`execute()`, đôi khi `undo()`), tách **người tạo lệnh** khỏi **người chạy lệnh**. Khi lệnh đã là object thì **xếp hàng, ghi log, retry, chạy sau, undo** được.

```mermaid
flowchart TD
  C["Client tạo lệnh"] --> Q["Hàng đợi / log lệnh"]
  Q --> W["Invoker: executor, worker"]
  W -->|"execute()"| R["Receiver làm việc thật"]
  W -->|"lỗi"| T["Retry hoặc undo"]
```

**3 ý phải nói:**

1. Command = **yêu cầu đóng gói thành object**: ai tạo, ai chạy, chạy khi nào **tách nhau**.
2. Trong Java: **`Runnable`/`Callable` gửi vào executor**, job queue, undo stack, **command message** qua broker/outbox.
3. Khác Strategy: Command là **"làm việc gì"** (một hành động có dữ liệu), Strategy là **"làm theo cách nào"**.

## 1. Command trong Java trông thế nào?

```java
Callable<Report> job = () -> reportService.build(month);   // lệnh = object
Future<Report> f = executor.submit(job);                   // người chạy là executor
```

`ExecutorService` là invoker: nó không biết lệnh làm gì, chỉ biết gọi `call()`. Thread pool chi tiết ở [ExecutorService và thread pool](/interview/concurrency/executorservice-thread-pool-basics/).

## 2. Undo stack trông thế nào?

```java
interface Command { void execute(); void undo(); }
Deque<Command> history = new ArrayDeque<>();
void run(Command c) { c.execute(); history.push(c); }
void undoLast()    { history.pop().undo(); }
```

Ở backend hiếm có undo thật; thường là **lệnh bù** (refund cho charge), như các bước compensate của saga.

## 3. Muốn queue bền, retry thì cần gì?

- **Lệnh là dữ liệu**, không phải lambda: `{type: "SEND_EMAIL", orderId: 42}` lưu trong bảng job hoặc topic.
- **Command message** (`ChargePayment`) gửi tới **một** người xử lý; khác event (`PaymentCharged`) báo cho nhiều bên.
- Ghi lệnh cùng transaction nghiệp vụ bằng **outbox**: [Dual write và outbox](/interview/messaging-kafka/kafka-dual-write-outbox/).
- Retry thì handler phải **idempotent**: chạy lại lệnh cũ không gây trừ tiền hai lần.

## Câu hỏi nối tiếp

- **Command khác Strategy?** Cùng là "object chứa hành vi"; Strategy được gọi nhiều lần với dữ liệu khác nhau, Command mang sẵn dữ liệu, thường chạy một lần.
- **Command trong CQRS?** Cùng tên, cùng tinh thần: một yêu cầu ghi có tên, đi qua một handler.
- **Macro command?** Một command chứa danh sách command, chạy lần lượt; undo theo thứ tự ngược.
- **Bẫy:** "`@Async` là queue bền." Nó chỉ là executor trong bộ nhớ: restart là mất lệnh đang chờ.
