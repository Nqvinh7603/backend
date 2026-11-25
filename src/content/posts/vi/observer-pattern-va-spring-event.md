---
title: "Observer: từ danh sách listener đến Spring event và outbox"
description: "Refactor một lớp quản lý mạng gọi thẳng subscriber sang Observer, chạy thử bốn cách publisher hỏng (listener tự huỷ đăng ký, exception, leak, thread), viết một publisher cứng cáp hơn, rồi chuyển sang Spring: @EventListener, @TransactionalEventListener, và khi nào phải dùng message broker với outbox."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [observer-pattern, spring-events, transactional-event-listener, memory-leak, outbox-pattern]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · [2. Template Method và composition](/posts/template-method-va-composition) · **3. Observer và Spring event** · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

[Bài 1](/posts/design-pattern-qua-refactor) tách việc đồng bộ dữ liệu của app mobile thành các strategy, nhưng để lại câu hỏi: **ai** đổi strategy khi mạng chập chờn? Observer trả lời: object nắm trạng thái tự báo cho ai quan tâm. Bài này viết một publisher không hỏng, rồi chỉ ra khi nào dùng Spring event, khi nào cần broker với outbox.

:::summary
- Publisher chỉ biết interface listener, gọi khi trạng thái **thật sự đổi**; thêm subscriber không sửa publisher.
- Bản đơn giản hỏng bốn cách: tự huỷ đăng ký, ném lỗi, quên huỷ (leak), không thread-safe.
- Sửa: `CopyOnWriteArrayList`, try/catch từng listener, `subscribe` trả handle `AutoCloseable`, không `subscribe(this)` trong constructor.
- `@EventListener` chạy cùng transaction; `@TransactionalEventListener(AFTER_COMMIT)` chạy sau commit nhưng **không bền**.
- Event trong process để tách code, broker + outbox để tách hệ thống.
- Bẫy số 1: phát Kafka trong transaction DB là dual write; lời giải là transactional outbox.

**Hình dung:** publisher là tổng đài nhắn tin chỉ giữ danh bạ; ai không muốn nhận nữa phải tự huỷ, không thì tổng đài nhắn mãi.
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

## 1. v0: publisher gọi thẳng subscriber

**Ý chính:** lớp quản lý mạng giữ tham chiếu tới lớp đồng bộ và tự gắn strategy, nên mọi thứ dính chặt.

| Vấn đề của `NetworkManagerV0` (comment trong repo) | Nghĩa là |
| --- | --- |
| Coupling chặt | Phụ thuộc lớp đồng bộ và các class strategy |
| Logic thông báo viết cứng | "Mạng đổi thì làm gì" nằm ở publisher, không ở lớp quan tâm |
| Thêm subscriber phải sửa publisher | Banner offline, bộ upload ảnh đều phải sửa `NetworkManagerV0` |

## 2. v1: danh sách subscriber, notify khi có thay đổi

**Ý chính:** đảo chiều phụ thuộc: publisher chỉ biết `NetworkListener`, chỉ notify khi giá trị khác cũ.

Repo v1: `NetworkManager` có `subscribe`/`unsubscribe`; `DataSyncManager` đổi strategy trong `update`. Ưu: thêm subscriber không sửa publisher, quan hệ lập lúc chạy. Nhược: thứ tự gọi không như mong đợi.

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

Bản đơn giản mà nhiều người viết (gần với repo):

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

## 3. Bốn cách Observer hỏng, chạy thử

**Ý chính:** bốn kịch bản chạy thật, mỗi cái một kiểu hỏng.

| Kịch bản | Hậu quả |
| --- | --- |
| Listener tự huỷ đăng ký lúc được notify | Bỏ sót im lặng hoặc `ConcurrentModificationException` |
| Banner ném `IllegalStateException` | Sync manager không được notify |
| 1000 màn hình đăng ký, không gỡ | Còn 1000 listener: memory leak |
| Notify đồng bộ, nhiều thread | Listener chậm chặn publisher |

:::pitfall[Listener tự huỷ đăng ký trong lúc notify làm ArrayList bỏ sót listener kế tiếp hoặc ném CME]{level=mid}
Hai listener: xoá phần tử 0 làm size thành 1, iterator đã ở vị trí 1 nên `hasNext()` trả false, vòng lặp dừng **im lặng**. Ba listener: `next()` ném CME. Sửa: duyệt trên snapshot (`CopyOnWriteArrayList`).
:::

