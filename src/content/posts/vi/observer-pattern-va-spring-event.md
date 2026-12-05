---
title: "Observer: từ danh sách listener đến Spring event và outbox"
description: "Refactor một lớp quản lý mạng gọi thẳng subscriber sang Observer, chạy thử bốn cách publisher hỏng (listener tự huỷ đăng ký, exception, leak, thread), viết một publisher cứng cáp hơn, rồi chuyển sang Spring: @EventListener, @TransactionalEventListener, và khi nào phải dùng message broker với outbox."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [observer-pattern, spring-events, transactional-event-listener, memory-leak, outbox-pattern]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · [2. Template Method và composition](/posts/template-method-va-composition) · **3. Observer và Spring event** · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

:::summary
```mermaid
flowchart LR
  P["Publisher<br/>chỉ biết interface"] --> L1["DataSyncManager"]
  P --> L2["OfflineBanner"]
  P -.->|"thêm subscriber,<br/>không sửa publisher"| L3["PhotoUploader"]
  B["BookingService"] -->|"AFTER_COMMIT"| E["Email: không bền"]
  B -->|"outbox"| K["Kafka: bền"]
```

- Publisher chỉ biết interface listener, gọi khi trạng thái **thật sự đổi**; thêm subscriber không sửa publisher.
- Bản đơn giản hỏng bốn cách: tự huỷ đăng ký, ném lỗi, quên huỷ (leak), không thread-safe.
- Sửa: `CopyOnWriteArrayList`, try/catch từng listener, `subscribe` trả handle `AutoCloseable`, không `subscribe(this)` trong constructor.
- `@EventListener` chạy cùng transaction; `@TransactionalEventListener(AFTER_COMMIT)` chạy sau commit nhưng **không bền**.
- Event trong process để tách code, broker + outbox để tách hệ thống.

**Đọc tiếp nếu:** bạn sắp gửi email hay đẩy Kafka từ một Spring event listener.
:::

::::sheet
### Observer là gì
Publisher chỉ biết **interface listener**; ai quan tâm thì tự đăng ký. Khi trạng thái **thật sự đổi**, publisher gọi lần lượt từng listener. Thêm subscriber không sửa publisher.

```mermaid
sequenceDiagram
  participant NM as NetworkMonitor
  participant DS as DataSync
  participant UI as Banner
  DS->>NM: subscribe
  UI->>NM: subscribe
  NM->>DS: onChange(false)
  NM->>UI: onChange(false)
```

### Bốn cách một publisher đơn giản bị hỏng
Bản `ArrayList` + vòng for chạy đúng trong demo, nhưng hỏng trong app thật.

| Kịch bản | Hậu quả |
| --- | --- |
| Listener tự huỷ đăng ký | bỏ sót im lặng hoặc CME |
| Một listener ném lỗi | listener sau không được gọi |
| Quên unsubscribe | memory leak |
| Notify đồng bộ, nhiều thread | listener chậm chặn publisher |

### Publisher cứng cáp hơn
Duyệt trên **snapshot**, bắt lỗi **từng listener**, trả handle để huỷ đăng ký.

```java
List<L> ls = new CopyOnWriteArrayList<>();
AutoCloseable subscribe(L l) {
    ls.add(l);
    return () -> ls.remove(l);
}
for (L l : ls) {
    try { l.onChange(v); }
    catch (RuntimeException e) { log(e); }
}
```

### Spring event và transaction
`@EventListener` chạy **đồng bộ, cùng thread, cùng transaction**: listener lỗi là rollback. `@TransactionalEventListener(AFTER_COMMIT)` chỉ chạy khi commit thành công, nhưng **không bền**.

- Việc gắn với tính đúng dữ liệu: làm trong transaction
- Báo ra ngoài (email, cache): làm sau commit
- Không được mất: dùng transactional outbox
- Thứ tự listener: chỉ tin `@Order`

### Chọn công cụ
Event trong process để **tách code**, broker để **tách hệ thống**.

| Công cụ | Khi nào |
| --- | --- |
| Observer tự viết | UI, SDK, thư viện nhỏ |
| Spring event | tách module trong một service |
| Broker + outbox | service khác, cần bền, retry |

### Ghi nhớ
- Chỉ notify khi giá trị khác cũ.
- `CopyOnWriteArrayList`: rẻ khi đọc nhiều, ghi ít.
- Không `subscribe(this)` trong constructor.
- AFTER_COMMIT: app chết đúng lúc là mất việc.
### Điểm phỏng vấn
- Observer giải quyết gì? → Publisher không phụ thuộc subscriber cụ thể.
- `@EventListener` chạy ở đâu? → Đồng bộ, cùng thread, cùng transaction.
- Phát Kafka trong transaction DB sai gì? → Dual write: event ma hoặc mất event.
### Lỗi thường gặp
- Duyệt `ArrayList` trong lúc listener tự gỡ, bỏ sót listener kế tiếp.
- Dùng Kafka để hai class trong cùng service nói chuyện.
- Tin `WeakReference` chống leak: lambda có thể bị thu ngay.
::::

