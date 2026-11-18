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

[Bài 1](/posts/design-pattern-qua-refactor) tách việc đồng bộ dữ liệu của một app mobile thành các strategy (đẩy lên cloud khi có mạng, lưu trên máy khi mất mạng), nhưng để lại một câu hỏi: **ai** đổi strategy khi mạng chập chờn? Trong code mẫu, chính `main` của app phải tự kiểm tra mạng và gắn strategy mới, lặp lại sau mỗi lần trạng thái đổi. Observer là cách sửa: object nắm trạng thái thông báo cho những ai quan tâm.

Bài này đi từ code v0 của khoá học, chạy thử những cách một publisher đơn giản hỏng trong app thật, viết lại cho chắc, rồi chuyển sang cách Spring làm (event, transaction) và ranh giới với message broker. Code chạy được với JDK 21; phần Spring không chạy trong bài.

## 1. v0: publisher gọi thẳng subscriber

Trong repo mẫu, `NetworkManagerV0` biết trạng thái mạng và **giữ tham chiếu tới** `DataSyncManager`. Khi mạng đổi, nó tự tạo strategy phù hợp và gắn vào sync manager. Tác giả ghi ba vấn đề trong comment, mình diễn đạt lại:

1. **Coupling chặt**: lớp quản lý mạng phụ thuộc trực tiếp vào lớp đồng bộ, và cả các class strategy.
2. **Logic thông báo viết cứng**: "mạng đổi thì làm gì" nằm trong lớp quản lý mạng, không phải trong lớp quan tâm tới nó.
3. **Thêm subscriber phải sửa publisher**: muốn banner "bạn đang offline" hay bộ upload ảnh cũng phản ứng, phải sửa `NetworkManagerV0`.

## 2. v1: danh sách subscriber, notify khi có thay đổi

Observer đảo chiều phụ thuộc: publisher chỉ biết một interface `NetworkListener`, giữ một danh sách, và gọi lần lượt khi trạng thái **thật sự đổi**. Ai quan tâm thì tự đăng ký. Bản v1 của repo đi đúng hướng này: `NetworkManager` có `subscribe`/`unsubscribe`, `setStatus` chỉ notify khi giá trị khác cũ, và `DataSyncManager` implement interface subscriber rồi đổi strategy trong `update`. Repo ghi hai ưu điểm (thêm subscriber không sửa publisher; quan hệ được thiết lập lúc chạy) và một nhược điểm (thứ tự subscriber được gọi không như mong đợi).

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

Bản đơn giản nhất mà nhiều người viết (và gần với repo):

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

Nó chạy đúng trong demo. Nó sai theo bốn cách khi đi vào app thật, và mình chạy thử cả bốn.

## 3. Bốn cách Observer vỡ, chạy thử

**Listener tự huỷ đăng ký trong lúc được notify** (một listener "chỉ cần biết lần đầu có mạng"):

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

:::pitfall[Listener tự huỷ đăng ký trong lúc notify làm ArrayList bỏ sót listener kế tiếp hoặc ném CME]{level=mid}
Khi publisher duyệt `ArrayList` bằng for-each mà một listener gọi `unsubscribe`, có hai kết quả tuỳ số phần tử. Với hai listener: xoá phần tử 0 làm size thành 1, iterator đang ở vị trí 1 nên `hasNext()` trả false, vòng lặp kết thúc **im lặng** và listener thứ hai không bao giờ được gọi. Với ba listener trở lên: `next()` phát hiện list đã bị sửa và ném `ConcurrentModificationException`. Trường hợp im lặng nguy hiểm hơn. Sửa: duyệt trên một snapshot, cách gọn nhất là `CopyOnWriteArrayList` (rẻ khi đọc nhiều, ghi ít, đúng với danh sách listener).
:::

**Một listener ném exception:**

```
naive: sync manager never notified (banner widget crashed)
```

Listener đầu (widget banner) ném `IllegalStateException`, exception đi ngược lên vòng for và `setOnline`, nên sync manager đứng sau nó không bao giờ biết mạng đã đổi. Một bug ở phần UI vừa làm hỏng việc đồng bộ dữ liệu.