:::pitfall[Lapsed listener: quên unsubscribe là memory leak]{level=mid}
Publisher sống lâu giữ listener, listener (lambda, inner class) giữ object bao ngoài: GC không thu được. Sửa: `subscribe` trả handle `AutoCloseable`, gỡ theo vòng đời (`try-with-resources`, `@PreDestroy`, `onDestroy`).
:::

**Thứ tự và thread:** thứ tự notify phụ thuộc thứ tự khởi tạo, đừng dựa vào; listener chậm chặn luôn thread gọi `setOnline`.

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

**Kết quả đo và chi tiết.** Kịch bản 1: 2 listener thì listener sau **không được gọi**, 3 listener thì `ConcurrentModificationException`, tức bỏ sót im lặng hoặc vỡ vòng lặp. Kịch bản 2: bug UI làm hỏng đồng bộ dữ liệu; sync manager không bao giờ được notify. Kịch bản 4: notify đồng bộ, `ArrayList` và field `online` không thread-safe; state không an toàn khi mạng được báo từ thread khác. Thứ tự notify của `ArrayList` là thứ tự đăng ký. `WeakReference` chỉ là lưới an toàn: lambda không ai khác giữ bị thu ngay. Thêm: publisher duyệt `ArrayList` bằng for-each, một listener gọi `unsubscribe`; với 2 listener thì không lỗi gì. Trường hợp im lặng nguy hiểm hơn CME. Snapshot là một bản sao; `CopyOnWriteArrayList` (rẻ khi đọc nhiều, ghi ít) hợp với danh sách listener vì đọc nhiều, ghi ít. Listener ném lỗi ở kịch bản 2 là listener đầu (banner). Lapsed listener: publisher sống lâu là singleton hay bean; object bao ngoài có thể là màn hình, request, cả một object graph; không ai `unsubscribe` thì mỗi lần notify còn gọi vào object "đã chết". `WeakReference` dễ thành bug ngược lại. Kịch bản 3: không gỡ khi đóng màn hình. Repo không nói tới hai vấn đề listener chậm và thread.
::::

## 4. Publisher cứng cáp hơn

**Ý chính:** snapshot, bắt lỗi từng listener, trả handle để huỷ, đăng ký từ bên ngoài constructor.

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

Repo còn một lỗi: `DataSyncManager` gọi `networkManager.subscribe(this)` **trong constructor của nó**; notify ngay (hoặc từ thread khác) là listener chạy trên object dở dang.

::::deep[Cảnh báo this-escape của javac 21]
:::til[JDK 21 có cảnh báo this-escape cho constructor để lộ this]{level=mid}
Từ JDK 21, `javac -Xlint:this-escape` cảnh báo khi constructor của một class public có thể bị kế thừa truyền `this` ra ngoài trước khi khởi tạo xong, đúng tình huống `subscribe(this)`. Mình thử với class đăng ký chính nó rồi mới gán field: javac báo `[this-escape] possible 'this' escape before subclass is fully initialized`. Sửa: đăng ký từ bên ngoài sau khi tạo xong (factory method `create()` hoặc nơi lắp ráp), hoặc `@PostConstruct` trong Spring.
:::
::::

## 5. Observer trong Spring: event, transaction và message broker

**Ý chính:** `ApplicationEventPublisher` là publisher, `@EventListener` là subscriber; câu hỏi thật là chạy trong transaction hay sau commit.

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

:::tradeoff[Listener chạy trong transaction hay sau commit]{level=senior}
| | `@EventListener` | `@TransactionalEventListener(phase = AFTER_COMMIT)` |
| --- | --- | --- |
| Chạy | **Đồng bộ, cùng thread, cùng transaction** | Chỉ khi commit thành công |
| Hợp với | Việc **phải** thành công cùng nghiệp vụ (audit) | Báo ra ngoài: email, cache, Kafka |
| Giá | Listener lỗi rollback cả booking | Không bền; ghi DB phải mở transaction mới |

Không được mất thì qua outbox. Thứ tự giữa listener: chỉ tin `@Order`.
:::

