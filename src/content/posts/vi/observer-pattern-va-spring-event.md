---
title: "Observer: từ danh sách listener đến Spring event và outbox"
description: "Refactor một lớp quản lý mạng gọi thẳng subscriber sang Observer, chạy thử bốn cách publisher vỡ (listener tự huỷ đăng ký, exception, leak, thread), viết một publisher cứng cáp hơn, rồi chuyển sang Spring: @EventListener, @TransactionalEventListener, và khi nào phải dùng message broker với outbox."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [observer-pattern, spring-events, transactional-event-listener, memory-leak, outbox-pattern]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · [2. Template Method và composition](/posts/template-method-va-composition) · **3. Observer và Spring event** · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

[Bài 1](/posts/design-pattern-qua-refactor) tách việc đồng bộ dữ liệu của app mobile thành các strategy, nhưng để lại câu hỏi: **ai** đổi strategy khi mạng chập chờn? Observer trả lời: object nắm trạng thái tự báo cho những ai quan tâm. Đọc xong, bạn viết được một publisher không vỡ trong app thật, và biết khi nào dùng Spring event, khi nào cần message broker với outbox.

:::summary
- Observer: publisher chỉ biết interface listener, gọi lần lượt khi trạng thái **thật sự đổi**. Thêm subscriber không sửa publisher.
- Publisher ngây thơ vỡ bốn cách: listener tự huỷ đăng ký, listener ném lỗi, quên huỷ đăng ký (leak), notify đồng bộ không thread-safe.
- Sửa: `CopyOnWriteArrayList`, try/catch từng listener, `subscribe` trả handle `AutoCloseable`, không `subscribe(this)` trong constructor.
- Spring: `@EventListener` chạy đồng bộ, cùng thread, cùng transaction; `@TransactionalEventListener(AFTER_COMMIT)` chỉ chạy khi commit thành công nhưng **không bền**.
- Trade-off: event trong process để tách code, broker + outbox để tách hệ thống.
- Bẫy số 1: phát Kafka trong transaction DB là dual write, gây event ma hoặc mất event. Lời giải: transactional outbox.

**Hình dung:** publisher như tổng đài nhắn tin: chỉ giữ danh bạ số đăng ký, không cần biết ai làm gì với tin nhắn; ai không muốn nhận nữa thì phải tự huỷ, nếu không tổng đài cứ nhắn mãi.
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

### Bốn cách publisher ngây thơ vỡ
Bản `ArrayList` + vòng for chạy đúng trong demo, nhưng vỡ trong app thật.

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

## 1. v0: publisher gọi thẳng subscriber

**Ý chính:** trong code v0, lớp quản lý mạng giữ tham chiếu tới lớp đồng bộ và tự gắn strategy, nên mọi thứ dính chặt vào nhau.

Comment trong repo ghi ba vấn đề của `NetworkManagerV0`:

1. **Coupling chặt**: lớp quản lý mạng phụ thuộc trực tiếp vào lớp đồng bộ, và cả các class strategy.
2. **Logic thông báo viết cứng**: "mạng đổi thì làm gì" nằm ở lớp quản lý mạng, không ở lớp quan tâm tới nó.
3. **Thêm subscriber phải sửa publisher**: muốn banner "bạn đang offline" hay bộ upload ảnh cũng phản ứng, phải sửa `NetworkManagerV0`.

## 2. v1: danh sách subscriber, notify khi có thay đổi

**Ý chính:** Observer đảo chiều phụ thuộc: publisher chỉ biết interface `NetworkListener`, ai quan tâm thì tự đăng ký, và chỉ notify khi giá trị khác cũ.

Bản v1 của repo làm đúng vậy: `NetworkManager` có `subscribe`/`unsubscribe`, `DataSyncManager` implement interface subscriber và đổi strategy trong `update`. Repo ghi hai ưu điểm (thêm subscriber không sửa publisher; quan hệ thiết lập lúc chạy) và một nhược điểm (thứ tự gọi không như mong đợi).