**Quên huỷ đăng ký** (mỗi màn hình đăng ký một listener khi mở, nhưng không gỡ khi đóng):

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

:::pitfall[Lapsed listener: quên unsubscribe là memory leak]{level=mid}
Publisher sống lâu (singleton, bean) giữ tham chiếu mạnh tới mọi listener, và listener (thường là lambda hay inner class) giữ tham chiếu tới object bao ngoài: màn hình, request, cả một object graph. Không ai gọi `unsubscribe` thì GC không thu được những thứ đó, và mỗi lần notify còn gọi vào các object "đã chết". Sửa: `subscribe` trả về một handle `AutoCloseable` để gỡ, gắn việc gỡ vào vòng đời (`try-with-resources`, `@PreDestroy`, `onDestroy`). `WeakReference` chỉ là lưới an toàn: listener lambda không ai khác giữ sẽ bị thu ngay, nên dễ thành bug ngược lại.
:::

**Thứ tự và thread.** Repo ghi đúng một nhược điểm: thứ tự notify không đảm bảo. Với `ArrayList` thì thứ tự là thứ tự đăng ký, nhưng thứ tự đăng ký phụ thuộc thứ tự khởi tạo, nên không ai nên dựa vào nó. Thêm hai vấn đề repo không nói: notify **đồng bộ** nên listener chậm chặn luôn publisher (và cả thread gọi `setOnline`), còn `ArrayList` và field `online` không thread-safe khi trạng thái mạng được báo từ một thread khác.

## 4. Publisher cứng cáp hơn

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

Chạy lại cả ba kịch bản (listener tự huỷ, listener ném lỗi, 1000 màn hình dùng `try-with-resources`):

```
hardened: going online
  listener failed: banner widget crashed
  sync sees online=true
hardened: listeners left = 2
hardened: listeners after 1000 screens = 2
```

Có một chi tiết trong repo đáng để ý thêm: `DataSyncManager` tự gọi `networkManager.subscribe(this)` **trong constructor của nó**. Lúc đó object chưa khởi tạo xong; nếu publisher notify ngay (hoặc từ thread khác), listener chạy trên một object dở dang.

:::til[JDK 21 có cảnh báo this-escape cho constructor để lộ this]{level=mid}
Từ JDK 21, `javac -Xlint:this-escape` cảnh báo khi constructor của một class public có thể bị kế thừa truyền `this` ra ngoài trước khi khởi tạo xong, đúng tình huống `subscribe(this)` trong constructor. Mình thử với một class đăng ký chính nó rồi mới gán field: javac báo `[this-escape] possible 'this' escape before subclass is fully initialized`. Cách sửa: đăng ký từ bên ngoài sau khi tạo xong (một factory method `create()` hoặc nơi lắp ráp), hoặc `@PostConstruct` trong Spring.
:::

## 5. Observer trong Spring: event, transaction và message broker

Trong Spring bạn hiếm khi tự viết publisher. `ApplicationEventPublisher` là publisher, `@EventListener` là subscriber, container lo việc đăng ký. Ví dụ phát event khi đặt phòng thành công (code Spring, không chạy trong bài):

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

Ba điều cần biết về event của Spring:

- `@EventListener` mặc định chạy **đồng bộ, cùng thread, trong cùng transaction** với người publish. Listener ném exception thì method `book` cũng nhận exception đó và transaction rollback. Đó có thể là điều bạn muốn (kiểm tra bắt buộc) hoặc không (gửi email lỗi mà mất booking).
- `@Order` quyết định thứ tự giữa các listener cùng event; không khai báo thì đừng dựa vào thứ tự.
- `@TransactionalEventListener(phase = AFTER_COMMIT)` chỉ chạy khi transaction commit thành công, nên không gửi email cho booking đã rollback. Thêm `@Async` nếu không muốn request phải chờ listener.

