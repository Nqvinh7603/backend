---
title: "Code review: giải quyết bất đồng và hai buổi review mẫu trên code thật"
description: "Khi reviewer và tác giả không đồng ý: các bước từ lắng nghe, xác lập bối cảnh, đo bằng PoC đến leo thang và disagree-and-commit, qua case study chờ kiểm tra gian lận 5 phút. Sau đó là hai buổi review mẫu viết thành comment có nhãn: luồng đặt phòng Spring Boot và distributed lock bằng Redis."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, disagree-and-commit, adr, timeout, spring-boot]
---

> Cụm bài **Code review**: [1. Mục tiêu, quy trình và cách viết comment](/posts/code-review-hieu-qua) · **2. Giải quyết bất đồng và review mẫu**

[Bài 1](/posts/code-review-hieu-qua) nói về mục tiêu, checklist, quy trình và cách viết comment có nhãn (TODO chặn merge; NIT, OPTIONAL, FYI không chặn). Bài này đi vào hai phần khó hơn: làm gì khi reviewer và tác giả không đồng ý, và review thật trông như thế nào. Hai buổi review mẫu dùng code đi kèm khoá học (luồng đặt phòng homestay viết bằng Spring Boot 3 và một distributed lock bằng Redis), viết đúng cách mình muốn comment xuất hiện trên một merge request.

Bài liên quan: [ADR và quality requirement](/posts/adr-va-quality-requirement) cho phần ghi lại quyết định.

## 1. Giải quyết bất đồng

Bất đồng trong review là bình thường; vấn đề là xử lý nó thế nào. Các bước khoá học đưa ra, mình bổ sung thêm cách làm cụ thể:

1. **Nghe cả hai phía.** Mỗi bên tóm tắt lập luận của bên kia cho đến khi bên kia đồng ý "đúng, đó là ý mình".
2. **Phân tích ưu nhược** của từng phương án, viết ra, không chỉ nói.
3. **Xác lập bối cảnh**: lúc này team đang ưu tiên thuộc tính nào (đúng hạn, độ tin cậy, chi phí, dễ bảo trì)? Cùng một lựa chọn có thể đúng ở dự án này và sai ở dự án khác.
4. **Chọn phương án hợp bối cảnh**, không phải phương án "đẹp nhất".
5. **Làm PoC hoặc đo** khi tranh luận xoay quanh một giả định kiểm chứng được (hiệu năng, độ phức tạp).
6. **Đưa ra cả nhóm**, rồi leo thang nếu cần: tech lead hoặc solution architect, sau đó head of engineering.
7. **Disagree and commit**: khi đã quyết, người không đồng ý vẫn làm theo hết sức, và quyết định được ghi lại thành [ADR](/posts/adr-va-quality-requirement) cùng lý do và điều kiện để xem lại.

Một quy tắc thực dụng: sau **hai vòng** comment qua lại cùng một điểm, chuyển sang nói chuyện trực tiếp 15 phút, rồi ghi kết luận lại vào MR cho người đọc sau.

### Case study: chờ kết quả kiểm tra gian lận đến 5 phút

Một PR trong dịch vụ ví điện tử thêm endpoint thanh toán đồng bộ: service gửi một command lên Kafka cho dịch vụ chống gian lận, rồi chờ kết quả bằng cách hỏi Redis lặp lại (ngủ giữa các lần, thời gian chờ tăng dần) cho tới khi có kết quả hoặc hết thời gian. Thời gian chờ tối đa lấy từ cấu hình timeout của **Redis**, đang đặt 300.000 ms.

- **Reviewer** (TODO): một request có thể giữ thread của Tomcat tới 5 phút.
- **Tác giả**: dịch vụ chống gian lận đôi khi chậm, và nghiệp vụ cần câu trả lời trước khi trả kết quả cho khách.

Đi theo các bước:

- **Bối cảnh**: endpoint này nằm trên luồng thanh toán của người dùng, mục tiêu p99 dưới 2 giây; ưu tiên hiện tại là "không bao giờ duyệt giao dịch gian lận" hơn là "luôn trả lời nhanh".
- **Đo thay vì tranh luận**: theo định luật Little, số thread bận = tốc độ request × thời gian giữ thread. Tomcat mặc định có 200 worker thread; nếu dịch vụ chống gian lận chậm và mỗi request chờ 5 giây, chỉ cần 40 request/giây là dùng hết 200 thread, và mọi endpoint khác của service (kể cả health check) bắt đầu timeout. Chờ 5 phút thì chưa tới một request mỗi giây đã đủ làm điều đó. Một bài load test ngắn trên staging cho thấy đúng hiện tượng này.
- **Phương án**: (a) timeout nghiệp vụ riêng 2–3 giây, hết giờ thì trả trạng thái `PENDING_REVIEW` (fail-closed: không duyệt khi chưa chắc); (b) đổi API thành bất đồng bộ: trả `202 Accepted` kèm id, client hỏi trạng thái hoặc nhận webhook; (c) dùng `ReplyingKafkaTemplate` của Spring thay vì tự hỏi Redis; (d) gọi thẳng HTTP sang dịch vụ chống gian lận nếu thật sự cần đồng bộ.
- **Quyết định**: (a) ngay trong PR này, (b) là việc tiếp theo; ghi một ADR "Timeout của kiểm tra gian lận và hành vi khi hết giờ" gồm con số, lý do fail-closed, và điều kiện xem lại (ví dụ khi p99 của dịch vụ chống gian lận dưới 300 ms).

:::tradeoff[Hết thời gian chờ kiểm tra gian lận: fail-open hay fail-closed]{level=senior}
- **Fail-open** (hết giờ thì coi như hợp lệ, duyệt giao dịch): khách không bị chặn khi dịch vụ phụ chậm, doanh thu không mất. Đổi lại, kẻ gian chỉ cần làm dịch vụ chống gian lận chậm đi (hoặc chờ lúc nó quá tải) là qua được kiểm tra.
- **Fail-closed** (hết giờ thì chưa duyệt, chuyển `PENDING_REVIEW` hoặc từ chối): an toàn về tiền, nhưng khách thật bị chờ hoặc bị từ chối oan khi dịch vụ chậm, nên cần một luồng xử lý tiếp (duyệt bất đồng bộ khi kết quả đến, hay người kiểm tra).
Giao dịch tài chính thường chọn fail-closed; tính năng phụ (gợi ý, cá nhân hoá) thường fail-open. Quan trọng nhất là quyết định có chủ ý và ghi lại, không để code mặc định trả `null` rồi caller tự hiểu.
:::

:::pitfall[Timeout nghiệp vụ lấy từ timeout của hạ tầng]{level=senior}
Dùng `spring.redis.timeout` (thời gian chờ một lệnh Redis) làm thời gian chờ kết quả nghiệp vụ là trộn hai khái niệm khác nhau: một cái bảo vệ kết nối, một cái là cam kết với người dùng. Ai đó tăng timeout Redis vì mạng chập chờn sẽ vô tình làm request thanh toán giữ thread lâu hơn hàng trăm lần. Mỗi lời gọi chờ đợi cần một timeout nghiệp vụ riêng, đặt theo SLA của endpoint, có tên rõ (`payment.fraud-check.timeout=2s`), và hành vi khi hết giờ (fail-open hay fail-closed) phải được quyết định và ghi lại, không để mặc định là `null`.
:::

## 2. Review mẫu 1: luồng đặt phòng v2

Code của dự án đặt homestay mẫu (Spring Boot 3, PostgreSQL), phiên bản dùng Template Method (phân tích pattern ở [bài Template Method và composition](/posts/template-method-va-composition)). Mình chỉ trích những dòng cần cho comment.

```java
// BookingV2Controller
@RestController
@RequiredArgsConstructor
public class BookingV2Controller {
    private BookingFactory bookingFactory;
```

