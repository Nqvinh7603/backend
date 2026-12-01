---
title: "Mô tả một tình huống inner class hoặc lambda gây rò rỉ bộ nhớ trong backend, và cách bạn tìm ra nó?"
level: senior
access: pro
order: 320
subtopic: production-troubleshooting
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
---

## Trả lời ngắn

Rò rỉ xảy ra khi **một object sống lâu** (cache static, registry listener, scheduler, `ThreadLocal` trong pool) **giữ một lambda hoặc inner class**, mà nó lại giữ `this` hay dữ liệu lớn. Tìm bằng **heap dump** rồi xem **path to GC roots** trong Eclipse MAT.

```mermaid
flowchart TD
  R["Object sống lâu<br/>static cache, registry"] --> L["Lambda / inner class"]
  L -->|"capture this"| O["Service + dữ liệu lớn"]
  O --> X["GC không dọn<br/>heap đáy tăng dần"]
  X --> D["Heap dump, MAT<br/>path to GC roots"]
```

**3 ý phải nói:**

1. **Inner class non-static** giữ **`Outer.this`**; **lambda** giữ những gì nó **capture**.
2. Nguồn hay gặp: **listener**, task lặp, **cache static**, **`ThreadLocal`**; tìm bằng **heap dump → dominator tree → path to GC roots**.
3. Sửa bằng **vòng đời rõ ràng**: unregister, **giới hạn cache**, `ThreadLocal.remove()`.

## 1. Inner class và lambda giữ gì?

- **Inner class non-static**: luôn giữ ngầm `Outer.this`.
- **Lambda**: chỉ giữ những gì nó capture (dùng tới), nhưng gọi method của instance là capture `this`.
- **Static nested class**: không giữ outer, an toàn hơn.

## 2. Tình huống thật trông thế nào?

```java
@Service
class ReportService {
    private final EventBus bus;                // singleton, sống suốt ứng dụng
    void generate(Report report) {             // report nặng vài MB
        bus.register(event -> onProgress(report, event));  // capture report + this
        // không bao giờ unregister: mỗi lần generate thêm một listener + một report
    }
}
```

Vài ngày sau, heap đầy listener, mỗi cái giữ một `Report` lớn.

## 3. Còn những biến thể nào?

- **Task lặp lại**: anonymous `Runnable`/`TimerTask` lên lịch trong object tạo theo request.
- **Cache static không giới hạn**: map `static` dùng lambda/inner class làm value, không `maximumSize`, không TTL.
- **`ThreadLocal` không `remove()`**: giá trị sống theo thread, mà thread trong pool sống mãi.
- **Inner class trả ra ngoài**: iterator, callback sống lâu hơn outer.

## 4. Điều tra thế nào?

1. **Dấu hiệu**: heap sau mỗi Full GC (mức "đáy" của old gen) tăng dần, GC chạy dày, cuối cùng OOM.
2. **Lấy dump**: `jcmd <pid> GC.heap_dump /tmp/heap.hprof` hoặc bật `-XX:+HeapDumpOnOutOfMemoryError`.
3. **Phân tích trong MAT**: Leak Suspects, dominator tree; tìm class có số instance bất thường (`ReportService$$Lambda`, `Outer$1`); mở path to GC roots, loại weak reference.
4. **Sửa**: unregister trong `finally`/`@PreDestroy`; dùng static nested class hoặc chỉ capture dữ liệu cần; cache có giới hạn (Caffeine `maximumSize`, `expireAfterWrite`); `ThreadLocal.remove()`.

## Câu hỏi nối tiếp

- **Một heap dump có đủ không?** So hai dump cách nhau vài giờ để thấy cái gì tăng, rõ hơn nhìn một dump.
- **Dùng `WeakReference`/`WeakHashMap` cho listener được không?** Có ích, nhưng không thay được quản lý vòng đời rõ ràng.
- **Phát hiện sớm thế nào?** Metric `jvm_memory_used_bytes` sau GC trên Grafana, alert khi xu hướng tăng.
- **Bẫy:** "Java có GC nên không rò rỉ bộ nhớ." GC chỉ dọn object không còn ai tham chiếu; tham chiếu bị quên vẫn là rò rỉ.
