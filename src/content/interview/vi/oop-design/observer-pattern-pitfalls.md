---
title: "Observer pattern giải quyết vấn đề gì? Viết publisher cần tránh những bẫy nào?"
level: mid
access: pro
order: 220
tags: [observer, behavioral-pattern, concurrency]
posts: [observer-pattern-va-spring-event]
related: [spring-eventlistener-vs-transactional, java-object-initialization-order]
---

## Trả lời ngắn

Observer cho một object (subject/publisher) thông báo thay đổi tới nhiều listener mà không cần biết họ là ai, nên publisher không phụ thuộc vào từng nơi phản ứng — thêm phản ứng mới không phải sửa publisher. Bẫy chính khi tự viết: danh sách listener bị sửa trong lúc duyệt, một listener ném lỗi làm hỏng những cái sau, listener chậm chặn publisher, và listener không được huỷ đăng ký gây memory leak.

## Giải thích sâu

```java
class PriceFeed {
    private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
    void subscribe(PriceListener l)   { listeners.add(l); }
    void unsubscribe(PriceListener l) { listeners.remove(l); }
    void publish(Price p) {
        for (var l : listeners) {
            try { l.onPrice(p); }
            catch (RuntimeException e) { log.warn("listener failed", e); } // cô lập lỗi
        }
    }
}
```

### Checklist publisher
- **Thread-safety**: `CopyOnWriteArrayList` hợp khi đọc nhiều ghi ít; tránh `ConcurrentModificationException` khi listener tự huỷ đăng ký trong callback.
- **Cô lập lỗi**: bắt exception của từng listener.
- **Không gọi callback khi đang giữ lock** — dễ deadlock nếu listener gọi ngược vào publisher.
- **Không đăng ký trong constructor** (`subscribe(this)`): lộ object chưa khởi tạo xong; dùng factory hoặc `@PostConstruct`.
- **Dữ liệu event bất biến** để listener không sửa lẫn nhau.

### Memory leak
Publisher sống lâu (singleton) giữ tham chiếu mạnh tới listener sống ngắn (theo session, theo màn hình) → listener và mọi thứ nó trỏ tới không được GC. Điều tra: heap dump (Eclipse MAT), xem "path to GC roots" từ object bị rò, thường đi qua list listener. Sửa: luôn trả về `Subscription` để `close()` (dùng `try-with-resources` hoặc gắn vào vòng đời), hoặc `WeakReference` (không đáng tin để làm chính).

### Notify bất đồng bộ mà giữ thứ tự
Đẩy event vào một executor **một thread** (FIFO): publisher trả về ngay, thứ tự giữ nguyên. Pool nhiều thread nhanh hơn nhưng đảo thứ tự. Cần thứ tự theo từng key thì mỗi key một hàng (giống partition Kafka). Hàng đợi phải có giới hạn; khi tắt gọi `shutdown()` + `awaitTermination()`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trong Spring, dùng `ApplicationEventPublisher` + `@EventListener` thay vì tự viết.
- Observer làm luồng điều khiển ẩn: khó debug "ai đang phản ứng với event này" — log/trace rõ ràng.
- Senior: phân biệt observer in-process với pub/sub qua broker (bền, retry, nhiều service).
- **Hiểu lầm thường gặp:** "Observer tự nhiên là bất đồng bộ". Mặc định listener chạy đồng bộ trên thread của publisher.