## 1. Vấn đề

`NetworkManager` gọi thẳng `DataSyncManager` và tự gắn strategy đồng bộ. Thêm banner offline phải sửa nó. Sau khi đổi sang danh sách listener, banner ném lỗi một lần là sync manager không bao giờ biết mạng đã mất; mở đóng 1.000 màn hình là còn 1.000 listener trong bộ nhớ.

## 2. Ý chính

**Observer** đảo chiều phụ thuộc: publisher (nắm trạng thái) chỉ biết interface `NetworkListener`, ai quan tâm tự đăng ký. Publisher như tổng đài nhắn tin chỉ giữ danh bạ: ai không muốn nhận nữa phải tự huỷ, không thì tổng đài nhắn mãi.

Bản đơn giản (một `ArrayList`, vòng `for` gọi từng listener) chạy đúng trong demo nhưng hỏng bốn cách:

| Kịch bản | Hậu quả | Sửa |
| --- | --- | --- |
| Listener tự huỷ đăng ký lúc được notify | 2 listener: bỏ sót im lặng; 3: `ConcurrentModificationException` | duyệt trên snapshot (`CopyOnWriteArrayList`) |
| Một listener ném exception | listener phía sau không được gọi | try/catch từng listener |
| Quên huỷ đăng ký | publisher giữ listener, listener giữ object bao ngoài: **leak** | `subscribe` trả `AutoCloseable` |
| Notify đồng bộ, nhiều thread | listener chậm chặn publisher | executor một thread nếu cần thứ tự |

Thêm một lỗi: `subscribe(this)` **trong constructor** để lộ object chưa khởi tạo xong. JDK 21 có `javac -Xlint:this-escape` để bắt.

### 2.1 Trong Spring: trong transaction hay sau commit?

`ApplicationEventPublisher` là publisher, `@EventListener` là subscriber.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `@EventListener` (cùng thread, cùng transaction) | việc **phải** thành công cùng nghiệp vụ: audit | email lỗi sẽ rollback cả booking |
| `@TransactionalEventListener(AFTER_COMMIT)` | báo ra ngoài mất được: email, xoá cache | việc không được mất: app chết sau commit là mất |
| Broker + **transactional outbox** | service khác, cần bền, retry | hai class trong cùng service nói chuyện |

Thứ tự giữa listener: chỉ tin `@Order`. Trong DDD, đây là **domain event** (`BookingConfirmed`).

## 3. Trong Java

```java
static final class NetworkMonitor {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    private volatile boolean online;

    AutoCloseable subscribe(NetworkListener l) {     // close() là huỷ đăng ký
        listeners.add(l);
        l.onChange(online);                          // người đến sau nhận luôn trạng thái hiện tại
        return () -> listeners.remove(l);
    }

    synchronized void setOnline(boolean value) {
        if (online == value) return;                 // chỉ notify khi thật sự đổi
        online = value;
        for (NetworkListener l : listeners) {        // duyệt trên snapshot
            try { l.onChange(value); }
            catch (RuntimeException e) { log.warn("listener failed", e); }  // không làm đói listener khác
        }
    }
}
// banner ném lỗi: sync vẫn thấy online=true; 1000 màn hình dùng try-with-resources: còn 2 listener
```

::::deep[Spring event: AFTER_COMMIT và dual write]
```java
@Transactional
public Booking book(BookingRequest request) {
    Booking booking = bookings.save(/* ... */);
    events.publishEvent(new BookingCreated(booking.getId(), request.requestId()));
    return booking;
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void onBooked(BookingCreated event) { /* chỉ chạy nếu đã commit */ }
```

- Listener AFTER_COMMIT chạy trong bộ nhớ sau commit; process chết, deploy đè hay listener lỗi đúng lúc đó là việc mất, không dấu vết. Muốn ghi DB trong đó phải `REQUIRES_NEW`; từ Spring 6.1, `@Transactional` thường trên listener này bị từ chối lúc khởi động.
- **Dual write**: phát Kafka bên trong transaction thì commit lỗi là có event ma; phát sau commit thì crash làm mất event. Lời giải là ghi event vào bảng `outbox` cùng transaction, relay đẩy sang broker, consumer idempotent.
- **Notify bất đồng bộ mà giữ thứ tự**: một `newSingleThreadExecutor` là hàng đợi FIFO; pool nhiều thread nhanh hơn nhưng "offline" có thể đến trước "online".
::::