```java
// BookingFactory
@Service
@RequiredArgsConstructor
public class BookingFactory {   // Abstract Factory
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
    private ApartmentBookingService apartmentBookingService;
```

```java
// BaseBookingService
private BookingRepository bookingRepository;
private HomestayAvailabilityRepository availabilityRepository;
// ...
@SneakyThrows
@Transactional                       // jakarta.transaction.Transactional
public BookingResponse execute(BookingRequest request) {
    // validate, lock nights, price, save
    sendNotifications(booking);
    postProcess(booking);            // ApartmentBookingService: produce event to Kafka
```

```java
// validateRequest
final var currentDate = LocalDate.now();
if (checkinDate.isBefore(currentDate) || checkinDate.isAfter(checkoutDate)) { ... }
```

```java
// HomestayAvailabilityRepository
@Query("""
    SELECT new HomestayAvailability(ha.homestayId, ha.date, ha.price, ha.status)
    FROM HomestayAvailability ha
    WHERE ha.homestayId = :homestayId AND ha.status = :status
    AND ha.date BETWEEN :checkinDate AND :checkoutDate
    """)
@Lock(LockModeType.PESSIMISTIC_WRITE)
List<HomestayAvailability> findAndLockHomestayAvailability(...);
```

Cộng thêm: bảng `booking` có cột `request_id text not null` nhưng **không** có ràng buộc UNIQUE; `DiscountService` trả về số tiền giảm âm (`subtotal × -0.05`); `PricingService` có hai overload `calculate` giống hệt nhau, một bản nhận `homestay` nhưng không dùng.

Các comment, theo thứ tự mức độ:

1. **TODO** (`BookingV2Controller`, `BookingFactory`, `BaseBookingService`): các field dependency không `final`, nên `@RequiredArgsConstructor` không đưa chúng vào constructor (mình kiểm tra với Lombok 1.18.42: class không có field `final` nào nhận constructor rỗng). Spring không inject, app vẫn khởi động, request đầu tiên vào `/api/v2/bookings` gặp NPE ở `bookingFactory.build`. Đề nghị `private final` cho mọi dependency, thêm một test `@SpringBootTest` gọi endpoint này, và luật ArchUnit ở [bài 1, mục 6](/posts/code-review-hieu-qua).
2. **TODO** (schema `booking.request_id`): không có UNIQUE nên client retry (mạng chập, người dùng bấm hai lần) tạo hai booking. Đề nghị `UNIQUE (request_id)` (tạo index `CONCURRENTLY` trên bảng đang chạy) và khi gặp trùng thì trả về booking đã có. Chi tiết ở [Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan).
3. **TODO** (`execute`, `postProcess`): gửi email và phát event Kafka **bên trong** transaction. Commit thất bại sau đó thì khách đã nhận email cho booking không tồn tại; đổi sang gửi sau commit thì crash giữa chừng làm mất event. Đề nghị outbox cho Kafka, `@TransactionalEventListener(AFTER_COMMIT)` cho email (xem [Observer và Spring event](/posts/observer-pattern-va-spring-event)).
4. **TODO** (`@SneakyThrows` + `jakarta.transaction.Transactional`): mặc định chỉ rollback với unchecked exception; checked exception ném lén qua `@SneakyThrows` làm transaction **commit** dù method thất bại. Đề nghị bỏ `@SneakyThrows`, hoặc `rollbackOn = Exception.class`.
5. **TODO** (query khoá đêm): thiếu `ORDER BY ha.date`. Hai booking chồng một phần khoảng ngày có thể khoá các dòng theo thứ tự khác nhau và deadlock; Postgres sẽ huỷ một bên với lỗi `deadlock detected`, người dùng thấy lỗi 500. Thêm `ORDER BY` để mọi transaction khoá theo cùng thứ tự (xem [Transaction, isolation level và locking](/posts/transaction-isolation-locking)).
6. **QUESTION** (cùng query): `SELECT new HomestayAvailability(...)` là constructor expression, kết quả là object mới chứ không phải entity được persistence context quản lý. Vậy `saveAll(aDays)` sẽ `merge` từng dòng (thêm một SELECT mỗi đêm), và mình chưa chắc Hibernate có gắn `FOR UPDATE` cho dạng query này không. Bạn đã xem SQL log chưa? Nếu không cần constructor expression, `SELECT ha FROM HomestayAvailability ha ... ORDER BY ha.date` vừa được khoá vừa được dirty checking.
7. **TODO** (`validateRequest`): `LocalDate.now()` dùng múi giờ mặc định của JVM. Server chạy UTC thì từ 0h đến 7h sáng giờ Việt Nam, "hôm nay" của server vẫn là hôm qua, và hệ thống nhận đặt phòng check-in ngày đã qua. Đề nghị inject `Clock` và tính hôm nay theo múi giờ của homestay.
8. **OPTIONAL** (`BookingFactory.build` và `validateHomestay`): homestay được đọc hai lần cho mỗi request. Có thể truyền homestay đã đọc vào service.
9. **NIT** (`PricingService`): hai overload `calculate` giống hệt nhau, bản nhận `homestay` không dùng tham số. Xoá một bản.
10. **NIT** (`DiscountService`): quy ước tiền giảm là số âm rồi cộng vào subtotal dễ bị người sau đảo dấu; kết quả cũng không làm tròn (`100.00 × -0.05 = -5.0000`). Đề nghị tiền giảm không âm và `setScale` theo tiền tệ.
11. **FYI** (`BookingFactory`): comment ghi "Abstract Factory" nhưng class chỉ chọn một bean theo loại, tức simple factory. Tên `BookingServiceSelector` sẽ đỡ gây hiểu nhầm; nhánh `default` cũng làm loại chỗ ở mới lặng lẽ đi theo luồng mặc định.
12. **PRAISE**: bảng availability một dòng mỗi đêm cộng với khoá dòng là thiết kế đúng cho bài toán này (kiểm tra chồng ngày thành đếm dòng, giá theo từng đêm), và log có `request_id` ở mọi bước rất dễ truy vết.

