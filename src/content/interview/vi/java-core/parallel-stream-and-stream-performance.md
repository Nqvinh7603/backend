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

Stream có thể **chậm hơn `for` chút ít**, nhưng backend chậm thường vì **database, mạng**: **đo trước khi tối ưu**.

```mermaid
flowchart TD
  Q["Muốn chạy song song?"] -->|"trong request handler"| N["Không: commonPool dùng chung"]
  Q -->|"việc I/O, blocking"| E["Executor riêng<br/>hoặc virtual thread"]
  Q -->|"batch CPU-bound, N lớn"| P["Cân nhắc parallel<br/>đo bằng JMH"]
```

**3 ý phải nói:**

1. Parallel stream dùng chung một pool cả JVM.
2. Gọi HTTP trong đó làm request khác phải chờ.
3. Chỉ đáng dùng cho tính toán nặng, dữ liệu lớn.

## 1. Vì sao parallel stream nguy hiểm trong web server?

Giống cả toà nhà dùng chung một thang máy: một người giữ cửa thang để chở đồ, mọi tầng khác phải chờ.

- Pool chung chỉ có khoảng (số core - 1) thread.
- Một request gọi HTTP chậm bên trong sẽ chiếm hết pool.
- Server đã chạy nhiều request song song sẵn, song song thêm chỉ tốn chuyển qua lại.

## 2. Khi nào parallel stream có lợi?

| Yếu tố | Tốt | Kém |
|---|---|---|
| Loại việc | tính toán nặng | gọi DB, HTTP |
| Nguồn | `ArrayList`, mảng | `LinkedList`, file |
| Nơi chạy | batch job | xử lý request |

Muốn gọi I/O song song thì dùng executor riêng có giới hạn, hoặc virtual thread (Java 21).

## 3. Khi nào stream chậm thật?

- Dùng `Stream<Integer>` thay `IntStream`: tốn công boxing; dùng `mapToInt`, `sum()`.
- Chỉ đáng đổi sang `for` ở đoạn code mà công cụ đo (profiler) chỉ ra là chậm.

## Câu hỏi nối tiếp

- **Đo thế nào cho đúng?** Dùng JMH; tự viết vòng lặp đo thường sai vì JVM chưa "khởi động" xong.
- **Quy ước cho team?** Stream cho code nghiệp vụ dễ đọc, `for` cho đoạn nóng đã được đo.
- **Bẫy:** "`parallelStream()` luôn nhanh hơn trên máy nhiều core." Với dữ liệu nhỏ hoặc I/O, nó thường chậm hơn và kéo chậm request khác.
