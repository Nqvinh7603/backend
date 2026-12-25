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

Rò rỉ khi **object sống lâu** (listener toàn cục, cache static) **giữ lambda hay inner class**, mà nó lại giữ `this` hoặc dữ liệu lớn. Tìm bằng **heap dump**.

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

## 1. Inner class và lambda giữ gì?

Giống buộc dây vào cột: cột (object sống lâu) không bao giờ đi, nên thứ bị buộc vào cũng không đi được.

- **Inner class không static**: giữ ngầm `Outer.this` (từ JDK 18 `javac` bỏ tham chiếu này nếu class không dùng tới outer).
- **Lambda**: giữ những gì nó dùng tới; gọi method của instance là giữ `this`.
- **Static nested class**: không giữ outer, an toàn hơn.

## 2. Tình huống thật trông thế nào?

```java
void generate(Report report) {            // report nặng vài MB
  bus.register(e -> onProgress(report, e)); // bus sống suốt ứng dụng, giữ report + this
  // không bao giờ unregister → mỗi lần gọi thêm một report
}
```

Vài ngày sau heap đầy listener, mỗi cái giữ một `Report` lớn.

## 3. Tìm và sửa thế nào?

1. Dấu hiệu: heap **sau mỗi GC** tăng dần, cuối cùng OOM.
2. Lấy dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof`.
3. Mở bằng Eclipse MAT: class có số instance bất thường (`$$Lambda`, `Outer$1`), xem đường giữ tới GC root.
4. Sửa: unregister trong `finally`, cache có giới hạn (Caffeine `maximumSize`), `ThreadLocal.remove()`.

## Câu hỏi nối tiếp

- **Một heap dump có đủ không?** So hai dump cách nhau vài giờ thấy rõ cái gì tăng.
- **Dùng `WeakReference` cho listener được không?** Có ích, nhưng không thay được việc huỷ đăng ký rõ ràng.
- **Bẫy:** "Java có GC nên không rò bộ nhớ." GC chỉ dọn object không ai giữ; tham chiếu bị quên vẫn là rò rỉ.
