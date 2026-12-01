---
title: "Observer pattern giải quyết vấn đề gì? Viết publisher cần tránh những bẫy nào?"
level: mid
access: pro
order: 450
subtopic: structural-behavioral-patterns
tags: [observer, behavioral-pattern, concurrency]
posts: [observer-pattern-va-spring-event]
related: [spring-eventlistener-vs-transactional, java-object-initialization-order]
quiz:
  question: "Publisher tự viết gọi lần lượt 5 listener; listener thứ hai ném exception. Cách xử lý đúng là gì?"
  options:
    - "Để exception lan ra, publisher dừng lại là đúng"
    - "Giữ lock trong lúc gọi listener để danh sách không bị sửa"
    - "Bắt lỗi riêng từng listener, log, rồi gọi tiếp các listener còn lại"
    - "Huỷ đăng ký mọi listener sau lỗi đầu tiên"
  answer: 2
  why: "Phải cô lập lỗi từng listener để một listener hỏng không chặn các phản ứng khác. Gọi callback khi giữ lock là bẫy riêng (dễ deadlock); duyệt trên bản copy của danh sách mới đúng."
---

## Trả lời ngắn

**Observer** cho publisher **báo thay đổi tới nhiều listener mà không cần biết họ là ai**: thêm phản ứng mới không phải sửa publisher. Bẫy khi tự viết nằm ở **lỗi, độ chậm và vòng đời của listener**.

```mermaid
flowchart TD
  P["Publisher"] -->|"duyệt bản copy,<br/>không giữ lock"| A["Listener A"]
  P --> B["Listener B ném lỗi:<br/>bắt, log, đi tiếp"]
  P --> C["Listener chậm:<br/>chạy async"]
  A -->|"quên huỷ đăng ký"| X["Memory leak"]
```

**3 ý phải nói:**

1. Observer **tách publisher khỏi các phản ứng**: thêm listener không sửa publisher.
2. **Cô lập lỗi từng listener**, duyệt trên bản copy (danh sách có thể bị sửa giữa chừng), **không gọi callback khi giữ lock**.
3. Listener sống ngắn phải **huỷ đăng ký**, không là memory leak; async mà giữ thứ tự thì **một thread hoặc một hàng mỗi key**.

## 1. Publisher an toàn trông thế nào?

```java
class PriceFeed {
    private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
    void subscribe(PriceListener l)   { listeners.add(l); }
    void unsubscribe(PriceListener l) { listeners.remove(l); }
    void publish(Price p) {
        for (var l : listeners) {
            try { l.onPrice(p); }
            catch (RuntimeException e) { log.warn("listener failed", e); }   // cô lập lỗi
        }
    }
}
```

## 2. Checklist cho publisher?

- **Thread-safety**: `CopyOnWriteArrayList` hợp khi đọc nhiều ghi ít; tránh `ConcurrentModificationException` khi listener tự huỷ đăng ký trong callback.
- **Cô lập lỗi**: bắt exception của từng listener.
- **Không gọi callback khi đang giữ lock**: dễ deadlock nếu listener gọi ngược vào publisher.
- **Không đăng ký trong constructor** (`subscribe(this)`): lộ object chưa xong; dùng factory hoặc `@PostConstruct`.
- **Event bất biến** để listener không sửa lẫn nhau.

## 3. Memory leak đến từ đâu?

Publisher **sống lâu** (singleton) giữ **tham chiếu mạnh** tới listener **sống ngắn** (theo session, màn hình): listener và mọi thứ nó trỏ tới không được GC.

- **Điều tra**: heap dump (Eclipse MAT), xem "path to GC roots" từ object bị rò; thường đi qua list listener.
- **Sửa**: `subscribe` trả về `Subscription` để `close()` (try-with-resources hoặc gắn vào vòng đời). `WeakReference` có thể dùng nhưng không đáng tin làm cách chính.

## 4. Notify bất đồng bộ mà giữ thứ tự thế nào?

| Cách | Thứ tự | Tốc độ |
|---|---|---|
| Executor **một thread** (FIFO) | giữ nguyên | publisher trả về ngay |
| Pool nhiều thread | bị đảo | nhanh hơn |
| Một hàng mỗi key (như partition Kafka) | giữ theo từng key | song song giữa các key |

Hàng đợi phải **có giới hạn**; khi tắt gọi `shutdown()` + `awaitTermination()`.

## Câu hỏi nối tiếp

- **Trong Spring nên dùng gì?** `ApplicationEventPublisher` + `@EventListener` thay vì tự viết.
- **Nhược điểm của observer?** Luồng điều khiển ẩn, khó trả lời "ai đang phản ứng với event này"; cần log/trace rõ.
- **Khác pub/sub qua broker thế nào?** Observer chạy trong process; broker bền, có retry, phục vụ nhiều service.
- **Bẫy:** "Observer tự nhiên là bất đồng bộ." Mặc định listener chạy đồng bộ trên thread của publisher.
