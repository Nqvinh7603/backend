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

`OutOfMemoryError` **không chỉ là hết heap**: thông báo cho biết **vùng nào cạn**. Nghi rò thì xem **heap sau GC có tăng dần**, rồi lấy **heap dump** tìm ai giữ object.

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

## 1. Mỗi thông báo OOM nghĩa là gì?

Giống đèn báo trên xe: đèn dầu khác đèn nhiệt, phải đọc đúng đèn nào sáng.

| Thông báo | Nguyên nhân hay gặp |
|---|---|
| `Java heap space` | heap đầy object còn sống |
| `Metaspace` | class cũ không được giải phóng (redeploy) |
| `Cannot reserve ... bytes of direct buffer memory` | buffer ngoài heap (Netty) quá giới hạn |
| `unable to create native thread` | quá nhiều thread |

## 2. Điều tra leak thế nào?

1. **Xác nhận**: đồ thị heap **ngay sau mỗi GC** tăng dần qua nhiều giờ.
2. **Bật sẵn** `-XX:+HeapDumpOnOutOfMemoryError`.
3. **Lấy dump**: `jcmd <pid> GC.heap_dump /tmp/h.hprof` (gây dừng, nên rút instance ra trước).
4. **Mở bằng Eclipse MAT**: xem object nào chiếm nhiều nhất và đường giữ tới GC root.

Nghi phạm quen thuộc: `static Map` làm cache không giới hạn, `ThreadLocal` không `remove()`, listener không gỡ.

## 3. Metaspace tăng sau mỗi lần redeploy?

Mỗi lần redeploy tạo classloader mới. Còn thứ gì giữ tham chiếu (driver JDBC, thread do app tạo, `ThreadLocal`) thì classloader cũ **không được thu hồi**.

## Câu hỏi nối tiếp

- **Có nên bắt `OutOfMemoryError` để chạy tiếp?** Không; để process chết và khởi động lại (`-XX:+ExitOnOutOfMemoryError`).
- **Heap dump có rủi ro gì?** Chứa dữ liệu nhạy cảm (token, thông tin cá nhân); giữ như dữ liệu production.
- **Bẫy:** "Tăng `-Xmx` là sửa được OOM." Với leak, nó chỉ kéo dài thời gian tới lần sập kế tiếp.