## 4. Làm việc với AI

**Giao cho AI:** tách module bằng Spring event, viết test cho listener lỗi và listener tự huỷ.

**Tự kiểm:**

- [ ] Danh sách listener là `CopyOnWriteArrayList` hoặc duyệt trên bản sao.
- [ ] Mỗi listener được bọc try/catch; một lỗi không chặn listener khác.
- [ ] Mỗi `subscribe` có đường huỷ theo vòng đời (`close`, `@PreDestroy`).
- [ ] Việc không được mất không nằm trong listener AFTER_COMMIT; có outbox.
- [ ] Không `subscribe(this)` trong constructor.

## 5. Bài tập

### Bài 1: Duyệt "gửi Kafka khi đặt phòng thành công"

AI viết `@EventListener void onBooked(BookingCreated e) { kafka.send("bookings", e); }` và ghi "chỉ gửi khi đặt phòng thành công". Đúng không? Nêu kịch bản hỏng và sửa.

::::deep[Lời giải Bài 1]
- `@EventListener` chạy **trong** transaction của `book`. Kafka nhận event rồi commit lỗi (vi phạm constraint, timeout) là có event cho booking không tồn tại. Kafka lỗi thì ném exception, rollback cả booking.
- Đổi sang AFTER_COMMIT vẫn chưa đủ: app chết giữa commit và `send` là mất event.
- Sửa: ghi `outbox` cùng transaction, relay đẩy sang Kafka; consumer idempotent theo `bookingId`. Test: ép commit lỗi sau khi publish, kiểm không có message; kill relay giữa chừng, kiểm message tới sau khi chạy lại.
::::

### Bài 2: Notify bất đồng bộ nhưng giữ thứ tự

`NetworkMonitor` notify đồng bộ, listener chậm 50 ms chặn luôn thread báo mạng. AI đề xuất `Executors.newFixedThreadPool(4)` để giao event. Có vấn đề gì? Đề xuất cách giữ thứ tự và giao hết event khi tắt app.

::::deep[Lời giải Bài 2]
- Pool 4 thread chạy song song nên thứ tự mất: "offline" có thể tới listener trước "online" đã xảy ra trước nó, và listener thấy trạng thái sai.
- Dùng `newSingleThreadExecutor`: một thread là hàng đợi FIFO, publisher trả về ngay. Khi tắt app: `shutdown()` rồi `awaitTermination(5, SECONDS)` để event đã xếp hàng chạy hết.
- Hàng đợi không giới hạn sẽ phình nếu listener quá chậm. Với trạng thái kiểu "có mạng hay không", chỉ giá trị mới nhất có nghĩa, nên có thể gộp các thay đổi chưa giao.
::::

## Tóm tắt

- Publisher chỉ biết interface; notify khi trạng thái thật sự đổi.
- Snapshot, try/catch từng listener, handle huỷ đăng ký.
- Không `subscribe(this)` trong constructor.
- `@EventListener` cùng transaction; AFTER_COMMIT sau commit nhưng không bền.
- Việc không được mất qua outbox và broker.

Đọc tiếp: [Phần 4: Adapter và Factory](/posts/adapter-va-factory-pattern).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| publisher / subscriber | /ˈpʌblɪʃə səbˈskraɪbə/ | bên phát / bên nhận thông báo | "The publisher only knows the listener interface, not the concrete subscribers." |
| lapsed listener | /læpst ˈlɪsənə/ | listener quên huỷ đăng ký, gây leak | "The heap dump showed a classic lapsed listener problem." |
| snapshot iteration | /ˈsnæpʃɒt ˌɪtəˈreɪʃn/ | duyệt trên bản sao của danh sách | "CopyOnWriteArrayList gives snapshot iteration, so unsubscribing during a callback is safe." |
| this-escape | /ðɪs ɪˈskeɪp/ | để lộ `this` trước khi constructor chạy xong | "Registering `this` in the constructor is a this-escape." |
| dual write | /ˈdjuːəl raɪt/ | ghi vào hai hệ thống không cùng transaction | "Publishing to Kafka inside the transaction is a dual write; we use an outbox." |
| coalesce | /ˌkəʊəˈles/ | gộp nhiều thay đổi thành một | "For network status, we coalesce pending events and only deliver the latest." |
| transactional outbox | /trænˈzækʃənl ˈaʊtbɒks/ | bảng event ghi cùng transaction, đẩy đi sau | "The booking and its event are written in one transaction to the outbox table." |
| heap dump | /hiːp dʌmp/ | ảnh chụp bộ nhớ heap để phân tích | "The heap dump showed thousands of screens held by the listener list." |
