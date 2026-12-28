---
title: "Thread trong Java có những trạng thái nào? start() khác run() thế nào?"
level: junior
access: free
order: 120
subtopic: thread-basics
tags: [thread, lifecycle]
posts: [thread-va-concurrency-co-ban]
related: [process-vs-thread-java, synchronized-how-it-works, interruptedexception-handling]
quiz:
  question: "Gọi `t.run()` thay vì `t.start()` trên một `Thread` vừa tạo. Chuyện gì xảy ra?"
  options:
    - "Code chạy đồng bộ trên thread hiện tại, không có thread mới"
    - "Giống hệt `start()`, chỉ là cách gọi cũ hơn"
    - "Ném `IllegalThreadStateException` vì thread chưa start"
    - "Tạo OS thread mới nhưng bỏ qua trạng thái `NEW`"
  answer: 0
  why: "Chỉ `start()` mới tạo OS thread rồi gọi `run()` trên đó; gọi `run()` trực tiếp chỉ là gọi method bình thường. `IllegalThreadStateException` là khi gọi `start()` hai lần."
  wrong:
    - "`run()` không phải API cũ: nó là phần việc mà `start()` sẽ gọi trên thread mới. Gọi thẳng thì không thread nào được tạo."
    - "`run()` là method thường, gọi lúc nào cũng được. Exception này chỉ ném khi gọi `start()` lần thứ hai."
    - "`run()` không tạo OS thread nào. Object `Thread` vẫn ở trạng thái `NEW` vì chưa hề được start."
---

## Trả lời ngắn

Thread có sáu trạng thái, từ `NEW` tới `TERMINATED`. Chỉ `start()` mới tạo thread mới. Gọi thẳng `run()` thì code chạy ngay trên thread đang gọi.

```mermaid
flowchart TD
  N["NEW"] -->|"start"| R["RUNNABLE"]
  R -->|"chờ monitor synchronized"| B["BLOCKED"]
  B -->|"lấy được monitor"| R
  R -->|"wait, join, park"| W["WAITING"]
  R -->|"sleep, wait có hạn"| TW["TIMED_WAITING"]
  R -->|"run kết thúc"| T["TERMINATED"]
```

**3 ý phải nói:**

1. Không có trạng thái "RUNNING" riêng.
2. `sleep` giữ lock, `wait` nhả lock.
3. Nên giao việc cho executor.

## 1. Đọc trạng thái thread trong thread dump

App đứng, bạn chạy `jstack <pid>` và thấy mỗi thread kèm một dòng `java.lang.Thread.State`. Tra ở đây:

| Trạng thái | Thread đang làm gì |
|---|---|
| `NEW` | tạo rồi, chưa `start()` |
| `RUNNABLE` | đang chạy hoặc chờ tới lượt CPU |
| `BLOCKED` | chờ vào khối `synchronized` |
| `WAITING` | chờ không hạn: `wait()`, `join()` |
| `TIMED_WAITING` | chờ có hạn: `sleep(1000)` |
| `TERMINATED` | `run()` đã xong |

Nhiều thread cùng `BLOCKED` ở một lock thì đi tìm thread đang giữ lock đó.

## 2. `start()` tạo thread mới, `run()` thì không

```java
Thread t = new Thread(() -> System.out.println(Thread.currentThread().getName()));
t.run();     // in "main": chạy trên thread hiện tại
t.start();   // in "Thread-0": thread mới
t.start();   // IllegalThreadStateException: không start hai lần
```

Dòng `t.run()` là lời gọi method bình thường, chạy xong thì `t` vẫn ở `NEW`. Vì thế `start()` ngay sau đó vẫn hợp lệ.

## 3. `sleep()` giữ lock, `wait()` nhả lock

Gọi `Thread.sleep(1000)` trong khối `synchronized` thì cả giây đó không ai vào được, vì `sleep` không nhả lock. `lock.wait()` thì nhả lock rồi mới chờ, tới khi có `notify` hoặc hết giờ. Đổi lại, `wait` chỉ gọi được khi đang giữ lock của chính object đó. Chờ một điều kiện do thread khác tạo ra thì dùng `wait`.

## Câu hỏi nối tiếp

- **Có mấy cách tạo thread?** Kế thừa `Thread`, hoặc đưa `Runnable` cho `Thread`. Đi làm thường đưa `Runnable`, `Callable` cho executor.
- **Thread chờ I/O socket ở trạng thái nào?** Platform thread hiện `RUNNABLE`, vì JVM không biết nó đang chờ trong lời gọi của OS.
- **Bẫy:** Gõ nhầm `run()` thì code vẫn chạy và ra kết quả đúng, chỉ là tuần tự. Không có lỗi nào báo cho bạn biết.
