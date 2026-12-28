---
status: hidden
title: "Mô tả một tình huống inner class hoặc lambda gây rò rỉ bộ nhớ trong backend, và cách bạn tìm ra nó?"
level: senior
access: pro
order: 350
subtopic: production-troubleshooting
tier: extended
tags: [memory-leak, lambda, troubleshooting]
posts: [nested-class-va-lambda]
related: [java-nested-inner-anonymous-classes, lambda-this-and-effectively-final, java-stack-vs-heap-memory]
quiz:
  question: "Mỗi lần tạo `ReportJob`, nó đăng ký `e -> this.handle(e)` vào một `EventBus` static và không bao giờ huỷ. Hệ quả?"
  options:
    - "`EventBus` giữ lambda, lambda giữ `this`, nên job không được thu"
    - "GC thu lambda khi job xong, vì lambda không giữ tham chiếu nào"
    - "Chỉ anonymous class mới giữ `this`, lambda thì không bao giờ"
    - "GC tự nhận ra vòng tham chiếu và thu cả hai"
  answer: 0
  why: "Lambda giữ những gì nó capture, ở đây là `this`; một object static sống lâu giữ nó thì job không bao giờ unreachable. Sửa bằng unregister khi xong; tìm bằng heap dump, path to GC roots."
  wrong:
    - "Lambda này capture `this`, và `EventBus` static vẫn trỏ tới lambda nên GC không thu được nó."
    - "Lambda có dùng `this` hay field, method của instance thì giữ `this`; chỉ lambda không capture gì mới không giữ."
    - "GC xử lý được vòng tham chiếu, nhưng ở đây `EventBus` static là GC root nên mọi thứ vẫn tới được."
---

## Trả lời ngắn

Rò rỉ xảy ra khi object sống lâu giữ một lambda hay inner class, còn lambda đó lại giữ `this` hoặc dữ liệu lớn. Tìm bằng heap dump.

```mermaid
flowchart TD
  R["Object sống lâu<br/>static cache, registry"] --> L["Lambda / inner class"]
  L -->|"capture this"| O["Service + dữ liệu lớn"]
  O --> X["GC không dọn<br/>heap đáy tăng dần"]
  X --> D["Heap dump, MAT<br/>path to GC roots"]
```

**3 ý phải nói:**

1. Inner class giữ `Outer.this`, lambda giữ thứ nó dùng.
2. Hay gặp: listener, cache static.
3. Sửa: huỷ đăng ký, giới hạn cache.

## 1. Listener không huỷ đăng ký giữ lại từng `Report`

`generate(report)` chạy xong và trả về, nhưng `Report` vẫn nằm trong heap. Lambda đăng ký vào `bus` dùng `report` và gọi `onProgress`, nên nó giữ cả `report` lẫn `this`:

```java
void generate(Report report) {              // report nặng 5 MB
  bus.register(e -> onProgress(report, e)); // bus sống suốt ứng dụng
  // không unregister: mỗi lần gọi giữ thêm một report
}
```

Với report 5 MB, gọi 200 lần là khoảng 1 GB không thu hồi được.

## 2. Lambda và inner class giữ những tham chiếu nào

Lambda chỉ giữ biến nó dùng tới; có đụng field hay method của instance thì giữ thêm `this`. Inner class không static thì giữ ngầm `Outer.this`. Từ JDK 18, `javac` bỏ tham chiếu này nếu class không dùng tới outer. Static nested class không giữ outer, nên hợp với listener hay task sống lâu.

## 3. Tìm object bị giữ bằng heap dump

1. Xem heap còn lại sau mỗi lần GC. Mức này tăng dần qua nhiều giờ là dấu hiệu rò rỉ.
2. Lấy dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof`.
3. Mở bằng Eclipse MAT, tìm class có số instance bất thường (`$$Lambda`, `Outer$1`) rồi xem path to GC roots.

Trong ví dụ, đường này dẫn về `bus`. Lưu lambda vào một biến rồi `unregister` đúng biến đó trong `finally`. Nếu dump chỉ ra cache thì đặt giới hạn, như `maximumSize` của Caffeine.

## Câu hỏi nối tiếp

- **Một heap dump có đủ không?** Nên lấy hai bản cách nhau vài giờ, so với nhau sẽ thấy class nào tăng.
- **Dùng `WeakReference` cho listener được không?** Có ích, nhưng vẫn nên huỷ đăng ký rõ ràng.
- **Bẫy:** Đừng tin có GC thì Java không rò bộ nhớ. GC chỉ dọn object không còn ai tham chiếu, nên một listener bị quên vẫn dẫn tới OOM.
