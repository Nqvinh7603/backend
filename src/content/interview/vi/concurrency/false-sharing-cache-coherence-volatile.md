---
title: "CPU đã có cache coherence, sao Java vẫn cần volatile? False sharing là gì?"
level: senior
access: pro
order: 270
subtopic: shared-state
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting]
---

## Trả lời ngắn

**Cache coherence** (giao thức MESI) chỉ giữ nhất quán **một cache line** khi giá trị **đã thực sự được ghi vào cache**. Nó không ngăn JIT giữ biến trong thanh ghi, không ngăn sắp xếp lại lệnh, không ngăn store buffer trì hoãn việc ghi. **`volatile` là hợp đồng của Java Memory Model** về visibility và thứ tự. **False sharing** là hai thread ghi hai biến khác nhau nhưng **chung một cache line 64 byte**, khiến line bị chuyền qua lại giữa các core.

## 1. Thiếu `volatile` thì hỏng thế nào?

```java
class Worker {
    private boolean running = true;               // thiếu volatile
    void run() { while (running) { work(); } }    // JIT có thể hoist thành while(true)
    void stop() { running = false; }
}
```

JIT được phép **đọc `running` một lần rồi lặp mãi**. Coherence của CPU không cứu được vì giá trị không bao giờ được đọc lại.

## 2. `volatile` đảm bảo gì?

- **Visibility**: mỗi lần đọc thấy lần ghi mới nhất.
- **Ordering**: cấm reorder qua nó; tạo quan hệ **happens-before**.
- **Publish an toàn**: các ghi trước nó (ví dụ khởi tạo object) được thấy cùng lúc; quan trọng cho double-checked locking.
- **Không** đảm bảo atomicity: `count++` vẫn cần `AtomicLong` hoặc `LongAdder`.

## 3. False sharing trông thế nào?

```java
class Counters {
    volatile long a;   // thread 1 ghi
    volatile long b;   // thread 2 ghi, cùng cache line với a
}
```

Mỗi lần ghi, core phải **giành quyền độc quyền cả line**, làm vô hiệu bản sao ở core kia. Benchmark thường chậm đi vài lần dù logic không chia sẻ gì.

Cách xử lý:
- **Padding** để tách hai biến ra hai line.
- **`@jdk.internal.vm.annotation.Contended`** (cần `-XX:-RestrictContended`).
- **`LongAdder`**: chia counter thành nhiều cell có padding.

## 4. Khi nào đáng quan tâm?

Chỉ ở **code đồng thời cực nóng**: counter dùng chung, ring buffer (LMAX Disruptor), queue lock-free, metric ghi hàng triệu lần mỗi giây. Service CRUD thì I/O chiếm phần lớn thời gian; dùng profiler (cache miss qua `perf`) trước khi padding.

## Tóm tắt

- Coherence lo cache line; `volatile` lo JIT, reorder, store buffer.
- `volatile` = visibility + ordering, không có atomicity.
- False sharing: hai biến khác nhau, chung 64 byte.
- Sửa bằng padding, `@Contended`, `LongAdder`; chỉ khi profiler chỉ ra.

## Câu hỏi nối tiếp

- **`LongAdder` khác `AtomicLong`?** Ít tranh chấp CAS khi nhiều thread ghi; đổi lại đọc `sum()` đắt hơn.
- **Vì sao bug thiếu `volatile` chạy tốt trên máy dev?** x86 có memory model khá mạnh (TSO); bug có thể chỉ lộ trên ARM (Graviton, Apple Silicon).
- **Bẫy:** "`volatile` nghĩa là không dùng CPU cache." Nó là ràng buộc thứ tự và visibility, cài bằng memory barrier; dữ liệu vẫn đi qua cache.
