---
title: "Stream có chậm hơn vòng for không? Khi nào dùng parallel stream ở backend?"
level: senior
access: max
order: 1030
subtopic: performance-upgrades
tier: extended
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
  wrong:
    - "Không có pool theo từng request; mọi parallel stream trong JVM mặc định dùng chung `ForkJoinPool.commonPool()`."
    - "Parallel stream chạy trên thread thật của `commonPool()`, không phải virtual thread, nên I/O vẫn giữ thread."
    - "Stream không cấm I/O; code vẫn chạy, chỉ là chạy chậm và kéo chậm những chỗ khác dùng chung pool."
---

## Trả lời ngắn

Stream có thể chậm hơn `for` chút ít, nhưng backend thường chậm vì database và mạng. Hãy đo trước khi tối ưu.

```mermaid
flowchart TD
  Q["Muốn chạy song song?"] -->|"trong request handler"| N["Không: commonPool dùng chung"]
  Q -->|"việc I/O, blocking"| E["Executor riêng<br/>hoặc virtual thread"]
  Q -->|"batch CPU-bound, N lớn"| P["Cân nhắc parallel<br/>đo bằng JMH"]
```

**3 ý phải nói:**

1. Parallel stream dùng chung một pool cả JVM.
2. Gọi HTTP trong đó làm chỗ khác phải chờ.
3. Chỉ hợp tính toán nặng, dữ liệu lớn.

## 1. `parallelStream()` gọi HTTP chiếm hết `commonPool()`

Lấy giá 40 sản phẩm, mỗi lời gọi HTTP mất 200 ms, trên máy 8 core. `parallelStream()` chạy trên `ForkJoinPool.commonPool()`, mặc định 7 thread, cộng thread đang xử lý request là 8. Chia 40 lời gọi cho 8 thread thì nhanh nhất cũng mất 1 giây.

Lúc đó 7 thread của pool chỉ chờ mạng. Cả JVM dùng chung pool này, nên parallel stream ở request khác, hay `CompletableFuture.supplyAsync` không truyền executor, đều bị chậm theo.

## 2. Gọi I/O song song bằng executor riêng hoặc virtual thread

Với executor riêng có giới hạn, service bên kia chậm thì chỉ pool đó đầy. Từ Java 21 có thể dùng virtual thread, kèm `Semaphore` để giới hạn số lời gọi.

## 3. Parallel stream hợp với batch tính toán nặng

Nên cân nhắc khi job chạy riêng, việc thuần CPU và dữ liệu lớn. `ArrayList` hay mảng chia đôi dễ dàng theo index; `LinkedList` và file đọc từng dòng thì chia kém. Trong request handler gần như không có lợi, vì các core đã bận với request khác.

## 4. Boxing trong `Stream<Integer>`

Cộng số bằng `Stream<Integer>` phải bọc và mở từng `Integer`. `mapToInt(...).sum()` bỏ được phần này. Chỉ viết lại thành `for` khi profiler chỉ đúng đoạn đó.

## Câu hỏi nối tiếp

- **Đo thế nào cho đúng?** Dùng JMH. Tự đo bằng vòng lặp dễ sai vì JIT chưa biên dịch xong.
- **Quy ước cho team?** Code nghiệp vụ dùng stream, đoạn nóng đã đo thì dùng `for`.
- **Bẫy:** Thêm `parallel()` vì máy nhiều core. List vài chục phần tử tính nhẹ thường chậm đi, vì chia việc và gộp kết quả tốn hơn tính.