```mermaid
sequenceDiagram
  participant OS as Hệ điều hành
  participant NM as NetworkMonitor
  participant DS as DataSyncManager
  participant UI as OfflineBanner
  DS->>NM: subscribe(this)
  UI->>NM: subscribe(this)
  OS->>NM: setOnline(false)
  NM->>DS: onChange(false)
  DS->>DS: chuyển sang LocalSync
  NM->>UI: onChange(false)
  UI->>UI: hiện banner
  OS->>NM: setOnline(false)
  Note over NM: không đổi, không notify
```

Bản đơn giản nhất mà nhiều người viết (gần với repo):

```java
interface NetworkListener { void onChange(boolean online); }

static final class NaiveNetworkMonitor {
    private final List<NetworkListener> listeners = new ArrayList<>();
    private boolean online;
    void subscribe(NetworkListener l) { listeners.add(l); }
    void unsubscribe(NetworkListener l) { listeners.remove(l); }
    void setOnline(boolean value) {
        if (online == value) return;                 // chỉ notify khi thay đổi
        online = value;
        for (NetworkListener l : listeners) l.onChange(value);
    }
}
```

Nó chạy đúng trong demo, nhưng sai theo bốn cách trong app thật.

## 3. Bốn cách Observer vỡ, chạy thử

**Ý chính:** publisher ngây thơ hỏng khi listener tự huỷ đăng ký, khi một listener ném lỗi, khi không ai huỷ đăng ký, và khi có thread hoặc listener chậm.

| Kịch bản | Kết quả đo được | Hậu quả |
| --- | --- | --- |
| Listener tự huỷ đăng ký lúc được notify | 2 listener: không lỗi nhưng listener sau **không được gọi**; 3 listener: `ConcurrentModificationException` | bỏ sót im lặng hoặc vỡ vòng lặp |
| Listener đầu (banner) ném `IllegalStateException` | sync manager không bao giờ được notify | bug UI làm hỏng đồng bộ dữ liệu |
| 1000 màn hình đăng ký, không gỡ khi đóng | còn 1000 listener bị giữ | memory leak |
| Thứ tự và thread | notify đồng bộ, `ArrayList` và field `online` không thread-safe | listener chậm chặn publisher |

::::deep[Code và output của các kịch bản chạy thử]
Listener tự huỷ đăng ký (một listener "chỉ cần biết lần đầu có mạng"):

```java
var naive = new NaiveNetworkMonitor();
boolean[] syncNotified = {false};
NetworkListener once = new NetworkListener() {
    public void onChange(boolean online) { naive.unsubscribe(this); }
};
naive.subscribe(once);
naive.subscribe(online -> syncNotified[0] = true);
naive.setOnline(true);
System.out.println("naive, 2 listeners: no exception, sync notified = " + syncNotified[0]);
// thêm một listener thứ ba vào cùng kịch bản thì ra ConcurrentModificationException
```

```
naive, 2 listeners: no exception, sync notified = false
naive, 3 listeners: ConcurrentModificationException
```

Một listener ném exception: exception đi ngược lên vòng for và `setOnline`, nên sync manager đứng sau không bao giờ biết mạng đã đổi.

```
naive: sync manager never notified (banner widget crashed)
```

Quên huỷ đăng ký (mỗi màn hình đăng ký khi mở, không gỡ khi đóng):

```java
var naive3 = new NaiveNetworkMonitor();
for (int screen = 0; screen < 1_000; screen++) {
    byte[] screenState = new byte[10_000];       // bị lambda giữ lại
    naive3.subscribe(online -> { if (screenState.length < 0) System.out.println(); });
}
```

```
naive: listeners still referenced after closing 1000 screens = 1000
```
::::

:::pitfall[Listener tự huỷ đăng ký trong lúc notify làm ArrayList bỏ sót listener kế tiếp hoặc ném CME]{level=mid}
Publisher duyệt `ArrayList` bằng for-each, một listener gọi `unsubscribe`. Với hai listener: xoá phần tử 0 làm size thành 1, iterator đã ở vị trí 1 nên `hasNext()` trả false, vòng lặp kết thúc **im lặng**. Với ba listener trở lên: `next()` thấy list bị sửa và ném `ConcurrentModificationException`.

