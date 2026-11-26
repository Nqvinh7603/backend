---
title: "Heap còn trống mà vẫn OutOfMemoryError thì có thể là gì? Nghi memory leak trên production bạn làm gì?"
level: senior
access: pro
order: 80
tags: [oom, memory-leak, troubleshooting, metaspace]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [java-gc-reachability-generations-references, g1-vs-zgc-gc-tuning, jvm-class-loading-parent-delegation]
---

## Trả lời ngắn

`OutOfMemoryError` không chỉ là hết heap; thông điệp đi kèm cho biết vùng nào cạn: `Java heap space`, `GC overhead limit exceeded` (hơn 98% thời gian dành cho GC mà thu hồi dưới 2% heap), `Metaspace`, `Direct buffer memory`, `unable to create native thread`, `Requested array size exceeds VM limit`. Heap trống vẫn OOM thường do metaspace, direct memory, giới hạn thread, hoặc humongous/phân mảnh. Nghi leak thì: xác nhận bằng xu hướng heap sau GC, lấy heap dump, phân tích dominator tree, tìm đường giữ tới GC root, rồi sửa và kiểm chứng.

## Giải thích sâu

| Thông điệp | Nguyên nhân hay gặp |
|---|---|
| `Metaspace` | classloader leak: redeploy trên Tomcat, sinh class động (CGLIB, Groovy) không giới hạn |
| `Direct buffer memory` | `ByteBuffer.allocateDirect`, Netty pool, vượt `-XX:MaxDirectMemorySize` |
| `unable to create native thread` | quá nhiều thread, `ulimit -u`, hết RAM native cho stack |
| `GC overhead limit exceeded` | heap gần đầy object sống, app gần như chỉ chạy GC |

### Quy trình điều tra leak
1. Xác nhận: đồ thị heap **sau mỗi GC** (old gen) tăng dần qua nhiều giờ, không phải heap dùng lúc cao điểm.
2. Chuẩn bị: luôn bật `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps`.
3. Thu thập: `jcmd <pid> GC.class_histogram` hai lần cách nhau để thấy class tăng; `jcmd <pid> GC.heap_dump /tmp/h.hprof` (gây pause, rút instance khỏi load balancer trước).
4. Phân tích bằng Eclipse MAT: dominator tree, "Path to GC Roots", leak suspects.
5. Nghi phạm quen thuộc: `static Map` làm cache không giới hạn, `ThreadLocal` không `remove()`, listener không gỡ, metric tag có cardinality cao, session giữ quá nhiều.

### Metaspace tăng sau mỗi lần redeploy
Mỗi lần redeploy tạo `WebappClassLoader` mới; nếu còn bất kỳ tham chiếu nào từ bên ngoài (JDBC driver đăng ký trong `DriverManager`, thread do app tạo chưa dừng, `ThreadLocal` trên thread của Tomcat), loader cũ cùng toàn bộ class không được thu hồi. Kiểm tra bằng `jcmd <pid> VM.classloader_stats`, cảnh báo "memory leak" trong log Tomcat, và heap dump lọc theo `WebappClassLoader`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: dùng JFR (`jcmd <pid> JFR.start`) với Old Object Sample để tìm leak mà không cần dump cả heap.
- Đừng bắt `OutOfMemoryError` để chạy tiếp; để process chết và restart (`-XX:+ExitOnOutOfMemoryError`).
- Heap dump có thể chứa dữ liệu nhạy cảm (token, PII), xử lý như dữ liệu production.
- **Hiểu lầm thường gặp:** tăng `-Xmx` sẽ sửa được OOM. Với leak, nó chỉ kéo dài thời gian tới lần crash tiếp theo.
