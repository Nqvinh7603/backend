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

`NetworkManager` biết lúc nào mất mạng và gọi thẳng `DataSyncManager`. Muốn thêm banner báo offline thì phải mở `NetworkManager` ra sửa. Muốn thêm bộ tải ảnh lại sửa lần nữa. Team đổi sang một danh sách: ai muốn biết thì tự đăng ký, `NetworkManager` duyệt danh sách và gọi từng listener. Cách này tên là Observer.

Rồi một hôm banner dính bug và ném exception. Nó đứng trước bộ đồng bộ trong danh sách, vòng `for` dừng ở đó, nên bộ đồng bộ vẫn tưởng còn mạng.

## Lỗi khi duyệt listener bằng ArrayList và cách sửa

Vòng `for` trên `ArrayList` còn hai lỗi khác. Có listener chỉ cần nghe một lần, nên vừa được gọi là tự gỡ mình khỏi `ArrayList`. Chạy thử thì danh sách có 2 listener sẽ bỏ qua cái thứ hai, không báo gì. Có 3 thì ném `ConcurrentModificationException`. Cùng một bug mà lúc hiện lúc không, tuỳ số người đăng ký.

Cũng có listener quên gỡ. Mở rồi đóng một màn hình 1.000 lần, danh sách giữ 1.000 listener, mỗi cái giữ luôn màn hình đã đóng trong bộ nhớ.

Bản dưới đây xử lý được các lỗi đó:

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

`CopyOnWriteArrayList` duyệt trên bản chụp của danh sách nên gỡ giữa chừng không sao. Mỗi lần thêm bớt nó chép lại cả mảng, hợp với chỗ ít đăng ký mà gọi nhiều. `subscribe` trả về một `AutoCloseable`, bạn gọi `close()` khi đóng màn hình, hoặc trong `@PreDestroy` nếu là bean.

Hai method cùng `synchronized`, nếu không, người vừa đăng ký có thể nhận trạng thái cũ sau khi đã nhận trạng thái mới. Đổi lại, một listener chậm sẽ giữ khoá và chặn luôn thread báo mạng. Bài tập 2 xử lý vấn đề này.

Cũng đừng gọi `subscribe(this)` trong constructor, vì listener sẽ bị gọi khi object chưa dựng xong. Từ JDK 21, `javac -Xlint:this-escape` nhắc giúp bạn.

## @EventListener và @TransactionalEventListener trong Spring

Trên backend bạn ít khi phải tự viết danh sách đó, Spring có sẵn `ApplicationEventPublisher`:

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

Nếu listener dùng `@EventListener` thường, nó chạy ngay tại dòng `publishEvent`, cùng thread và cùng transaction. Hợp với việc phải thành công cùng booking, như ghi nhật ký kiểm toán. Gửi email mà đặt ở đó thì máy chủ mail lỗi là booking bị rollback theo.

`AFTER_COMMIT` đợi commit xong mới chạy, nên email để ở đây. Muốn ghi database trong listener này thì phải mở transaction mới bằng `REQUIRES_NEW`. Từ Spring 6.1, để `@Transactional` trơn là app báo lỗi ngay lúc khởi động. Còn cần listener nào chạy trước thì ghi `@Order`, đừng dựa vào thứ tự khai báo.

## Dùng transactional outbox để không mất event

Listener `AFTER_COMMIT` chỉ nằm trong bộ nhớ. Nếu app bị tắt để deploy bản mới ngay sau khi commit thì email không được gửi, và không có dòng nào ghi lại rằng email đó cần gửi. Email xác nhận mất một cái, khách bấm gửi lại được. Event báo cho service khác biết đã có booking mà mất thì hai bên lệch nhau cho tới khi có người phát hiện.

Với loại event không được mất, hãy ghi nó vào một bảng `outbox`, cùng transaction với booking. Một tiến trình khác đọc bảng này rồi đẩy sang Kafka. Nó có thể đẩy trùng, nên bên nhận phải xử lý được cùng một event hai lần. Chi tiết ở [câu về dual write và outbox](https://steelreed.com/interview/messaging-kafka/kafka-dual-write-outbox/).

Chỉ có hai class trong cùng một service cần nói chuyện thì Spring event là đủ, không cần thêm Kafka.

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
