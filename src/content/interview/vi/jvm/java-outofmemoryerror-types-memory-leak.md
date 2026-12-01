---
title: "Heap còn trống mà vẫn OutOfMemoryError thì có thể là gì? Nghi memory leak trên production bạn làm gì?"
level: senior
access: pro
order: 310
subtopic: production-troubleshooting
tags: [oom, memory-leak, troubleshooting, metaspace]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [java-gc-reachability-generations-references, g1-vs-zgc-gc-tuning, jvm-class-loading-parent-delegation]
quiz:
  question: "Mỗi lần redeploy app trên cùng một Tomcat, metaspace tăng dần rồi gặp `OutOfMemoryError: Metaspace`, dù heap còn trống. Nghi gì đầu tiên?"
  options:
    - "Classloader leak: loader cũ còn bị giữ, class cũ không được dỡ"
    - "Heap quá nhỏ cho app mới, tăng `-Xmx` là hết lỗi"
    - "String pool đầy vì mỗi lần deploy nạp thêm rất nhiều chuỗi"
    - "Một thread gọi đệ quy quá sâu lúc app khởi động lại"
  answer: 0
  why: "Metaspace chứa metadata class, nằm ngoài heap, nên tăng `-Xmx` không giúp. Tăng theo mỗi lần redeploy là dấu hiệu classloader cũ còn bị giữ (thread, `ThreadLocal`, driver JDBC)."
---

## Trả lời ngắn

`OutOfMemoryError` **không chỉ là hết heap**: thông điệp đi kèm cho biết **vùng nào cạn**, như **metaspace, direct memory, giới hạn thread**; heap còn chỗ vẫn có thể OOM do **humongous object/phân mảnh**. Nghi leak thì **xác nhận bằng xu hướng heap sau GC**, lấy **heap dump**, xem **dominator tree** và **đường giữ tới GC root**.

```mermaid
flowchart TD
  A["Heap sau GC<br/>tăng qua nhiều giờ"] --> B["class_histogram<br/>hai lần, so class tăng"]
  B --> C["Rút khỏi LB<br/>GC.heap_dump"]
  C --> D["MAT: dominator tree<br/>path to GC roots"]
  D --> E["Sửa, heap sau GC<br/>đi ngang"]
```

**3 ý phải nói:**

1. Đọc **thông điệp OOM** để biết vùng nào cạn: heap, metaspace, direct buffer, native thread.
2. Leak = **heap sau GC tăng dần** qua nhiều giờ; bật sẵn **`-XX:+HeapDumpOnOutOfMemoryError`**, phân tích bằng **MAT**.
3. **Metaspace** tăng theo mỗi lần redeploy là **classloader leak**.

## 1. Mỗi thông điệp OOM nghĩa là gì?

| Thông điệp | Nguyên nhân hay gặp |
|---|---|
| `Java heap space` | heap đầy object còn sống |
| `GC overhead limit exceeded` | hơn 98% thời gian chạy GC mà thu hồi dưới 2% heap |
| `Metaspace` | classloader leak: redeploy trên Tomcat, sinh class động (CGLIB, Groovy) không giới hạn |
| `Direct buffer memory` | `ByteBuffer.allocateDirect`, Netty pool, vượt `-XX:MaxDirectMemorySize` |
| `unable to create native thread` | quá nhiều thread, `ulimit -u`, hết RAM native cho stack |
| `Requested array size exceeds VM limit` | xin mảng lớn hơn giới hạn của JVM |

## 2. Điều tra leak theo quy trình nào?

1. **Xác nhận**: đồ thị heap **sau mỗi GC** (old gen) tăng dần qua nhiều giờ; không nhìn heap lúc cao điểm.
2. **Chuẩn bị sẵn**: luôn bật `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps`.
3. **Thu thập**: `jcmd <pid> GC.class_histogram` hai lần cách nhau để thấy class tăng; `jcmd <pid> GC.heap_dump /tmp/h.hprof` (gây pause, rút instance khỏi load balancer trước).
4. **Phân tích** bằng Eclipse MAT: dominator tree, "Path to GC Roots", leak suspects.
5. **Sửa và kiểm chứng**: đồ thị heap sau GC đi ngang.

## 3. Nghi phạm quen thuộc là ai?

- **`static Map`** làm cache không giới hạn.
- **`ThreadLocal`** không `remove()`.
- **Listener** không gỡ.
- **Metric tag** có cardinality cao (nhiều giá trị khác nhau như userId).
- **Session** giữ quá nhiều dữ liệu.

## 4. Metaspace tăng sau mỗi lần redeploy?

Mỗi lần redeploy tạo một `WebappClassLoader` mới. Còn **bất kỳ tham chiếu nào từ bên ngoài** thì loader cũ cùng toàn bộ class không được thu hồi:
- JDBC driver đăng ký trong `DriverManager`;
- thread do app tạo chưa dừng;
- `ThreadLocal` trên thread của Tomcat.

Kiểm tra bằng `jcmd <pid> VM.classloader_stats`, cảnh báo "memory leak" trong log Tomcat, và heap dump lọc theo `WebappClassLoader`.

## Câu hỏi nối tiếp

- **Tìm leak mà không dump cả heap?** JFR (`jcmd <pid> JFR.start`) với Old Object Sample.
- **Có nên bắt `OutOfMemoryError` để chạy tiếp?** Không; để process chết và restart (`-XX:+ExitOnOutOfMemoryError`).
- **Heap dump có rủi ro gì?** Chứa dữ liệu nhạy cảm (token, PII); xử lý như dữ liệu production.
- **Bẫy:** "Tăng `-Xmx` là sửa được OOM." Với leak, nó chỉ kéo dài thời gian tới lần crash tiếp theo.