Trường hợp im lặng nguy hiểm hơn. Sửa: duyệt trên một snapshot (bản sao), gọn nhất là `CopyOnWriteArrayList`: rẻ khi đọc nhiều, ghi ít, đúng với danh sách listener.
:::

:::pitfall[Lapsed listener: quên unsubscribe là memory leak]{level=mid}
Publisher sống lâu (singleton, bean) giữ tham chiếu mạnh tới mọi listener. Listener (lambda, inner class) lại giữ object bao ngoài: màn hình, request, cả một object graph. Không ai `unsubscribe` thì GC không thu được, và mỗi lần notify còn gọi vào object "đã chết".

Sửa: `subscribe` trả về handle `AutoCloseable`, gắn việc gỡ vào vòng đời (`try-with-resources`, `@PreDestroy`, `onDestroy`). `WeakReference` chỉ là lưới an toàn: lambda không ai khác giữ bị thu ngay, dễ thành bug ngược lại.
:::

**Thứ tự và thread.** Với `ArrayList`, thứ tự notify là thứ tự đăng ký, mà thứ tự đăng ký phụ thuộc thứ tự khởi tạo, nên đừng dựa vào nó. Repo không nói hai vấn đề còn lại: listener chậm chặn luôn thread gọi `setOnline`, và state không an toàn khi mạng được báo từ thread khác.

## 4. Publisher cứng cáp hơn

**Ý chính:** duyệt trên snapshot, bắt lỗi từng listener, trả handle để huỷ đăng ký, và đăng ký từ bên ngoài chứ không trong constructor.

```java
static final class NetworkMonitor {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    private volatile boolean online;

    /** Trả về handle; close() là huỷ đăng ký. */
    AutoCloseable subscribe(NetworkListener l) {
        listeners.add(l);
        l.onChange(online);                          // người đến sau nhận luôn trạng thái hiện tại
        return () -> listeners.remove(l);
    }

    synchronized void setOnline(boolean value) {
        if (online == value) return;
        online = value;
        for (NetworkListener l : listeners) {        // duyệt trên snapshot
            try {
                l.onChange(value);
            } catch (RuntimeException e) {           // một listener lỗi không được làm đói các listener khác
                System.out.println("  listener failed: " + e.getMessage());
            }
        }
    }
}
```

Chạy lại ba kịch bản (1000 màn hình giờ dùng `try-with-resources`): sync manager vẫn được notify, chỉ còn 2 listener.

```
hardened: going online
  listener failed: banner widget crashed
  sync sees online=true
hardened: listeners left = 2
hardened: listeners after 1000 screens = 2
```

Thêm một chi tiết trong repo: `DataSyncManager` gọi `networkManager.subscribe(this)` **trong constructor của nó**. Object chưa khởi tạo xong; publisher notify ngay (hoặc từ thread khác) thì listener chạy trên một object dở dang.

::::deep[Cảnh báo this-escape của javac 21]
:::til[JDK 21 có cảnh báo this-escape cho constructor để lộ this]{level=mid}
Từ JDK 21, `javac -Xlint:this-escape` cảnh báo khi constructor của một class public có thể bị kế thừa truyền `this` ra ngoài trước khi khởi tạo xong, đúng tình huống `subscribe(this)`. Mình thử với class đăng ký chính nó rồi mới gán field: javac báo `[this-escape] possible 'this' escape before subclass is fully initialized`. Sửa: đăng ký từ bên ngoài sau khi tạo xong (factory method `create()` hoặc nơi lắp ráp), hoặc `@PostConstruct` trong Spring.
:::
::::

## 5. Observer trong Spring: event, transaction và message broker

**Ý chính:** trong Spring, `ApplicationEventPublisher` là publisher, `@EventListener` là subscriber, container lo đăng ký. Câu hỏi thật là listener chạy trong transaction hay sau commit, và khi nào phải ra khỏi JVM bằng broker + outbox.

