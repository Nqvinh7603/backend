---
title: "Observer: từ danh sách listener đến Spring event và outbox"
description: "Banner báo offline ném một lỗi nhỏ, và bộ đồng bộ không bao giờ biết mạng đã mất. Đi từ danh sách listener tự viết tới Spring event, rồi tới cách báo cho Kafka sau khi đặt phòng mà không mất event nào."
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
Với Observer, bên phát chỉ biết một interface, ai quan tâm thì tự đăng ký. Listener nào cũng có thể lỗi hoặc quên huỷ đăng ký, nên bên phát phải chịu được cả hai. Sang Spring, `AFTER_COMMIT` đợi dữ liệu lưu xong mới chạy nhưng app chết đúng lúc đó là mất việc, còn việc không được phép mất thì ghi vào bảng outbox.
:::

::::sheet
### Observer pattern là gì
Publisher chỉ biết interface của listener, còn ai quan tâm thì tự đăng ký. Khi trạng thái đổi, publisher gọi lần lượt từng listener, nên thêm subscriber không phải sửa publisher.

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

### Bốn lỗi khi publisher gọi listener bằng ArrayList
Vòng `for` trên `ArrayList` chạy đúng trong demo nhưng gặp bốn lỗi sau trong app thật.

| Tình huống | Hậu quả |
| --- | --- |
| Listener tự huỷ đăng ký | bỏ sót listener hoặc `ConcurrentModificationException` |
| Một listener ném lỗi | listener sau không được gọi |
| Quên huỷ đăng ký | memory leak |
| Gọi listener đồng bộ, nhiều thread | listener chậm chặn publisher |

### Publisher an toàn với CopyOnWriteArrayList
Publisher duyệt trên **snapshot**, bắt lỗi riêng từng listener và trả về một object để huỷ đăng ký.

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

### @EventListener và @TransactionalEventListener
`@EventListener` chạy trong transaction đang mở, nên listener lỗi thì rollback. `@TransactionalEventListener(AFTER_COMMIT)` chỉ chạy sau khi commit, nhưng app chết lúc đó thì mất event.

- Ghi nhật ký kiểm toán thì làm trong transaction.
- Gửi email, xoá cache thì làm sau commit.
- Event không được mất thì dùng **transactional outbox**.
- Cần thứ tự listener thì ghi `@Order`.

### Chọn Observer, Spring event hay message broker
Spring event tách các module trong một service, còn broker tách các service với nhau.

| Công cụ | Khi nào |
| --- | --- |
| Observer tự viết | UI, SDK, thư viện nhỏ |
| Spring event | tách module trong một service |
| Broker + outbox | service khác, cần bền, retry |

### Ghi nhớ
- Chỉ gọi listener khi giá trị thật sự đổi.
- `CopyOnWriteArrayList` hợp khi đọc nhiều, ghi ít.
- Không gọi `subscribe(this)` trong constructor.
- Listener `AFTER_COMMIT` mất việc nếu app chết ngay sau commit.
### Điểm phỏng vấn
- Observer giải quyết gì? → Publisher không phụ thuộc subscriber cụ thể.
- `@EventListener` chạy ở đâu? → Đồng bộ, cùng thread, cùng transaction.
- Gửi Kafka trong transaction DB sai gì? → Đó là dual write, có thể thừa hoặc mất event.
### Lỗi thường gặp
- Duyệt `ArrayList` khi listener tự gỡ nên bỏ sót listener kế tiếp.
- Dùng Kafka cho hai class trong cùng một service.
- Dùng `WeakReference` chống leak, trong khi lambda có thể bị GC thu ngay.
::::

`NetworkManager` biết lúc nào mất mạng và gọi thẳng `DataSyncManager`, nên muốn thêm banner báo offline hay bộ tải ảnh đều phải mở nó ra sửa. Team đổi sang Observer: ai muốn biết thì tự đăng ký vào một danh sách, `NetworkManager` duyệt danh sách và gọi từng listener. Rồi một hôm banner ném exception. Banner đứng trước bộ đồng bộ, vòng `for` dừng ở đó, nên bộ đồng bộ vẫn tưởng còn mạng.

## Lỗi khi duyệt listener bằng ArrayList và cách sửa

**Duyệt listener trên bản chụp của danh sách, bắt lỗi từng listener, và cho người đăng ký một cách để huỷ đăng ký.**

| Lỗi với `ArrayList` | Hậu quả |
| --- | --- |
| Listener ném exception | Các listener phía sau không được gọi |
| Listener tự gỡ mình khi đang được gọi | Có 2 listener thì bỏ qua cái thứ hai, có 3 thì ném `ConcurrentModificationException` |
| Quên gỡ | Mở đóng màn hình 1.000 lần thì giữ 1.000 listener cùng màn hình đã đóng trong bộ nhớ |

