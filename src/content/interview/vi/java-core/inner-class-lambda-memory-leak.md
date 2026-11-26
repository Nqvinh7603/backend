---
title: "Mô tả một tình huống inner class hoặc lambda gây rò rỉ bộ nhớ trong backend, và cách bạn tìm ra nó?"
level: senior
access: pro
order: 340
tags: [memory-leak, lambda, troubleshooting]
posts: [nested-class-va-lambda]
related: [java-nested-inner-anonymous-classes, lambda-this-and-effectively-final, java-stack-vs-heap-memory]
---

## Trả lời ngắn

Rò rỉ xảy ra khi một object sống lâu (cache static, registry listener, scheduler, `ThreadLocal` trong thread pool) giữ một inner class hoặc lambda, mà inner class giữ ngầm `Outer.this`, lambda thì capture `this` hoặc biến lớn. Kết quả là object outer và mọi thứ nó tham chiếu không bao giờ được GC. Tìm bằng cách theo dõi heap sau Full GC tăng dần, lấy heap dump, rồi trong Eclipse MAT xem dominator tree và đường "path to GC roots" để thấy chuỗi tham chiếu từ object sống lâu tới thủ phạm.

## Giải thích sâu

Một tình huống điển hình:

```java
@Service
class ReportService {
    private final EventBus bus;           // singleton, sống suốt ứng dụng
    void generate(Report report) {        // report giữ dữ liệu vài MB
        bus.register(event -> onProgress(report, event)); // capture report + this
        // không bao giờ unregister: mỗi lần generate thêm một listener và một report
    }
}
```

Sau vài ngày, heap đầy listener, mỗi cái giữ một `Report` lớn. Các biến thể khác:
- Anonymous `Runnable`/`TimerTask` lên lịch lặp lại trong một object tạo theo request.
- Map `static` làm cache dùng lambda hoặc inner class làm value, không có giới hạn hay TTL.
- `ThreadLocal` không `remove()` trong thread pool: giá trị sống theo thread, mà thread sống mãi.
- Inner class non-static được trả ra ngoài (ví dụ iterator, callback) sống lâu hơn outer.

### Quy trình điều tra

1. Dấu hiệu: heap sau mỗi Full GC (old gen "đáy") tăng dần, GC chạy dày, cuối cùng OOM.
2. Lấy dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof` hoặc `-XX:+HeapDumpOnOutOfMemoryError`.
3. MAT: Leak Suspects, dominator tree, xem class có số instance bất thường (`ReportService$$Lambda`, `Outer$1`), rồi path to GC roots loại weak reference.
4. Sửa: unregister trong `finally`/`@PreDestroy`, dùng static nested class hoặc chỉ capture dữ liệu cần, cache có giới hạn (Caffeine `maximumSize`, `expireAfterWrite`), `ThreadLocal.remove()`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: so hai heap dump cách nhau vài giờ để thấy cái gì tăng, thay vì chỉ nhìn một dump.
- `WeakReference`/`WeakHashMap` hữu ích cho listener registry, nhưng không thay được việc quản lý vòng đời rõ ràng.
- Theo dõi liên tục bằng metric `jvm_memory_used_bytes` sau GC trên Grafana, alert khi xu hướng tăng.
- **Hiểu lầm thường gặp:** "Java có GC nên không rò rỉ bộ nhớ". GC chỉ dọn object không còn được tham chiếu; tham chiếu bị quên vẫn là rò rỉ.
