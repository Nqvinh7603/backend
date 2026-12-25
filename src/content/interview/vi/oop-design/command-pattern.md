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

**Command** biến **một yêu cầu thành object** (`execute()`), tách **người tạo lệnh** khỏi **người chạy lệnh**. Lệnh là object thì **xếp hàng, retry, chạy sau, undo** được.

```mermaid
flowchart TD
  C["Client tạo lệnh"] --> Q["Hàng đợi / log lệnh"]
  Q --> W["Invoker: executor, worker"]
  W -->|"execute()"| R["Receiver làm việc thật"]
  W -->|"lỗi"| T["Retry hoặc undo"]
```

**3 ý phải nói:**

1. Ai tạo, ai chạy, chạy khi nào tách nhau.
2. Gặp ở executor, job queue, command message.
3. Queue bền thì lệnh phải là dữ liệu.

## 1. Command trong Java trông thế nào?

Giống phiếu gọi món ở quán: khách ghi phiếu, phiếu xếp hàng, bếp nấu theo phiếu; khách không cần biết ai nấu.

```java
Callable<Report> job = () -> reportService.build(month);   // lệnh = object
Future<Report> f = executor.submit(job);                   // executor là người chạy
```

## 2. Muốn queue bền, retry thì cần gì?

- **Lệnh là dữ liệu**, không phải lambda: `{type: "SEND_EMAIL", orderId: 42}` lưu trong bảng job hoặc topic. Lambda trong bộ nhớ mất khi JVM chết.
- Ghi lệnh cùng transaction nghiệp vụ bằng **outbox**: [Dual write và outbox](https://steelreed.com/interview/messaging-kafka/kafka-dual-write-outbox/).
- Retry thì handler phải **idempotent** (chạy lại không gây hậu quả gấp đôi).

## 3. Undo ở backend làm sao?

```java
interface Command { void execute(); void undo(); }
Deque<Command> history = new ArrayDeque<>();
void run(Command c) { c.execute(); history.push(c); }
void undoLast()    { history.pop().undo(); }
```

Backend hiếm có undo thật; thường là **lệnh bù** (refund cho lần trừ tiền).

## Câu hỏi nối tiếp

- **Command khác Strategy?** Command là "làm việc gì", mang sẵn dữ liệu; Strategy là "làm theo cách nào".
- **Command message khác event?** Command gửi tới một người xử lý; event báo cho nhiều bên.
- **Bẫy:** "`@Async` là queue bền." Nó chỉ là executor trong bộ nhớ: restart là mất lệnh đang chờ.
