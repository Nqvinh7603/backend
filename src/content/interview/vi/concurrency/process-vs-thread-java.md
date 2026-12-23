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

**Process** là chương trình đang chạy với **bộ nhớ riêng**; **thread** là luồng chạy **bên trong process**, **chung heap** nhưng **riêng stack**.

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

## 1. Process và thread khác nhau ở đâu?

Giống công ty và nhân viên: mỗi công ty (process) có văn phòng riêng; nhân viên (thread) cùng công ty dùng chung kho tài liệu (heap) nhưng mỗi người có bàn riêng (stack).

| | Process | Thread |
|---|---|---|
| Bộ nhớ | riêng, OS cô lập | chung heap, riêng stack |
| Giao tiếp | IPC, socket | đọc ghi biến chung |
| Chi phí tạo | cao | thấp hơn |

## 2. Thread Java nằm ở đâu?

Một JVM là một process. Mỗi platform thread ứng với một OS thread (~1 MB stack); virtual thread thì do JVM quản lý, chạy trên vài thread thật.

## 3. Concurrency khác parallelism thế nào?

- **Concurrency**: nhiều việc cùng tiến triển, có thể xen kẽ trên một core (một người nấu nhiều món, đảo qua lại).
- **Parallelism**: nhiều việc chạy thật sự cùng lúc trên nhiều core (nhiều đầu bếp).

## Câu hỏi nối tiếp

- **Context switch tốn gì?** Lưu và nạp lại thanh ghi, cache bị nguội; giữa thread rẻ hơn giữa process nhưng không miễn phí.
- **Một thread crash có làm chết JVM không?** Exception chỉ kết thúc thread đó; lỗi native thì có thể làm chết cả process.
- **Bẫy:** "Hai thread có vùng nhớ riêng nên không cần đồng bộ." Chúng chung heap, nên dữ liệu chung phải đồng bộ.