```java
static final class NetworkMonitor {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    private boolean online;                          // chỉ đọc, ghi khi giữ khoá

    synchronized AutoCloseable subscribe(NetworkListener l) {   // close() là huỷ đăng ký
        l.onChange(online);                          // người đến sau nhận luôn trạng thái hiện tại
        listeners.add(l);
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

- `CopyOnWriteArrayList` chép lại cả mảng mỗi lần thêm bớt, hợp với chỗ ít đăng ký mà gọi nhiều.
- `subscribe` trả về `AutoCloseable`. Gọi `close()` khi đóng màn hình, hoặc trong `@PreDestroy` nếu là bean.
- Đừng gọi `subscribe(this)` trong constructor, listener sẽ bị gọi khi object chưa dựng xong. Từ JDK 21, `javac -Xlint:this-escape` nhắc lỗi này.

Hai method cùng `synchronized`, nếu không người vừa đăng ký có thể nhận trạng thái cũ sau trạng thái mới. Đổi lại, một listener chậm sẽ giữ khoá và chặn thread báo mạng. Bài tập 2 xử lý chuyện này.

## @EventListener và @TransactionalEventListener trong Spring

**Việc phải thành công cùng transaction thì dùng `@EventListener`. Việc chỉ làm sau khi commit, như gửi email, thì dùng `AFTER_COMMIT`.**

Spring có sẵn `ApplicationEventPublisher`, nên bạn ít khi phải tự viết danh sách listener:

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

| Loại listener | Chạy lúc nào | Hợp với |
| --- | --- | --- |
| `@EventListener` | Ngay tại dòng `publishEvent`, cùng thread, cùng transaction | Ghi nhật ký kiểm toán. Đặt email ở đây thì máy chủ mail lỗi là booking bị rollback |
| `AFTER_COMMIT` | Sau khi commit xong | Gửi email |

- Listener `AFTER_COMMIT` muốn ghi database thì mở transaction mới bằng `REQUIRES_NEW`. Từ Spring 6.1, để `@Transactional` trơn là app báo lỗi lúc khởi động.
- Cần listener nào chạy trước thì ghi `@Order`, đừng dựa vào thứ tự khai báo.

## Dùng transactional outbox để không mất event

**Listener `AFTER_COMMIT` chỉ nằm trong bộ nhớ. Event không được phép mất thì ghi vào bảng `outbox`, cùng transaction với booking.**

App bị tắt để deploy ngay sau khi commit thì event mất, và không có dòng nào ghi lại là cần gửi.

| Event | Mất thì sao | Dùng |
| --- | --- | --- |
| Email xác nhận | Khách bấm gửi lại được | `AFTER_COMMIT` |
| Báo service khác đã có booking | Hai bên lệch nhau tới khi có người phát hiện | `outbox` |

Một tiến trình khác đọc bảng `outbox` rồi đẩy sang Kafka. Nó có thể đẩy trùng, nên bên nhận phải xử lý được cùng một event hai lần, xem [câu về dual write và outbox](https://steelreed.com/interview/messaging-kafka/kafka-dual-write-outbox/). Hai class trong cùng một service thì Spring event là đủ, không cần Kafka.

## Bài tập

### Bài 1: Tìm lỗi khi gửi Kafka trong @EventListener

AI viết `@EventListener void onBooked(BookingCreated e) { kafka.send("bookings", e); }` và ghi "chỉ gửi khi đặt phòng thành công". Có đúng không? Kể ra lúc nào nó hỏng, rồi sửa.

::::deep[Lời giải Bài 1]
Không đúng. `@EventListener` chạy bên trong transaction của `book`. Kafka nhận event rồi mà commit lỗi, vì vi phạm constraint hay timeout, thì có event cho một booking không tồn tại.

Kafka chết thì có hai kiểu. Producer chưa lấy được metadata thì `send` chặn tới 60 giây (`max.block.ms`) rồi ném lỗi, transaction bị giữ suốt thời gian đó và booking rollback. Lỗi xảy ra sau khi `send` đã trả về thì chỉ nằm trong `CompletableFuture` mà không ai đọc: booking vẫn commit, event mất.

Đổi sang `AFTER_COMMIT` vẫn chưa đủ, vì app có thể chết giữa commit và `send`.

Sửa: ghi `outbox` cùng transaction, tiến trình khác đẩy sang Kafka, bên nhận bỏ qua `bookingId` đã xử lý. Test: ép commit lỗi sau khi phát event rồi kiểm không có message nào; tắt tiến trình đẩy giữa chừng rồi kiểm message vẫn tới sau khi bật lại.
::::

### Bài 2: Gọi listener bất đồng bộ mà vẫn giữ thứ tự event

Một listener mất 50 ms làm `NetworkMonitor` chặn luôn thread báo mạng. AI đề xuất giao event qua `Executors.newFixedThreadPool(4)`. Có vấn đề gì? Làm sao giữ được thứ tự và giao hết event khi tắt app?

::::deep[Lời giải Bài 2]
Bốn thread chạy song song thì mất thứ tự. "Offline" có thể tới listener trước "online" xảy ra trước nó, và listener giữ trạng thái sai.

Dùng `newSingleThreadExecutor`: một thread thì event ra theo đúng thứ tự vào, và bên phát trả về ngay. Khi tắt app, gọi `shutdown()` rồi `awaitTermination(5, SECONDS)` để những event đang chờ chạy nốt.

Hàng đợi đó không có giới hạn, nên listener chậm quá thì số event chờ cứ tăng. Với trạng thái kiểu có mạng hay không, chỉ giá trị mới nhất có nghĩa, nên gộp các thay đổi chưa giao lại cũng được.
::::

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
