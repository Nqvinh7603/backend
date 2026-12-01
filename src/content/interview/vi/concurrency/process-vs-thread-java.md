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
---

## Trả lời ngắn

**Process** là chương trình đang chạy với **bộ nhớ riêng** do OS cô lập; **thread** là luồng thực thi **bên trong process**, **chung heap** nhưng **riêng stack**. **Concurrency** là nhiều việc cùng tiến triển, **parallelism** là nhiều việc chạy **thật sự cùng lúc** trên nhiều core.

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

1. **Process**: bộ nhớ riêng, cô lập, giao tiếp qua IPC; **thread**: **chung heap, riêng stack**, giao tiếp rẻ nhưng phải đồng bộ.
2. **Platform thread** ánh xạ **1:1** với OS thread (~1 MB stack); context switch giữa thread rẻ hơn giữa process nhưng **không miễn phí**.
3. **Concurrency** là cấu trúc (xen kẽ được trên một core); **parallelism** là thực thi cùng lúc, cần nhiều core.

## 1. Process và thread khác nhau ở đâu?

| Tiêu chí | Process | Thread |
|---|---|---|
| Bộ nhớ | riêng (virtual address space) | chung heap, riêng stack |
| Tạo/huỷ | đắt (fork, page table) | rẻ hơn, nhưng vẫn là OS thread |
| Lỗi | crash không ảnh hưởng process khác | một thread làm hỏng heap là hỏng cả JVM |
| Giao tiếp | IPC, socket, pipe | biến dùng chung |

## 2. Thread Java nằm ở đâu trong bức tranh này?

- **Một JVM là một process**.
- **Mỗi platform thread** (`java.lang.Thread`) ánh xạ **1:1** với một OS thread, stack mặc định ~1 MB (`-Xss`).
- **Virtual thread** ánh xạ **M:N**, chạy trên vài carrier thread.
- Đọc file, mở socket, `Thread.sleep` cuối cùng đều đi qua **system call** vào kernel.

## 3. Context switch tốn gì?

Kernel đổi thread đang chạy thì **lưu/khôi phục thanh ghi** và **làm nguội cache CPU**.
- Giữa hai thread **cùng process** rẻ hơn giữa hai process: không đổi page table, không flush TLB.
- Hàng nghìn thread cùng chạy thì chi phí switch (vài micro giây mỗi lần) và cache miss bắt đầu đáng kể.

## 4. Concurrency khác parallelism thế nào?

| Tiêu chí | Concurrency | Parallelism |
|---|---|---|
| Ý nghĩa | nhiều việc cùng tiến triển | nhiều việc chạy cùng lúc |
| Cần nhiều core | Không | Có |
| Ví dụ | một core chạy xen kẽ hai request | `parallelStream` trên 8 core |

## Câu hỏi nối tiếp

- **`OutOfMemoryError: unable to create native thread` khi heap còn trống?** Stack thread nằm ngoài heap, bị giới hạn bởi bộ nhớ native, `ulimit -u` hoặc giới hạn pid của container.
- **Chi phí này dẫn tới gì?** Thread pool, rồi virtual thread.
- **Bẫy:** "Thêm thread là nhanh hơn." Với việc nặng CPU, số thread vượt số core chỉ thêm context switch.
