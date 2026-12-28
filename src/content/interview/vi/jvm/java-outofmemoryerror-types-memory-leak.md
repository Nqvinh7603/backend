---
status: hidden
title: "Heap còn trống mà vẫn OutOfMemoryError thì có thể là gì? Nghi memory leak trên production bạn làm gì?"
level: senior
access: pro
order: 340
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
  wrong:
    - "Metaspace nằm ngoài heap nên `-Xmx` không đụng tới nó, mà heap cũng đang còn trống."
    - "String pool nằm trong heap; nó đầy thì lỗi sẽ là `Java heap space`, không phải `Metaspace`."
    - "Đệ quy quá sâu gây `StackOverflowError` trên stack của thread, không làm metaspace tăng theo mỗi lần deploy."
---

## Trả lời ngắn

JVM còn nhiều vùng ngoài heap, nên đọc thông báo lỗi để biết vùng nào cạn. Nghi leak thì xem heap sau GC, rồi lấy heap dump tìm ai giữ object.

```mermaid
flowchart TD
  A["Heap sau GC<br/>tăng qua nhiều giờ"] --> B["class_histogram<br/>hai lần, so class tăng"]
  B --> C["Rút khỏi LB<br/>GC.heap_dump"]
  C --> D["MAT: dominator tree<br/>path to GC roots"]
  D --> E["Sửa, heap sau GC<br/>đi ngang"]
```




**3 ý phải nói:**

1. Đọc thông báo để biết vùng nào cạn.
2. Leak: heap sau GC tăng dần.
3. Metaspace tăng mỗi lần redeploy: classloader leak.

## 1. Nguyên nhân từng loại `OutOfMemoryError`

Heap mới dùng 40% mà app vẫn chết. Khoan chỉnh `-Xmx`, đọc thông báo trước:

| Thông báo | Nguyên nhân hay gặp |
|---|---|
| `Java heap space` | heap đầy object còn sống |
| `Metaspace` | class cũ không được giải phóng (redeploy) |
| `Cannot reserve ... bytes of direct buffer memory` | buffer ngoài heap (Netty) quá giới hạn |
| `unable to create native thread` | quá nhiều thread |

Ba dòng sau xảy ra được cả khi heap còn trống.

## 2. Tìm memory leak bằng heap dump

1. Xem heap sau mỗi lần GC trong vài giờ, tăng dần thì nghi leak.
2. Chạy `jcmd <pid> GC.class_histogram` hai lần cách nhau, xem class nào tăng.
3. Rút instance khỏi load balancer rồi mới `jcmd <pid> GC.heap_dump /tmp/h.hprof`, vì lệnh này làm app dừng.
4. Mở bằng Eclipse MAT, đi từ object chiếm nhiều nhất về GC root.

Đường đó hay dẫn tới một `static Map` không giới hạn hoặc `ThreadLocal` chưa `remove()`. Bật sẵn `-XX:+HeapDumpOnOutOfMemoryError` để lần sập đầu đã có dump.

## 3. Classloader leak làm đầy Metaspace khi redeploy

Mỗi lần redeploy, Tomcat tạo một classloader mới. Class cũ chỉ được dỡ khi cả classloader cũ bị thu. Một driver JDBC còn đăng ký, một thread app tạo ra chưa dừng, hay một `ThreadLocal` còn giá trị là đủ giữ nó lại.

## Câu hỏi nối tiếp

- **Có nên bắt `OutOfMemoryError` để chạy tiếp?** Không; để process chết và khởi động lại (`-XX:+ExitOnOutOfMemoryError`).
- **Heap dump có rủi ro gì?** Chứa dữ liệu nhạy cảm (token, thông tin cá nhân); giữ như dữ liệu production.
- **Bẫy:** Tăng `-Xmx` cho app đang leak chỉ làm app sập muộn hơn, heap dump còn to hơn.