:::tradeoff[Listener chạy trong transaction hay sau commit]{level=senior}
- **`@EventListener` (trong transaction)**: listener thấy dữ liệu chưa commit và tham gia cùng transaction, nên hợp với việc **phải** thành công cùng nghiệp vụ (ghi audit, cập nhật bảng tổng hợp cùng DB). Giá phải trả: listener chậm làm transaction giữ lock lâu hơn, listener lỗi làm rollback cả booking.
- **`@TransactionalEventListener(AFTER_COMMIT)`**: chỉ chạy khi dữ liệu đã chắc chắn tồn tại, lỗi của listener không ảnh hưởng booking. Giá phải trả: không bền (app chết lúc đó là mất việc), và muốn ghi DB phải mở transaction mới.
Quy tắc: việc gắn liền với tính đúng của dữ liệu thì làm trong transaction; việc "báo cho bên ngoài" (email, cache, Kafka) thì làm sau commit, và nếu không được mất thì qua outbox.
:::

Bản v2 của luồng đặt phòng trong repo phát event Kafka trong hook `postProcess`, tức là **bên trong** transaction. Nếu commit thất bại sau đó, event đã ra ngoài cho một booking không tồn tại; nếu đổi sang phát sau commit thì app chết đúng lúc giữa commit và phát sẽ làm mất event. Đây là bài toán dual write, lời giải chuẩn là transactional outbox: ghi event vào bảng `outbox` trong cùng transaction, một tiến trình khác đọc và đẩy lên broker (xem [Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan) và [Message broker và cách chọn](/posts/message-broker-va-cach-chon)).

:::pitfall[Listener AFTER_COMMIT không bền: app chết sau commit là mất việc cần làm]{level=senior}
`@TransactionalEventListener(phase = AFTER_COMMIT)` chạy trong bộ nhớ, sau khi DB đã commit. Nếu process chết, bị deploy đè hay listener ném lỗi đúng lúc đó, việc của listener (gửi email, đẩy Kafka) mất mà không có dấu vết để chạy lại. Ngoài ra transaction cũ đã kết thúc, nên muốn ghi DB trong listener phải mở transaction mới (`@Transactional(propagation = REQUIRES_NEW)`; từ Spring 6.1, khai báo `@Transactional` thường trên listener này bị từ chối lúc khởi động). Việc mất được thì dùng AFTER_COMMIT; việc không được mất thì dùng outbox.
:::

:::tradeoff[Observer tự viết, Spring event hay message broker]{level=senior}
- **Observer tự viết**: trong một object graph nhỏ (UI, SDK, thư viện), không phụ thuộc framework. Bạn tự lo thread-safety, lỗi và vòng đời listener.
- **Spring `ApplicationEvent`**: tách module trong cùng một service (đặt phòng không cần biết module email). Đồng bộ mặc định, gắn được với transaction, nhưng chỉ sống trong một JVM, không bền, không retry.
- **Message broker (Kafka, RabbitMQ) + outbox**: khi subscriber ở service khác, cần bền, retry, nhiều consumer độc lập, hoặc chịu tải. Đổi lại: hạ tầng, độ trễ, at-least-once nên consumer phải idempotent, khó debug hơn.
Quy tắc: event trong process để tách code, broker để tách hệ thống. Đừng dùng Kafka để hai class trong cùng một service nói chuyện với nhau.
:::

