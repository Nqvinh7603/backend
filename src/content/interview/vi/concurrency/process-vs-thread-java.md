---
title: "Process và thread khác nhau thế nào? Concurrency khác parallelism ra sao?"
level: junior
access: free
order: 110
subtopic: thread-basics
tags: [thread, process, os]
posts: [he-dieu-hanh-kernel-process-thread, thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, java-virtual-threads, thread-pool-sizing]
quiz:
  question: "Hai thread trong cùng một JVM chia sẻ gì với nhau?"
  options:
    - "Không gì cả: mỗi thread có vùng nhớ riêng do OS cô lập"
    - "Chung stack để gọi method nhanh, còn heap mỗi thread riêng"
    - "Chung heap, còn mỗi thread có stack riêng"
    - "Chung cả heap lẫn stack, nên biến cục bộ cũng phải đồng bộ"
  answer: 2
  why: "Thread nằm trong process nên dùng chung heap, còn stack (biến cục bộ, frame) là riêng. Vùng nhớ riêng do OS cô lập là đặc điểm của process, không phải thread."
  wrong:
    - "Đó là process. Các thread trong một process thấy cùng một vùng nhớ."
    - "Ngược lại: heap là vùng dùng chung, còn stack là của riêng từng thread."
    - "Biến cục bộ nằm trên stack riêng, thread khác không đụng tới. Object dùng chung trên heap mới cần đồng bộ."
---

## Trả lời ngắn

Process là chương trình đang chạy, có bộ nhớ riêng. Thread là luồng chạy bên trong process: các thread chung heap, mỗi thread một stack riêng.

```mermaid
flowchart TD
  P["Process JVM<br/>bộ nhớ riêng"] --> H["Heap dùng chung"]
  P --> T1["Thread 1<br/>stack riêng"]
  P --> T2["Thread 2<br/>stack riêng"]
  T1 -->|"đọc, ghi"| H
  T2 -->|"đọc, ghi"| H
  H --> S["Phải đồng bộ"]
```

**3 ý phải nói:**

1. Process cô lập, giao tiếp qua IPC.
2. Thread rẻ hơn nhưng phải đồng bộ.
3. Concurrency khác parallelism.

## 1. Process có bộ nhớ riêng, thread dùng chung heap

Chạy `java -jar app.jar` hai lần là có hai process, mỗi cái một JVM. Biến `static` bên này đổi thì bên kia không hay biết, muốn nói chuyện phải qua socket hay một kiểu IPC khác.

Bên trong mỗi JVM có nhiều thread. Hai thread cùng sửa một `List` trên heap thì phải đồng bộ. Biến cục bộ nằm trên stack riêng, thread khác không đụng tới được.

Trong cùng một app thì dùng thread cho rẻ; tách process khi cần bên này sập mà bên kia vẫn sống.

## 2. Platform thread, virtual thread và OS thread

Mỗi platform thread ứng với một OS thread, stack mặc định khoảng 1 MB trên Linux 64-bit. Virtual thread thì do JVM quản lý, rất nhiều cái chạy trên vài OS thread.

## 3. Concurrency và parallelism khác nhau thế nào

Trên máy một core, hai thread thay nhau chạy từng quãng ngắn nên việc nào cũng tiến lên. Đó là concurrency. Thêm core thứ hai để hai thread chạy đúng cùng một thời điểm thì mới là parallelism. Web server chờ DB nhiều hưởng lợi từ concurrency ngay cả khi ít core; nén video thì cần thêm core thật.

## Câu hỏi nối tiếp

- **Context switch tốn gì?** Lưu và nạp lại thanh ghi, cache bị nguội. Giữa hai thread cùng process thì rẻ hơn giữa hai process.
- **Một thread crash có làm chết JVM không?** Exception chỉ kết thúc thread đó; lỗi trong code native có thể kéo cả process chết theo.
- **Bẫy:** Thấy mỗi thread có stack riêng rồi kết luận khỏi cần đồng bộ. Object vẫn nằm trên heap chung, hai thread cùng sửa là sai dữ liệu.