:::pitfall[LocalDate.now() lấy múi giờ của JVM, không phải múi giờ của nghiệp vụ]{level=mid}
`LocalDate.now()` không tham số dùng `ZoneId.systemDefault()`, tức múi giờ của JVM: thường là UTC trong container, nhưng có thể khác giữa máy dev, CI và production. Với nghiệp vụ gắn với địa điểm (ngày nhận phòng, ngày giao hàng, hạn thanh toán), "hôm nay" phải tính theo múi giờ của địa điểm đó: `LocalDate.now(clock.withZone(homestay.zone()))`. Inject `Clock` (bean `Clock.systemUTC()` trong production, `Clock.fixed(...)` trong test) còn giúp test được các case quanh nửa đêm mà không phụ thuộc giờ chạy test.
:::

:::pitfall[Gửi email và phát event bên trong transaction]{level=senior}
Side effect ra bên ngoài (email, SMS, Kafka, gọi webhook) đặt bên trong method `@Transactional` sẽ chạy **trước** khi biết transaction có commit không. Commit thất bại (deadlock, vi phạm ràng buộc, timeout) thì bên ngoài đã nhận thông báo cho dữ liệu không tồn tại, và không thu hồi được. Đẩy side effect ra sau commit (`@TransactionalEventListener(AFTER_COMMIT)`) cho việc mất được; dùng transactional outbox (ghi event vào bảng trong cùng transaction, một relay đẩy đi sau) cho việc không được mất.
:::

Sau khi áp các comment, phần cốt lõi trông như sau (Java thuần, database giả lập bằng map để chạy được bằng `java ReviewedBooking.java`):