Ví dụ phát event khi đặt phòng thành công (code Spring, không chạy trong bài):

```java
public record BookingCreated(long bookingId, long homestayId, String requestId) {}

@Service
@RequiredArgsConstructor
public class BookingService {
    private final ApplicationEventPublisher events;
    private final BookingRepository bookings;

    @Transactional
    public Booking book(BookingRequest request) {
        Booking booking = bookings.save(/* ... */);
        events.publishEvent(new BookingCreated(booking.getId(), booking.getHomestayId(), request.requestId()));
        return booking;
    }
}

@Component
class BookingEmailListener {
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void onBooked(BookingCreated event) {
        // chỉ chạy nếu transaction đặt phòng đã commit
    }
}
```

- `@EventListener` mặc định chạy **đồng bộ, cùng thread, cùng transaction**. Listener ném lỗi thì transaction của `book` rollback: tốt cho kiểm tra bắt buộc, tệ nếu email lỗi làm mất booking.
- `@Order` quyết định thứ tự giữa các listener cùng event; không khai báo thì đừng dựa vào thứ tự.
- `@TransactionalEventListener(phase = AFTER_COMMIT)` chỉ chạy khi commit thành công. Thêm `@Async` nếu không muốn request chờ listener.

:::tradeoff[Listener chạy trong transaction hay sau commit]{level=senior}
- **`@EventListener` (trong transaction)**: thấy dữ liệu chưa commit, tham gia cùng transaction, hợp với việc **phải** thành công cùng nghiệp vụ (audit, bảng tổng hợp cùng DB). Giá: listener chậm làm giữ lock lâu hơn, listener lỗi rollback cả booking.
- **`@TransactionalEventListener(AFTER_COMMIT)`**: chỉ chạy khi dữ liệu chắc chắn tồn tại, lỗi listener không ảnh hưởng booking. Giá: không bền (app chết lúc đó là mất việc), muốn ghi DB phải mở transaction mới.

Quy tắc: việc gắn với tính đúng của dữ liệu thì làm trong transaction; việc "báo cho bên ngoài" (email, cache, Kafka) thì làm sau commit, và nếu không được mất thì qua outbox.
:::

**Dual write** (ghi vào hai hệ thống không chung transaction) là lỗi của luồng đặt phòng v2 trong repo: nó phát Kafka trong hook `postProcess`, tức **bên trong** transaction. Commit lỗi thì event đã ra ngoài cho booking không tồn tại; phát sau commit thì crash ở giữa làm mất event. Lời giải là **transactional outbox**: ghi event vào bảng `outbox` trong cùng transaction, tiến trình khác đọc và đẩy lên broker (xem [Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan) và [Message broker và cách chọn](/posts/message-broker-va-cach-chon)).

::::deep[AFTER_COMMIT: mất việc khi crash và ghi DB trong listener]
:::pitfall[Listener AFTER_COMMIT không bền: app chết sau commit là mất việc cần làm]{level=senior}
Listener AFTER_COMMIT chạy trong bộ nhớ, sau khi DB đã commit. Process chết, bị deploy đè hay listener ném lỗi đúng lúc đó thì việc của nó (email, đẩy Kafka) mất, không dấu vết để chạy lại.

Transaction cũ cũng đã kết thúc, nên muốn ghi DB phải mở transaction mới (`@Transactional(propagation = REQUIRES_NEW)`; từ Spring 6.1, `@Transactional` thường trên listener này bị từ chối lúc khởi động). Việc mất được thì dùng AFTER_COMMIT; việc không được mất thì dùng outbox.
:::
::::

