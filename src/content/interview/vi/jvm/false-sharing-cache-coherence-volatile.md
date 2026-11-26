---
title: "CPU đã có cache coherence, sao Java vẫn cần volatile? False sharing là gì?"
level: senior
access: pro
order: 120
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting]
---

## Trả lời ngắn

Cache coherence (giao thức MESI) chỉ đảm bảo các core thấy nhất quán **một cache line** khi giá trị đã thực sự được ghi vào cache. Nó không ngăn compiler/JIT giữ biến trong thanh ghi, không ngăn sắp xếp lại lệnh, và không ngăn store buffer của CPU trì hoãn việc ghi. `volatile` là hợp đồng của Java Memory Model: mỗi lần đọc/ghi đi tới bộ nhớ, cấm reorder qua nó và tạo quan hệ happens-before. False sharing là khi hai thread ghi vào hai biến khác nhau nhưng nằm chung một cache line 64 byte, khiến line bị chuyền qua lại giữa các core và hiệu năng giảm mạnh dù logic không chia sẻ gì.

## Giải thích sâu

```java
class Worker {
    private boolean running = true;           // thiếu volatile
    void run() { while (running) { work(); } } // JIT có thể hoist: while(true)
    void stop() { running = false; }
}
```
Không có `volatile`, JIT được phép đọc `running` một lần rồi lặp mãi; coherence của CPU không cứu được vì giá trị không bao giờ được đọc lại từ cache. `volatile` cũng đảm bảo các ghi trước nó (ví dụ khởi tạo object) được nhìn thấy cùng lúc, quan trọng cho double-checked locking.

### False sharing
```java
class Counters {
    volatile long a;    // thread 1 ghi
    volatile long b;    // thread 2 ghi, cùng cache line với a
}
```
Mỗi lần ghi, core phải giành quyền sở hữu độc quyền cả line, làm vô hiệu bản sao ở core kia. Benchmark thường chậm đi vài lần. Cách xử lý: padding để tách line, `@jdk.internal.vm.annotation.Contended` (cần `-XX:-RestrictContended`), hoặc dùng `LongAdder`, vốn chia counter thành nhiều cell có padding.

### Khi nào đáng quan tâm
Chỉ ở code đồng thời cực nóng: counter dùng chung, ring buffer (LMAX Disruptor), queue lock-free, metric ghi hàng triệu lần mỗi giây. Với service CRUD thông thường, I/O chiếm phần lớn thời gian; hãy dùng profiler (cache miss qua `perf`) trước khi padding.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: `volatile` đảm bảo visibility và ordering nhưng không atomicity; `count++` vẫn cần `AtomicLong` hoặc `LongAdder`.
- Nối tiếp: "`LongAdder` khác `AtomicLong`?" → ít tranh chấp CAS hơn khi nhiều thread ghi, đọc `sum()` đắt hơn.
- x86 có memory model khá mạnh (TSO) nên bug thiếu `volatile` có thể chỉ lộ ra trên ARM (Graviton, Apple Silicon).
- **Hiểu lầm thường gặp:** `volatile` nghĩa là "không cache trong CPU cache". Nó là ràng buộc về thứ tự và visibility, triển khai bằng memory barrier, còn dữ liệu vẫn đi qua cache.