```java
static final class BookingService {
    private static final int MAX_NIGHTS = 365;
    private static final BigDecimal LONG_STAY_RATE = new BigDecimal("0.05");

    private final FakeDb db;        // final: constructor injection, Lombok sẽ đưa vào constructor
    private final Clock clock;      // inject để test điều khiển được "hôm nay"

    BookingService(FakeDb db, Clock clock) { this.db = db; this.clock = clock; }

    /** Trong Spring: @Transactional(rollbackFor = Exception.class) trên method public này. */
    synchronized Booking book(BookingRequest r) {
        Booking existing = db.bookingsByRequestId.get(r.requestId());
        if (existing != null) return existing;                      // retry của cùng request

        Homestay h = db.homestays.get(r.homestayId());
        if (h == null) throw new BusinessException("HOMESTAY_NOT_FOUND");
        LocalDate todayAtHomestay = LocalDate.now(clock.withZone(h.zone()));
        if (r.checkin().isBefore(todayAtHomestay) || !r.checkin().isBefore(r.checkout()))
            throw new BusinessException("DATES_INVALID");
        if (r.guests() <= 0 || r.guests() > h.maxGuests()) throw new BusinessException("GUESTS_INVALID");
        long nights = Duration.between(r.checkin().atStartOfDay(), r.checkout().atStartOfDay()).toDays();
        if (nights > MAX_NIGHTS) throw new BusinessException("NIGHTS_INVALID");

        // SELECT ... FOR UPDATE ... ORDER BY date: khoảng ngày đã sắp xếp, mọi booking khoá cùng thứ tự
        SortedMap<LocalDate, BigDecimal> range = db.freeNights.subMap(r.checkin(), r.checkout());
        if (range.size() < nights) throw new BusinessException("HOMESTAY_BUSY");

        BigDecimal subtotal = range.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal discount = nights >= 3
                ? subtotal.multiply(LONG_STAY_RATE).setScale(2, RoundingMode.HALF_EVEN)
                : BigDecimal.ZERO.setScale(2);
        var booking = new Booking(db.nextId++, r.requestId(), h.id(), r.checkin(), r.checkout(),
                subtotal, discount, subtotal.subtract(discount));

        new ArrayList<>(range.keySet()).forEach(db.freeNights::remove);        // đánh dấu các đêm BOOKED
        if (db.bookingsByRequestId.putIfAbsent(r.requestId(), booking) != null) // UNIQUE(request_id)
            throw new IllegalStateException("duplicate request_id");
        db.outbox.add(new OutboxEvent("BookingCreated", booking.id()));         // cùng transaction
        return booking;                                                        // email/Kafka: relay đọc outbox
    }
}
```

Các kiểm tra chạy kèm, với đồng hồ cố định ở `2026-11-30T18:00Z` (đã là 1h sáng ngày 1/12 ở Việt Nam):

```
PASS subtotal of 3 nights = 99.99
PASS 5% long-stay discount rounded to cents = 5.00
PASS total = 94.99
PASS same request_id returns the first booking
PASS retry does not emit a second event
PASS overlapping booking rejected with HOMESTAY_BUSY
PASS check-in 2026-11-30 rejected: it is already Dec 1 in Vietnam
```

`synchronized` ở đây chỉ để giả lập transaction trong demo một process; trên hệ thống thật, tính đúng đến từ khoá dòng của database và ràng buộc UNIQUE, không phải từ lock trong JVM (nhiều instance chạy song song).

## 3. Review mẫu 2: distributed lock bằng Redis

Cùng codebase có một service khoá phân tán bằng Redis. Phân tích đầy đủ và bản viết lại ở bài [Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review); ở đây chỉ là cách mình viết các comment:

| Nhãn | Comment |
| --- | --- |
| TODO | Giá trị khoá là hằng số `1` và `unlock` là `DEL` không điều kiện: client có khoá đã hết hạn có thể xoá khoá của client khác. Dùng token ngẫu nhiên cho mỗi lần lấy khoá và script Lua so token rồi mới xoá. |
| TODO | TTL bị nhân 1000 hai lần (một lần lúc khởi tạo, một lần trong `lock`), khoá 30 giây thành khoá 8 tiếng. Ghi đơn vị trong kiểu dữ liệu (`Duration`) thay vì nhân tay. |
| TODO | Tên property trong YAML và trong code không khớp, app không khởi động nếu thiếu property. Dùng `@ConfigurationProperties` có validate. |
| TODO | Lấy nhiều khoá song song không theo thứ tự: hai request có tập khoá giao nhau có thể mỗi bên giữ một phần rồi cùng retry mãi (livelock). Sắp xếp key và lấy tuần tự. |
| QUESTION | `unlock` chạy bất đồng bộ trên một `newCachedThreadPool` không giới hạn: caller trả về trước khi khoá được nhả, có chủ ý không? |
| FYI | Khoá trên một Redis node không an toàn khi failover (replication bất đồng bộ). Nếu khoá bảo vệ tính đúng của dữ liệu, cần fencing token hoặc dùng khoá của database. |

Để ý cách các comment TODO luôn kèm **hậu quả cụ thể** ("khoá 30 giây thành 8 tiếng") và **cách sửa**: tác giả không phải đoán reviewer muốn gì.

## Bài tập

### Bài 1: Review ba lời giải cho bài nhóm chuỗi đảo chữ

Đề (bài tập về nhà của buổi học, diễn đạt lại): cho một mảng chuỗi chữ thường (tối đa 10^4 chuỗi, mỗi chuỗi tối đa 100 ký tự), gom các chuỗi là đảo chữ (anagram) của nhau thành nhóm, thứ tự tuỳ ý. Ví dụ `["eat","tea","tan","ate","nat","bat"]` cho ba nhóm `[eat, tea, ate]`, `[tan, nat]`, `[bat]`; `[""]` cho `[[""]]`. Ba bạn nộp ba lời giải; hãy review.

```java
// Lời giải A: so từng cặp
static List<List<String>> pairwise(String[] words) {
    List<List<String>> groups = new ArrayList<>();
    boolean[] used = new boolean[words.length];
    for (int i = 0; i < words.length; i++) {
        if (used[i]) continue;
        List<String> g = new ArrayList<>(List.of(words[i]));
        for (int j = i + 1; j < words.length; j++) {
            if (!used[j] && isAnagram(words[i], words[j])) { g.add(words[j]); used[j] = true; }
        }
        groups.add(g);
    }
    return groups;
}

// Lời giải B: key là chuỗi đã sắp xếp
static List<List<String>> bySortedKey(String[] words) {
    Map<String, List<String>> groups = new HashMap<>();
    for (String w : words) {
        char[] cs = w.toCharArray();
        Arrays.sort(cs);
        groups.computeIfAbsent(new String(cs), k -> new ArrayList<>()).add(w);
    }
    return new ArrayList<>(groups.values());
}

// Lời giải C: key là tổng mã ký tự
static List<List<String>> bySumKey(String[] words) {
    Map<Integer, List<String>> groups = new HashMap<>();
    for (String w : words) groups.computeIfAbsent(w.chars().sum(), k -> new ArrayList<>()).add(w);
    return new ArrayList<>(groups.values());
}
```

Mình chạy cả ba (kèm một bản thứ tư dùng key là mảng đếm 26 chữ cái) trên ví dụ và trên 10.000 chuỗi ngẫu nhiên dài 1–8 ký tự (7.630 nhóm):

```
[[eat, tea, ate], [bat], [tan, nat]]
[[]] [[a]]
sum-key bug on [ad, bc]: [[ad, bc]]
groups: 7630
count key agrees: true
pairwise agrees:  true
round 2: pairwise 219 ms, sorted 1 ms, counts 1 ms
```

Comment:

