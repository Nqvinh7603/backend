---
title: "Stream có chậm hơn vòng for không? Khi nào dùng parallel stream ở backend?"
level: senior
access: pro
order: 1020
subtopic: performance-upgrades
tags: [stream, performance, parallel]
posts: [lambda-va-stream-api]
related: [java-stream-collectors-tomap-reduce, java-stream-pipeline-lazy-map-flatmap]
quiz:
  question: "Trong web server, một endpoint dùng `parallelStream()` gọi HTTP sang service khác cho từng phần tử. Vấn đề là gì?"
  options:
    - "Không sao, mỗi request có pool riêng cho parallel stream"
    - "Parallel stream tự chạy trên virtual thread nên không bị chặn"
    - "Lời gọi blocking chiếm `commonPool()` dùng chung cả JVM"
    - "Lỗi runtime vì stream không cho phép gọi I/O"
  answer: 2
  why: "Parallel stream chạy trên `commonPool()` dùng chung cả JVM, chỉ khoảng số core - 1 thread; I/O blocking trong đó làm mọi nơi dùng pool phải chờ. Song song I/O dùng executor riêng có giới hạn hoặc virtual thread."
---

## Trả lời ngắn

Trên vòng lặp nóng, stream **có thể chậm hơn `for` vài chục phần trăm**, nhưng backend tốn thời gian ở **I/O**: **đo trước khi cấm**. Parallel stream chạy trên **`ForkJoinPool.commonPool()` dùng chung cả JVM**, nên trong web server gần như không dùng.

```mermaid
flowchart TD
  Q["Muốn chạy song song?"] -->|"trong request handler"| N["Không: commonPool dùng chung"]
  Q -->|"việc I/O, blocking"| E["Executor riêng<br/>hoặc virtual thread"]
  Q -->|"batch CPU-bound, N lớn"| P["Cân nhắc parallel<br/>đo bằng JMH"]
```

**3 ý phải nói:**

1. Stream **chậm hơn `for` chút ít** trên hot path (boxing, overhead pipeline), nhưng nút thắt thường là **I/O**: **đo bằng JMH/profiler** trước khi tối ưu.
2. Parallel stream dùng **`ForkJoinPool.commonPool()`** (số core - 1 thread) chung cả JVM; I/O blocking trong đó làm **mọi request khác phải chờ**.
3. Chỉ đáng cho **batch CPU-bound, dữ liệu lớn, nguồn chia tốt** (`ArrayList`, mảng); song song I/O dùng **executor riêng có giới hạn hoặc virtual thread**.

## 1. Khi nào stream chậm thật?

- **Boxing**: `Stream<Integer>` thay vì `IntStream`; dùng `mapToInt`, `sum()`.
- **Pipeline ngắn trên vài phần tử** trong hot loop gọi hàng triệu lần.
- **Benchmark tự viết** không warm-up thường cho kết quả sai; JIT thường inline được lambda.

## 2. Vì sao parallel stream nguy hiểm trong web server?

- **Pool dùng chung**: common pool có (số core - 1) thread, chung với `CompletableFuture` mặc định và mọi request. Một request có I/O blocking trong parallel stream chiếm hết pool, request khác phải chờ.
- **Đã song song sẵn**: thread pool của Tomcat đã chạy nhiều request cùng lúc; song song thêm bên trong chỉ tăng context switch.
- **Overhead chia/gộp**: lớn hơn lợi ích khi N nhỏ (quy tắc thô: N × chi phí mỗi phần tử > ~10.000 thao tác mới đáng).

## 3. Khi nào parallel stream có lợi?

| Yếu tố | Tốt | Kém |
|---|---|---|
| Loại việc | CPU-bound | I/O, blocking |
| Nguồn dữ liệu | `ArrayList`, mảng, `IntStream.range` | `LinkedList`, `Stream.iterate`, I/O |
| Thao tác | không cần thứ tự, không side effect | `findFirst`, `limit`, `forEachOrdered`, collector có side effect |
| Nơi chạy | batch job | request handler |

Cần song song I/O: dùng **executor riêng có giới hạn** hoặc **virtual thread** (Java 21).

## 4. Đặt quy ước cho team thế nào?

"**Stream cho code nghiệp vụ dễ đọc, `for` cho hot path mà profiler đã chỉ ra**", thay vì cấm. Bằng chứng: JMH, `-XX:+PrintCompilation`, async-profiler.

## Câu hỏi nối tiếp

- **Chạy parallel stream trong ForkJoinPool riêng được không?** Được bằng `pool.submit(() -> list.parallelStream()...)`, nhưng đó là chi tiết triển khai; nên dùng executor rõ ràng.
- **Tránh boxing thế nào?** `mapToInt`, `IntStream`, `sum()` thay vì `reduce(0, Integer::sum)` trên `Stream<Integer>`.
- **Bẫy:** "`parallelStream()` luôn nhanh hơn trên máy nhiều core." Với dữ liệu nhỏ hoặc I/O, nó thường chậm hơn và làm ảnh hưởng request khác.
