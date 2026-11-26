---
title: "Stream có chậm hơn vòng for không? Khi nào dùng parallel stream ở backend?"
level: senior
access: pro
order: 1140
tags: [stream, performance, parallel]
posts: [lambda-va-stream-api]
related: [java-stream-collectors-tomap-reduce, java-stream-pipeline-lazy-map-flatmap]
---

## Trả lời ngắn

Với vòng lặp nóng trên dữ liệu primitive, stream có thể chậm hơn `for` vài chục phần trăm do lambda, boxing và overhead pipeline, nhưng trong service backend thời gian thường nằm ở I/O (DB, HTTP) nên khác biệt này hiếm khi đáng kể. Cấm stream vì hiệu năng là tối ưu sai chỗ: đo bằng JMH/profiler trước. Parallel stream chạy trên `ForkJoinPool.commonPool()` dùng chung toàn JVM, nên trong web server tôi gần như không dùng; chỉ cân nhắc cho tác vụ CPU-bound, dữ liệu lớn, nguồn chia tách tốt, ở batch job.

## Giải thích sâu

### Khi nào stream chậm thật
- Boxing: `Stream<Integer>` thay vì `IntStream`; dùng `mapToInt`, `sum()`.
- Pipeline rất ngắn trên vài phần tử trong hot loop gọi hàng triệu lần.
- JIT thường inline được lambda; benchmark viết tay (không warm-up) thường cho kết quả sai.

### Vì sao parallel stream nguy hiểm trong backend
- Common pool có số thread = số core - 1, dùng chung với `CompletableFuture` mặc định và mọi request. Một request chạy parallel stream có I/O blocking sẽ chiếm hết pool, các request khác chờ.
- Request đã được song song hoá bởi thread pool của Tomcat; song song thêm bên trong chỉ tăng context switch.
- Overhead chia việc và gộp kết quả lớn hơn lợi ích nếu N nhỏ (quy tắc thô: N × chi phí mỗi phần tử > ~10.000 thao tác).
- Nguồn chia kém: `LinkedList`, `Stream.iterate`, I/O. Nguồn tốt: `ArrayList`, mảng, `IntStream.range`.
- Thao tác cần thứ tự (`findFirst`, `limit`, `forEachOrdered`) và collector có side effect làm mất lợi ích hoặc gây race condition.

Nếu cần song song I/O, dùng executor riêng có giới hạn, hoặc virtual thread (Java 21) thay vì parallel stream.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trả lời team: đặt quy ước "stream cho code nghiệp vụ dễ đọc, `for` cho hot path đã được profiler chỉ ra", thay vì cấm.
- Nối tiếp: "Chạy parallel stream trong ForkJoinPool riêng được không?" → được bằng `pool.submit(() -> list.parallelStream()...)`, nhưng là chi tiết triển khai, nên dùng executor rõ ràng.
- Ghi điểm: nhắc JMH, `-XX:+PrintCompilation` hoặc async-profiler làm bằng chứng.
- **Hiểu lầm thường gặp:** `parallelStream()` luôn nhanh hơn trên máy nhiều core. Với dữ liệu nhỏ hoặc I/O, nó thường chậm hơn và làm ảnh hưởng request khác.