- **A** — **PRAISE** đúng và dễ đọc, `isAnagram` dùng mảng đếm là O(k). **TODO** độ phức tạp O(n²·k): với n = 10^4 là khoảng 5×10^7 lần so sánh; đo được 219 ms với chuỗi ngắn, nhưng chuỗi dài 100 ký tự sẽ chậm hơn nhiều, và nó tăng theo bình phương khi input lớn lên. Đề nghị gom theo key bằng `HashMap` để còn O(n·k log k) hoặc O(n·k).
- **B** — **PRAISE** O(n·k log k), ngắn, đúng với mọi ký tự (không chỉ a–z). **OPTIONAL** với k nhỏ (≤ 100) đây đã là lời giải nên chọn; key đếm 26 chữ cái chỉ đáng khi k lớn.
- **C** — **TODO** sai: hai chuỗi khác chữ cái vẫn có thể cùng tổng (`"ad"` và `"bc"` đều là 197), nên bị gom chung. Hàm băm (tổng) chỉ là điều kiện cần; key của map phải là **dạng chuẩn** (canonical form) xác định duy nhất nhóm, như chuỗi đã sắp xếp hay mảng đếm. Thêm test với cặp `["ad","bc"]`.

### Bài 2: Ghi lại quyết định sau tranh luận

Đề: viết ADR ngắn cho case study ở mục 1.

Lời giải:

```markdown
# ADR-017: Timeout của kiểm tra gian lận trên luồng thanh toán đồng bộ

Trạng thái: Đã chấp nhận (2026-11-18)

## Bối cảnh
POST /payments/sync chờ kết quả từ dịch vụ chống gian lận qua Kafka. Thời gian chờ đang lấy từ
spring.redis.timeout (300 s). Mục tiêu p99 của endpoint là 2 s; Tomcat có 200 worker thread.

## Quyết định
- Timeout nghiệp vụ riêng: payment.fraud-check.timeout = 2s.
- Hết giờ: trả trạng thái PENDING_REVIEW (fail-closed), không duyệt giao dịch.
- Kết quả đến muộn được xử lý bất đồng bộ và cập nhật giao dịch.

## Phương án đã cân nhắc
- Giữ chờ 300 s: hết thread ở khoảng 1 request/s khi dịch vụ chống gian lận chậm.
- Fail-open khi hết giờ: rủi ro duyệt giao dịch gian lận, không chấp nhận được.
- API bất đồng bộ (202 + webhook): đúng hướng, cần thay đổi phía client, làm ở quý sau.

## Hệ quả
- Một phần giao dịch chuyển sang PENDING_REVIEW khi dịch vụ chống gian lận chậm; cần dashboard theo dõi tỉ lệ.
- Xem lại khi p99 của dịch vụ chống gian lận dưới 300 ms hoặc khi API bất đồng bộ ra mắt.
```

## Câu hỏi phỏng vấn

### Junior

:::interview[Disagree and commit nghĩa là gì?]{level=junior}
Khi một quyết định đã được đưa ra theo đúng quy trình (đã nghe các bên, đã cân nhắc), người không đồng ý vẫn thực hiện nó hết sức thay vì làm nửa vời hay tiếp tục tranh cãi. Sự không đồng ý được ghi lại (thường trong ADR) kèm điều kiện để xem lại, để nếu giả định sai thì có cơ sở mở lại quyết định.
:::

### Mid

:::interview[Bạn tìm thấy một bug nghiêm trọng nằm ngoài phạm vi PR đang review. Làm gì?]{level=mid}
Ghi FYI trên PR để tác giả biết, nhưng không bắt sửa trong PR đó (trừ khi PR làm bug tệ hơn); tạo issue riêng có mức ưu tiên, hoặc báo ngay nếu nó đang gây sự cố. Mở rộng phạm vi PR làm review khó hơn và trì hoãn thay đổi đang cần merge.
:::

:::interview[Bạn review code so ngày check-in với LocalDate.now(). Comment gì?]{level=mid}
`LocalDate.now()` dùng múi giờ mặc định của JVM, thường là UTC trong container, nên từ 0h đến 7h sáng giờ Việt Nam "hôm nay" của server vẫn là hôm qua. Đề nghị inject `Clock` và tính ngày theo múi giờ của nơi diễn ra nghiệp vụ (`LocalDate.now(clock.withZone(zone))`), kèm test với đồng hồ cố định quanh nửa đêm.
:::