Trong DDD, các event này có tên riêng là **domain event** (`BookingConfirmed`, `SeatsReleased`): aggregate ghi nhận, application service publish sau khi lưu, và các bounded context khác lắng nghe để cập nhật model của mình; xem [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

## Bài tập

### Bài 1: Notify bất đồng bộ nhưng giữ thứ tự

Đề: `NetworkMonitor` ở mục 4 notify đồng bộ, nên một listener chậm chặn luôn thread báo trạng thái mạng. Sửa để publisher trả về ngay, nhưng mọi listener vẫn nhận các thay đổi **đúng thứ tự** đã xảy ra, và tắt app thì các event đang chờ được giao hết.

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

Giải thích: dùng một thread pool nhiều thread sẽ nhanh hơn nhưng mất thứ tự (thay đổi "offline" có thể đến trước "online" đã xảy ra trước nó). Executor một thread là một hàng đợi FIFO. Senior sẽ nghĩ thêm: hàng đợi của `newSingleThreadExecutor` không giới hạn, nên listener quá chậm làm hàng đợi phình ra; với trạng thái kiểu "mạng có/không" chỉ giá trị mới nhất có nghĩa, có thể gộp (coalesce) các thay đổi chưa giao thay vì giao từng cái.

## Câu hỏi phỏng vấn

### Junior

:::interview[Observer pattern giải quyết vấn đề gì?]{level=junior}
Một object (publisher) cần báo cho nhiều object khác khi trạng thái của nó đổi, mà không phụ thuộc vào từng object đó. Publisher giữ danh sách subscriber qua một interface và gọi lần lượt; ai quan tâm thì tự đăng ký. Thêm subscriber mới không phải sửa publisher.
:::

### Mid

:::interview[Viết publisher cho Observer, bạn chú ý những gì?]{level=mid}
Duyệt trên snapshot (`CopyOnWriteArrayList`) để listener tự huỷ đăng ký không gây lỗi; bắt exception từng listener để một listener lỗi không chặn các listener khác; trả về handle để huỷ đăng ký và gắn vào vòng đời để tránh leak; chỉ notify khi giá trị đổi; không dựa vào thứ tự; cân nhắc notify bất đồng bộ nếu listener có thể chậm; không đăng ký `this` trong constructor.
:::

:::interview[@EventListener và @TransactionalEventListener khác nhau thế nào?]{level=mid}
`@EventListener` chạy ngay khi publish, đồng bộ, cùng thread và cùng transaction; exception của listener làm method publish thất bại. `@TransactionalEventListener` hoãn tới một pha của transaction, mặc định `AFTER_COMMIT`, nên chỉ chạy khi commit thành công; hợp với gửi email, xoá cache. Nó không bền: app chết sau commit là mất việc của listener.
:::

:::interview[Vì sao không nên gọi subscribe(this) trong constructor?]{level=mid}
Lúc đó object chưa khởi tạo xong (this-escape): nếu publisher notify ngay, hoặc một thread khác notify, listener chạy trên object có field còn `null`, và lớp con (nếu có) còn chưa chạy constructor của nó. Từ JDK 21, `javac -Xlint:this-escape` cảnh báo trường hợp này. Đăng ký từ bên ngoài sau khi tạo xong: factory method `create()`, code lắp ráp, hoặc `@PostConstruct`.
:::

### Senior

:::interview[Khi nào dùng Spring event, khi nào dùng Kafka cho cùng một nhu cầu "khi đặt phòng xong thì làm X"?]{level=senior}
Spring event khi X nằm trong cùng service và mất được hoặc làm lại được (xoá cache, ghi metric), mục tiêu là tách module. Kafka (qua outbox) khi X ở service khác, phải bền, cần retry, nhiều consumer độc lập hoặc chịu tải. Không publish Kafka trực tiếp trong transaction DB: dual write sẽ phát event cho booking đã rollback hoặc mất event khi crash sau commit.
:::

:::interview[Một Observer trong app gây memory leak. Bạn điều tra và sửa thế nào?]{level=senior}
Lấy heap dump (`jcmd <pid> GC.heap_dump`), mở bằng Eclipse MAT, xem dominator tree và đường tham chiếu từ GC root tới các object đáng lẽ đã chết; thường thấy chúng bị giữ bởi list listener của một singleton. Sửa: `subscribe` trả về handle để huỷ đăng ký, gắn việc gỡ vào vòng đời; thêm metric số listener để phát hiện sớm. `WeakReference` chỉ là lưới an toàn vì listener lambda có thể bị thu quá sớm.
:::

:::interview[Listener chậm làm publisher bị chặn. Bạn notify bất đồng bộ thế nào mà không mất thứ tự?]{level=senior}
Giao event qua một executor **một thread** (hàng đợi FIFO), publisher chỉ đẩy việc vào hàng rồi trả về. Thread pool nhiều thread nhanh hơn nhưng làm đảo thứ tự. Cần chú ý: hàng đợi nên có giới hạn hoặc gộp các thay đổi chưa giao khi chỉ giá trị mới nhất có nghĩa; lỗi của listener phải được bắt trong task; khi tắt thì `shutdown` rồi `awaitTermination` để giao nốt. Nếu cần thứ tự theo từng key thay vì toàn cục, dùng một hàng cho mỗi key (giống partition của Kafka).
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