:::tradeoff[Observer tự viết, Spring event hay message broker]{level=senior}
- **Observer tự viết**: object graph nhỏ (UI, SDK, thư viện), không cần framework; tự lo thread-safety, lỗi, vòng đời.
- **Spring `ApplicationEvent`**: tách module trong cùng service (đặt phòng không cần biết module email). Đồng bộ mặc định, gắn được với transaction, nhưng chỉ sống trong một JVM, không bền, không retry.
- **Message broker (Kafka, RabbitMQ) + outbox**: subscriber ở service khác, cần bền, retry, nhiều consumer độc lập, hoặc chịu tải. Đổi lại: hạ tầng, độ trễ, at-least-once (có thể giao trùng) nên consumer phải idempotent, khó debug hơn.

Quy tắc: event trong process để tách code, broker để tách hệ thống. Đừng dùng Kafka để hai class trong cùng service nói chuyện với nhau.
:::

Trong DDD, chúng gọi là **domain event** (`BookingConfirmed`, `SeatsReleased`): aggregate ghi nhận, application service publish sau khi lưu, bounded context khác lắng nghe; xem [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

## Bài tập

### Bài 1: Notify bất đồng bộ nhưng giữ thứ tự

Đề: `NetworkMonitor` ở mục 4 notify đồng bộ, nên một listener chậm chặn luôn thread báo trạng thái mạng. Sửa để publisher trả về ngay, nhưng mọi listener vẫn nhận các thay đổi **đúng thứ tự** đã xảy ra, và tắt app thì các event đang chờ được giao hết.

::::deep[Lời giải Bài 1: executor một thread làm hàng đợi FIFO]
```java
static final class AsyncNetworkMonitor implements AutoCloseable {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    // một thread duy nhất = event được giao theo đúng thứ tự publish
    private final ExecutorService delivery = Executors.newSingleThreadExecutor(
            Thread.ofPlatform().name("network-events").daemon().factory());
    private boolean online;

    AutoCloseable subscribe(NetworkListener l) {
        listeners.add(l);
        return () -> listeners.remove(l);
    }

    synchronized void setOnline(boolean value) {
        if (online == value) return;
        online = value;
        delivery.execute(() -> {
            for (NetworkListener l : listeners) {
                try { l.onChange(value); }
                catch (RuntimeException e) { System.out.println("listener failed: " + e.getMessage()); }
            }
        });
    }

    @Override public void close() throws InterruptedException {
        delivery.shutdown();                                     // cho các event đã xếp hàng chạy hết
        if (!delivery.awaitTermination(5, TimeUnit.SECONDS)) delivery.shutdownNow();
    }
}
```

Một listener ngủ 50 ms mỗi lần, publisher đổi trạng thái 6 lần liên tiếp:

```
publisher returned after 0 ms
[sync:true, banner:true, sync:false, banner:false, sync:true, banner:true, sync:false, banner:false, sync:true, banner:true, sync:false, banner:false]
```

- Thread pool nhiều thread nhanh hơn nhưng mất thứ tự ("offline" có thể đến trước "online" xảy ra trước nó). Executor một thread là một hàng đợi FIFO.
- Hàng đợi của `newSingleThreadExecutor` không giới hạn, nên listener quá chậm làm nó phình ra. Với trạng thái kiểu "mạng có/không" chỉ giá trị mới nhất có nghĩa, có thể gộp (coalesce) các thay đổi chưa giao thay vì giao từng cái.
::::

## Ghi nhớ

- Giải thích được vì sao listener tự huỷ đăng ký với hai listener thì bỏ sót im lặng, còn ba listener thì ném CME.
- Kể được bốn cách publisher ngây thơ vỡ và cách sửa từng cái.
- Biết khi nào dùng `@EventListener`, khi nào `@TransactionalEventListener(AFTER_COMMIT)`, và vì sao cái sau không bền.
- Giải thích được dual write và vì sao outbox giải quyết nó.
- Biết cách notify bất đồng bộ mà vẫn giữ thứ tự.

## Câu hỏi phỏng vấn

### Junior

:::interview[Observer pattern giải quyết vấn đề gì?]{level=junior}
**Cho một object báo cho nhiều object khác khi trạng thái đổi, mà không phụ thuộc vào từng object đó.**

Publisher giữ danh sách subscriber qua một interface và gọi lần lượt; ai quan tâm thì tự đăng ký. Thêm subscriber mới không phải sửa publisher.
:::

### Mid

:::interview[Viết publisher cho Observer, bạn chú ý những gì?]{level=mid}
**Snapshot khi duyệt, cô lập lỗi từng listener, huỷ đăng ký gắn với vòng đời, và không đăng ký `this` trong constructor.**

- Duyệt trên snapshot (`CopyOnWriteArrayList`) để listener tự huỷ đăng ký không gây lỗi.
- Bắt exception từng listener để một listener lỗi không chặn các listener khác.
- Trả handle huỷ đăng ký, gắn vào vòng đời để tránh leak.
- Chỉ notify khi giá trị đổi; không dựa vào thứ tự; cân nhắc notify bất đồng bộ nếu listener có thể chậm.
:::

:::interview[@EventListener và @TransactionalEventListener khác nhau thế nào?]{level=mid}
**`@EventListener` chạy ngay khi publish, cùng thread và cùng transaction; `@TransactionalEventListener` hoãn tới một pha của transaction, mặc định `AFTER_COMMIT`.**

Exception của `@EventListener` làm method publish thất bại. `@TransactionalEventListener` chỉ chạy khi commit thành công, hợp với gửi email, xoá cache. Nó không bền: app chết sau commit là mất việc của listener.
:::

:::interview[Vì sao không nên gọi subscribe(this) trong constructor?]{level=mid}
**Vì object chưa khởi tạo xong (this-escape): listener có thể chạy trên object có field còn `null`.**

Nếu publisher notify ngay, hoặc một thread khác notify, lớp con (nếu có) còn chưa chạy constructor của nó. Từ JDK 21, `javac -Xlint:this-escape` cảnh báo trường hợp này. Đăng ký từ bên ngoài sau khi tạo xong: factory method `create()`, code lắp ráp, hoặc `@PostConstruct`.
:::

### Senior

:::interview[Khi nào dùng Spring event, khi nào dùng Kafka cho cùng một nhu cầu "khi đặt phòng xong thì làm X"?]{level=senior}
**Spring event khi X trong cùng service và mất được hoặc làm lại được; Kafka qua outbox khi X ở service khác hoặc phải bền.**

Spring event hợp với xoá cache, ghi metric, mục tiêu là tách module. Kafka khi cần bền, retry, nhiều consumer độc lập hoặc chịu tải. Không publish Kafka trực tiếp trong transaction DB: dual write sẽ phát event cho booking đã rollback hoặc mất event khi crash sau commit.
:::

:::interview[Một Observer trong app gây memory leak. Bạn điều tra và sửa thế nào?]{level=senior}
**Lấy heap dump, tìm đường tham chiếu từ GC root tới object đáng lẽ đã chết (thường là list listener của một singleton), rồi gắn việc huỷ đăng ký vào vòng đời.**

- Heap dump bằng `jcmd <pid> GC.heap_dump`, mở bằng Eclipse MAT, xem dominator tree.
- Sửa: `subscribe` trả về handle để huỷ đăng ký, đóng theo vòng đời; thêm metric số listener để phát hiện sớm.
- `WeakReference` chỉ là lưới an toàn vì listener lambda có thể bị thu quá sớm.
:::

:::interview[Listener chậm làm publisher bị chặn. Bạn notify bất đồng bộ thế nào mà không mất thứ tự?]{level=senior}
**Giao event qua một executor một thread (hàng đợi FIFO); publisher chỉ đẩy việc vào hàng rồi trả về.**

- Thread pool nhiều thread nhanh hơn nhưng đảo thứ tự.
- Hàng đợi nên có giới hạn, hoặc gộp các thay đổi chưa giao khi chỉ giá trị mới nhất có nghĩa.
- Bắt lỗi listener trong task; khi tắt thì `shutdown` rồi `awaitTermination` để giao nốt.
- Cần thứ tự theo từng key thay vì toàn cục thì dùng một hàng cho mỗi key (giống partition của Kafka).
:::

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

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