:::interview[Một lời giải gom anagram dùng tổng mã ký tự làm key. Bạn review thế nào?]{level=mid}
Sai, vì hai chuỗi khác chữ cái có thể cùng tổng (`"ad"` và `"bc"` đều là 197) nên bị gom chung. Tổng chỉ là một hàm băm, điều kiện cần; key của map phải là dạng chuẩn xác định duy nhất nhóm, như chuỗi đã sắp xếp (O(k log k)) hay mảng đếm 26 chữ cái (O(k)). Kèm một test với cặp đó để lỗi không quay lại.
:::

### Senior

:::interview[Bạn và tác giả không đồng ý về một thiết kế trong PR. Bạn xử lý thế nào?]{level=senior}
Tóm tắt lập luận của nhau cho đến khi hai bên đồng ý mình đã hiểu đúng; viết ưu nhược từng phương án; xác định bối cảnh và thuộc tính đang được ưu tiên; nếu tranh cãi xoay quanh một giả định đo được thì làm PoC hoặc đo. Sau hai vòng comment thì nói chuyện trực tiếp. Vẫn không thống nhất thì đưa ra nhóm hoặc tech lead; khi đã quyết thì disagree and commit và ghi ADR với điều kiện xem lại.
:::

:::interview[Viết comment cho một lỗi nghiêm trọng của đồng nghiệp mới thế nào cho hiệu quả?]{level=senior}
Gắn nhãn TODO, nói hậu quả cụ thể (request đầu tiên sẽ NPE, khách bị trừ tiền hai lần), giải thích nguyên nhân, đưa cách sửa hoặc đoạn code gợi ý, kèm link tài liệu. Viết về code chứ không về người, và nhắc cả điểm tốt trong PR. Nếu có nhiều lỗi cùng gốc (ví dụ hiểu sai `@RequiredArgsConstructor`), nói chuyện trực tiếp 10 phút hiệu quả hơn 10 comment.
:::

:::interview[Review phát hiện một endpoint đồng bộ chờ kết quả từ Kafka tới 5 phút. Bạn lập luận thế nào?]{level=senior}
Dùng định luật Little: số thread bận bằng tốc độ request nhân thời gian chờ. 200 worker thread của Tomcat với mỗi request chờ 5 giây chỉ chịu được 40 request/giây; chờ 5 phút thì dưới một request/giây đã hết thread và cả service ngừng trả lời. Đề nghị timeout nghiệp vụ riêng theo SLA, hành vi khi hết giờ được quyết định rõ (fail-closed với giao dịch tài chính), và về lâu dài là API bất đồng bộ.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| disagree and commit | /ˌdɪsəˈɡriː ənd kəˈmɪt/ | không đồng ý nhưng vẫn làm theo quyết định chung | "I argued for the async API, then disagreed and committed to the timeout fix." |
| escalate | /ˈeskəleɪt/ | đưa lên cấp cao hơn để quyết | "After two rounds we escalated to the tech lead with both options written down." |
| proof of concept | /pruːf əv ˈkɒnsept/ | bản thử để kiểm chứng giả định | "A small proof of concept settled the performance argument." |
| Little's law | /ˈlɪtlz lɔː/ | số việc đang xử lý = tốc độ đến × thời gian xử lý | "By Little's law, 40 requests per second waiting 5 seconds each need 200 threads." |
| fail-closed | /feɪl kləʊzd/ | khi lỗi thì chọn trạng thái an toàn (từ chối, chờ) | "For payments we fail closed when the fraud check times out." |
| fail-open | /feɪl ˈəʊpən/ | khi lỗi thì cho qua | "Recommendations can fail open; payments can't." |
| side effect | /saɪd ɪˈfekt/ | tác động ra ngoài (email, event, gọi API) | "Side effects move after the commit or into the outbox." |
| canonical form | /kəˈnɒnɪkl fɔːm/ | dạng chuẩn duy nhất đại diện cho một nhóm | "The map key must be a canonical form, not just a hash." |
| time zone | /taɪm zəʊn/ | múi giờ | "Today has to be computed in the homestay's time zone, not the server's." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
