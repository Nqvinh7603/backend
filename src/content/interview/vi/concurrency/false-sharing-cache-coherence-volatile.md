---
title: "CPU đã có cache coherence, sao Java vẫn cần volatile? False sharing là gì?"
level: senior
access: pro
order: 270
subtopic: shared-state
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting, volatile-happens-before]
quiz:
  question: "Hai thread, mỗi thread chỉ tăng field `long` của riêng mình, nhưng hai field nằm cạnh nhau trong cùng object. Benchmark chậm bất thường. Nguyên nhân khả dĩ nhất?"
  options:
    - "Race condition: hai thread ghi đè giá trị của nhau"
    - "Thiếu `volatile` nên JIT giữ biến trong thanh ghi"
    - "Hai thread tranh nhau monitor của object chứa field"
    - "False sharing: hai field chung một cache line 64 byte"
  answer: 3
  why: "Hai biến khác nhau nhưng chung cache line, mỗi lần ghi làm line bị chuyền qua lại giữa các core. Không có race vì mỗi thread ghi biến riêng, và không có lock nào; sửa bằng padding, `@Contended` hoặc `LongAdder`."
---

## Trả lời ngắn

**Cache coherence** (MESI) chỉ giữ nhất quán **cache line đã được ghi**; nó không ngăn **JIT giữ biến trong thanh ghi**, **sắp xếp lại lệnh** hay **store buffer** trì hoãn việc ghi, nên vẫn cần **`volatile`** của Java Memory Model. **False sharing** là hai thread ghi hai biến khác nhau nhưng **chung một cache line 64 byte**.

```mermaid
flowchart TD
  C1["Core 1 ghi a"] -->|"invalidate"| L["Cache line 64 byte<br/>chứa cả a và b"]
  C2["Core 2 ghi b"] -->|"invalidate"| L
  L --> P["Line chuyền qua lại<br/>giữa các core"]
  P -->|"sửa"| F["Padding, @Contended,<br/>LongAdder"]
```

**3 ý phải nói:**

1. Coherence lo **cache line**; **`volatile`** lo **JIT, reorder, store buffer**, tức visibility và thứ tự theo Java Memory Model.
2. **False sharing**: hai biến khác nhau chung **64 byte**, mỗi lần ghi làm line bị chuyền sang core kia, chậm dù không chia sẻ dữ liệu.
3. Sửa bằng **padding**, **`@Contended`** hoặc **`LongAdder`**, nhưng **chỉ khi profiler chỉ ra**.

## 1. Thiếu `volatile` thì hỏng thế nào?

```java
class Worker {
    private boolean running = true;               // thiếu volatile
    void run() { while (running) { work(); } }    // JIT có thể hoist thành while(true)
    void stop() { running = false; }
}
```

JIT được phép **đọc `running` một lần rồi lặp mãi**. Coherence của CPU không cứu được vì giá trị không bao giờ được đọc lại. Thêm `volatile` thì mỗi lần đọc thấy lần ghi mới nhất; những gì `volatile` bảo đảm (và không bảo đảm atomicity) ở câu [volatile bảo đảm gì](/interview/concurrency/volatile-happens-before/).

## 2. False sharing trông thế nào?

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

## 3. Khi nào đáng quan tâm?

Chỉ ở **code đồng thời cực nóng**: counter dùng chung, ring buffer (LMAX Disruptor), queue lock-free, metric ghi hàng triệu lần mỗi giây. Service CRUD thì I/O chiếm phần lớn thời gian; dùng profiler (cache miss qua `perf`) trước khi padding.

## Câu hỏi nối tiếp

- **`LongAdder` khác `AtomicLong`?** Ít tranh chấp CAS khi nhiều thread ghi; đổi lại đọc `sum()` đắt hơn.
- **Vì sao bug thiếu `volatile` chạy tốt trên máy dev?** x86 có memory model khá mạnh (TSO); bug có thể chỉ lộ trên ARM (Graviton, Apple Silicon).
- **Bẫy:** "`volatile` nghĩa là không dùng CPU cache." Nó là ràng buộc thứ tự và visibility, cài bằng memory barrier; dữ liệu vẫn đi qua cache.
