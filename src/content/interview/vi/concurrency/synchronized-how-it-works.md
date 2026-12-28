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

Mỗi object Java có một monitor, tức một cái khoá. `synchronized` lấy khoá khi vào, nhả khi ra, kể cả khi có exception. Thread vào sau thấy hết thay đổi của thread trước.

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

## 1. `synchronized` khoá vào object nào

Khoá gắn với object, nên muốn biết hai thread có chặn nhau không thì nhìn xem chúng khoá vào object nào:

| Cách viết | Khoá vào |
|---|---|
| `synchronized void a()` | `this` |
| `static synchronized void b()` | object `Class` |
| `synchronized (lock) { }` | `lock` |

`a()` khoá instance, `b()` khoá object `Class`, hai khoá khác nhau nên chạy cùng lúc được. Nếu cả hai cùng sửa một field `static` thì field đó coi như chưa được bảo vệ. Hai instance khác nhau cùng gọi `a()` cũng không chặn nhau.

## 2. Vì sao nên khoá vào `private final Object`

Khoá vào `this` thì bất kỳ ai có object đó đều viết được `synchronized (service) { ... }`. Họ giữ khoá bao lâu, các method của bạn đứng chờ bấy lâu. Khai `private final Object lock = new Object()` rồi khoá vào đó thì chỉ code trong class chạm tới được.

## 3. Gọi `wait()` trong vòng lặp `while`

Thread lấy việc giữ khoá, thấy hàng đợi rỗng. Nó phải nhả khoá ra thì thread khác mới bỏ việc vào được, và `wait()` làm đúng việc đó.

```java
synchronized (lock) {
    while (queue.isEmpty()) lock.wait();   // nhả khoá khi chờ, kiểm lại khi thức
    return queue.poll();
}
```

Dùng `while` vì lúc thức dậy, việc có thể đã bị thread khác lấy mất. Viết `if` thì `poll()` trả `null`.

## Câu hỏi nối tiếp

- **`synchronized` có chậm không?** Không ai tranh thì rất nhẹ. Nhiều thread cùng chờ một khoá mới đáng lo.
- **Một thread vào lại khoá đang giữ được không?** Được, `synchronized` là reentrant.
- **Bẫy:** Thêm `synchronized` vào mỗi method ghi rồi để method đọc trống. Thread đọc không lấy khoá nên có thể thấy giá trị cũ.
