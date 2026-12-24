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

Thread có **6 trạng thái**: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. **`start()` mới tạo thread mới**; gọi **`run()` trực tiếp** chỉ là gọi method bình thường.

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

## 1. Sáu trạng thái là gì?

Giống một nhân viên: mới tuyển (`NEW`), đang làm hoặc sẵn sàng làm (`RUNNABLE`), đứng chờ cửa phòng họp đang khoá (`BLOCKED`), chờ sếp gọi (`WAITING`), chờ có hẹn giờ (`TIMED_WAITING`), nghỉ việc (`TERMINATED`).

## 2. `start()` khác `run()` thế nào?

```java
Thread t = new Thread(() -> System.out.println(Thread.currentThread().getName()));
t.run();     // in "main": chạy trên thread hiện tại
t.start();   // in "Thread-0": thread mới
t.start();   // IllegalThreadStateException: không start hai lần
```

## 3. `sleep()` khác `wait()` ra sao?

| | `sleep` | `wait` |
|---|---|---|
| Giữ lock | có | nhả lock |
| Gọi ở đâu | bất kỳ đâu | trong `synchronized` |
| Thức dậy | hết giờ | `notify` hoặc hết giờ |

## Câu hỏi nối tiếp

- **Có mấy cách tạo thread?** `extends Thread`, `Runnable`, `Callable`; thực tế nên đưa `Runnable` cho executor.
- **Thread chờ I/O socket ở trạng thái nào?** `RUNNABLE`, vì JVM không phân biệt chờ I/O.
- **Bẫy:** "`run()` cũng chạy song song." Nó chỉ chạy trên thread đang gọi.
