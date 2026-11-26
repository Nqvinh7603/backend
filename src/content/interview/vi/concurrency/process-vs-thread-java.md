---
title: "Process và thread khác nhau thế nào? Concurrency khác parallelism ra sao?"
level: junior
access: free
order: 10
tags: [thread, process, os]
posts: [he-dieu-hanh-kernel-process-thread, thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, java-virtual-threads, thread-pool-sizing]
---

## Trả lời ngắn

Process là một chương trình đang chạy với không gian bộ nhớ riêng do OS cô lập; thread là luồng thực thi bên trong process, các thread chia sẻ heap nhưng mỗi thread có stack và thanh ghi riêng. Vì chia sẻ bộ nhớ nên thread giao tiếp rẻ nhưng phải đồng bộ. Concurrency là nhiều việc cùng tiến triển (có thể xen kẽ trên một core), parallelism là nhiều việc chạy thật sự cùng lúc trên nhiều core.

## Giải thích sâu

| | Process | Thread |
|---|---|---|
| Bộ nhớ | Riêng (virtual address space) | Chung heap, riêng stack |
| Tạo/huỷ | Đắt (fork, page table) | Rẻ hơn, nhưng vẫn là OS thread |
| Lỗi | Crash không ảnh hưởng process khác | Một thread làm hỏng heap là hỏng cả JVM |
| Giao tiếp | IPC, socket, pipe | Biến dùng chung |

Một JVM là một process; mỗi `java.lang.Thread` (platform thread) ánh xạ 1:1 với một OS thread, mặc định stack ~1 MB (`-Xss`). Thao tác như đọc file, mở socket, `Thread.sleep` cuối cùng đều đi qua **system call** vào kernel.

**Context switch**: khi kernel đổi thread đang chạy, nó lưu/khôi phục thanh ghi và làm nguội cache CPU. Switch giữa hai thread cùng process rẻ hơn giữa hai process vì không phải đổi page table và flush TLB. Hàng nghìn thread chạy cùng lúc thì chi phí switch và cache miss bắt đầu đáng kể.

Lỗi `OutOfMemoryError: unable to create native thread` xảy ra dù heap còn trống, vì stack thread nằm ngoài heap và bị giới hạn bởi bộ nhớ native, `ulimit -u` hoặc giới hạn pid của container.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Thread Java ánh xạ với thread OS thế nào?" → platform thread 1:1, virtual thread M:N chạy trên vài carrier thread.
- Ví dụ concurrency không parallelism: một core chạy xen kẽ hai request; parallelism: `parallelStream` trên 8 core.
- Ý ghi điểm: nói được chi phí cụ thể (stack ~1 MB, context switch vài micro giây) và vì sao điều đó dẫn tới thread pool, virtual thread.
- **Hiểu lầm thường gặp:** "thêm thread là nhanh hơn". Với việc nặng CPU, số thread vượt số core chỉ thêm context switch.