**Dual write:** luồng đặt phòng v2 trong repo phát Kafka trong hook `postProcess`, **bên trong** transaction; commit lỗi là có event ma, phát sau commit thì crash làm mất event. Lời giải: **transactional outbox**, ghi event vào bảng `outbox` cùng transaction, tiến trình khác đẩy lên broker ([Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan), [Message broker và cách chọn](/posts/message-broker-va-cach-chon)).

:::tradeoff[Observer tự viết, Spring event hay message broker]{level=senior}
| Công cụ | Dùng khi | Giá |
| --- | --- | --- |
| Observer tự viết | UI, SDK, thư viện | Tự lo thread-safety, lỗi, vòng đời |
| Spring `ApplicationEvent` | Tách module trong một service | Một JVM, không bền, không retry |
| Broker (Kafka, RabbitMQ) + outbox | Service khác, cần bền, retry | Hạ tầng, độ trễ, consumer phải idempotent |

Đừng dùng Kafka để hai class trong cùng service nói chuyện.
:::

Trong DDD đó là **domain event** (`BookingConfirmed`, `SeatsReleased`): [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

::::deep[AFTER_COMMIT, broker và domain event]
:::pitfall[Listener AFTER_COMMIT không bền: app chết sau commit là mất việc cần làm]{level=senior}
Listener AFTER_COMMIT chạy trong bộ nhớ, sau khi DB đã commit. Process chết, bị deploy đè hay listener ném lỗi đúng lúc đó thì việc của nó (email, đẩy Kafka) mất, không dấu vết để chạy lại.

Transaction cũ cũng đã kết thúc, nên muốn ghi DB phải mở transaction mới (`@Transactional(propagation = REQUIRES_NEW)`; từ Spring 6.1, `@Transactional` thường trên listener này bị từ chối lúc khởi động). Việc mất được thì dùng AFTER_COMMIT; việc không được mất thì dùng outbox.
:::

- `@EventListener` mặc định chạy đồng bộ; listener lỗi thì transaction của `book` rollback. Thêm `@Async` vào listener AFTER_COMMIT nếu không muốn request chờ; `@Order` quyết định thứ tự giữa các listener cùng event, không khai báo thì đừng dựa vào thứ tự. Audit hay bảng tổng hợp cùng DB là việc hợp chạy trong transaction; AFTER_COMMIT chỉ chạy khi dữ liệu chắc chắn tồn tại, lỗi listener không ảnh hưởng booking.
- Quy tắc: việc gắn với tính đúng của dữ liệu làm trong transaction; việc "báo cho bên ngoài" làm sau commit.
- Dual write là ghi vào hai hệ thống không chung transaction. Commit lỗi thì event đã ra ngoài cho booking không tồn tại.
- `@EventListener` trong transaction thấy dữ liệu chưa commit và tham gia cùng transaction: tốt cho kiểm tra bắt buộc, tệ nếu email lỗi làm mất booking. Listener chậm làm giữ lock lâu hơn.
- AFTER_COMMIT không bền: app chết lúc đó là mất việc.
- Spring `ApplicationEvent` tách module kiểu "đặt phòng không cần biết module email"; đồng bộ mặc định, gắn được với transaction. Observer tự viết không cần framework.
- Observer tự viết hợp object graph nhỏ. Broker cũng hợp khi có nhiều consumer độc lập hoặc cần chịu tải. Quy tắc: event trong process để tách code, broker để tách hệ thống. At-least-once nghĩa là có thể giao trùng; broker còn khó debug hơn.
- Domain event: aggregate ghi nhận, application service publish sau khi lưu, bounded context khác lắng nghe.
::::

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

- [ ] Vì sao tự huỷ đăng ký: hai listener thì bỏ sót im lặng, ba listener thì ném CME.
- [ ] Bốn cách một publisher đơn giản hỏng và cách sửa từng cái.
- [ ] Không `subscribe(this)` trong constructor.
- [ ] Chọn `@EventListener` hay `@TransactionalEventListener(AFTER_COMMIT)`, và vì sao cái sau không bền.
- [ ] Dual write là gì, outbox giải quyết nó thế nào.
- [ ] Notify bất đồng bộ mà vẫn giữ thứ tự.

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
