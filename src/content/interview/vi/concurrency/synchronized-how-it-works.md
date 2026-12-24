---
title: "synchronized hoạt động thế nào và khoá vào đối tượng nào?"
level: junior
access: pro
order: 220
subtopic: shared-state
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
quiz:
  question: "Class có `synchronized void a()` và `static synchronized void b()`. Thread 1 đang ở trong `a()`, thread 2 gọi `b()`. Thread 2 có bị chặn không?"
  options:
    - "Không: `a()` khoá `this`, `b()` khoá object `Class`, hai lock khác nhau"
    - "Có: mọi method `synchronized` của một class dùng chung một lock"
    - "Có: method static luôn chờ mọi method instance chạy xong"
    - "Có, nhưng chỉ khi hai thread chạy trên cùng một core"
  answer: 0
  why: "Method instance khoá `this`, method static khoá object `Class`; hai monitor khác nhau nên không chặn nhau. Đây cũng là bẫy khi cả hai cùng sửa một field static."
  wrong:
    - "Lock gắn với object chứ không gắn với class: hai instance khác nhau còn không chặn nhau ở `a()`."
    - "Giữa method static và method instance không có thứ tự chờ nào. Chặn hay không chỉ tuỳ có chung monitor không."
    - "Lock là chuyện thread nào đang giữ monitor, không liên quan thread chạy trên core nào."
---

## Trả lời ngắn

Mỗi object Java có một **monitor** (khoá). `synchronized` **lấy khoá** khi vào và **nhả khi ra**, kể cả khi có exception. Nó cho **một thread một lúc** và **thấy được thay đổi**.

```mermaid
flowchart TD
  T["Thread vào synchronized"] --> M{"Monitor rảnh?"}
  M -->|"không"| B["BLOCKED, chờ"]
  B --> M
  M -->|"có"| R["Lấy monitor, chạy code"]
  R -->|"ra hoặc exception"| U["Nhả monitor<br/>thread sau thấy thay đổi"]
```

**3 ý phải nói:**

1. Method thường khoá `this`, static khoá `Class`.
2. Nên khoá vào `private final Object`.
3. `wait` luôn trong vòng `while`.

## 1. Mỗi kiểu khoá vào đâu?

Giống phòng thay đồ: ai cầm chìa khoá phòng nào thì chỉ người đó vào phòng đó, phòng khác vẫn có người dùng.

| Cách viết | Khoá vào |
|---|---|
| `synchronized void a()` | `this` |
| `static synchronized void b()` | object `Class` |
| `synchronized (lock) { }` | `lock` |

Vì vậy `a()` và `b()` không chặn nhau: hai khoá khác nhau.

## 2. Nên khoá vào object nào?

Một field `private final Object lock = new Object()`. Khoá vào `this` thì code bên ngoài cũng khoá được object đó và gây kẹt ngoài ý muốn.

## 3. `wait`/`notify` dùng thế nào?

```java
synchronized (lock) {
    while (queue.isEmpty()) lock.wait();   // nhả khoá khi chờ, kiểm lại khi thức
    return queue.poll();
}
```

## Câu hỏi nối tiếp

- **`synchronized` có chậm không?** Không có contention thì rất nhẹ; contention cao mới đáng lo.
- **Một thread vào lại khoá đang giữ được không?** Được, `synchronized` là reentrant.
- **Bẫy:** "Method static và method thường cùng `synchronized` nên chặn nhau." Chúng khoá hai object khác nhau.
