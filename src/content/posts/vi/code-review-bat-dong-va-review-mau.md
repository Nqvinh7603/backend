---
title: "Code review: giải quyết bất đồng (cả với AI reviewer) và hai buổi review mẫu"
description: "Khi reviewer, tác giả và bot review không đồng ý: phân loại bất đồng, đi từ ý kiến sang số đo (định luật Little), leo thang và disagree-and-commit kèm ADR, qua case study chờ kiểm tra gian lận 5 phút. Người vẫn giữ quyết định nào khi AI review lượt đầu, kèm hai buổi review mẫu: luồng đặt phòng Spring Boot và distributed lock bằng Redis."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, disagree-and-commit, adr, timeout, spring-boot]
---

> Cụm bài **Code review**: [1. Mục tiêu, quy trình và cách viết comment](/posts/code-review-hieu-qua) · **2. Giải quyết bất đồng và review mẫu**

:::summary
```mermaid
flowchart TD
  A["Bất đồng trong PR"] --> K{"Loại gì?"}
  K -- "khẩu vị" --> N["NIT hoặc luật CI"]
  K -- "giả định đo được" --> D["Đo, PoC"]
  K -- "ưu tiên khác nhau" --> E["Bối cảnh, leo thang"]
  D --> F["Disagree and commit + ADR"]
  E --> F
```

- Phân loại trước khi cãi: khẩu vị, giả định đo được, hay khác ưu tiên; mỗi loại một cách giải.
- Hai vòng comment cùng một điểm thì nói trực tiếp 15 phút, ghi kết luận vào MR.
- Định luật Little: thread bận = tốc độ request × thời gian chờ. 200 thread, chờ 5 giây → 40 request/giây là hết.
- Comment của AI reviewer là một ý kiến có lý lẽ, không phải phán quyết; người chọn và chịu trách nhiệm.
- Comment `TODO` tốt luôn có hậu quả cụ thể và cách sửa.

**Đọc tiếp nếu:** một PR của bạn từng nằm cả tuần vì hai người (hoặc một người và một bot) không chịu nhau.
:::

::::sheet
### Từ bất đồng đến quyết định
Bất đồng là bình thường; cần quy trình đi từ **ý kiến sang dữ kiện**, rồi tới quyết định cả nhóm làm theo. Hai vòng comment cùng một điểm thì nói trực tiếp 15 phút.

- Mỗi bên tóm lại ý bên kia cho đến khi đúng
- Viết ưu nhược, xác lập bối cảnh team ưu tiên
- Đo hoặc làm PoC khi giả định kiểm chứng được
- Leo thang nếu cần, rồi **disagree and commit** + ADR

### Đo bằng định luật Little
**Định luật Little**: thread đang bận = tốc độ request × thời gian chờ. Endpoint chờ lâu làm cạn thread của cả service.

| Thời gian chờ | Cạn 200 thread Tomcat ở |
| --- | --- |
| 5 giây | 40 request/giây |
| 5 phút | Dưới 1 request/giây |

### Timeout nghiệp vụ và khi hết giờ
Timeout nghiệp vụ phải **riêng, đặt theo SLA**, không mượn timeout của Redis. Hết giờ thì **fail-open** hay **fail-closed** phải quyết có chủ ý.

```mermaid
flowchart TD
  A["Chờ kiểm tra gian lận"] --> B{"Quá 2–3 giây?"}
  B -->|không| C["Trả kết quả"]
  B -->|có, tiền| D["Fail-closed: PENDING_REVIEW"]
  B -->|có, tính năng phụ| E["Fail-open: bỏ qua"]
```

### Bẫy trong review đặt phòng
Sáu lỗi chặn merge nằm ở chỗ code chạy **"có vẻ đúng"**.

| Code | Hậu quả |
| --- | --- |
| Field không `final` + `@RequiredArgsConstructor` | NPE ở request đầu tiên |
| `request_id` không UNIQUE | Retry tạo booking trùng |
| `@SneakyThrows` + `@Transactional` | Checked exception vẫn commit |
| Khoá dòng không `ORDER BY` | Deadlock |

### Viết comment TODO tốt
Mỗi TODO nêu **hậu quả cụ thể** và **cách sửa**, để tác giả không phải đoán reviewer muốn gì.

```text
TODO: TTL bị nhân 1000 hai lần, khoá 30 giây
thành khoá 8 tiếng. Dùng Duration thay vì
nhân tay.
```

### Ghi nhớ
- Chọn phương án hợp bối cảnh, không phải "đẹp nhất".
- Ghi kết luận vào MR cho người đọc sau.
- Giao dịch tiền thường fail-closed.
- Gửi email, event Kafka sau commit, dùng outbox.
### Điểm phỏng vấn
- Bất đồng kéo dài trong review? → Nói trực tiếp, đo, leo thang, ghi ADR.
- Vì sao endpoint chờ lâu nguy hiểm? → Little: thread bận = tốc độ × thời gian chờ.
- Fail-open hay fail-closed? → Quyết theo rủi ro: tiền đóng, tính năng phụ mở.
### Lỗi thường gặp
- Lấy `spring.data.redis.timeout` làm thời gian chờ nghiệp vụ.
- `LocalDate.now()` theo múi giờ JVM, không theo homestay.
- Comment "chỗ này chưa ổn" không nói hậu quả, không cách sửa.
::::

## 1. Vấn đề thật

PR thanh toán chờ kiểm tra gian lận tới 300.000 ms. Reviewer chặn, tác giả không chịu, bot review AI gợi ý "tăng timeout để giảm lỗi". Ba vòng comment, 9 ngày, PR vẫn mở.

## 2. Vì sao bất đồng kéo dài

**Ý chính:** hai bên cãi về **ý kiến**, trong khi thứ cần là **dữ kiện** hoặc một **ưu tiên** chung.

```mermaid
flowchart LR
  O["Ý kiến A vs ý kiến B"] --> R["Comment qua lại"]
  R --> R
  O --> T["Đo được không?"]
  T -- có --> M["Số đo quyết"]
  T -- không --> P["Bối cảnh, người có quyền quyết"]
```

| Loại bất đồng | Dấu hiệu | Cách giải |
| --- | --- | --- |
| Khẩu vị | đặt tên, cách viết vòng lặp, thứ tự import | `NIT`, hoặc đưa thành luật formatter/linter |
| Giả định đo được | "chậm", "không chịu tải", "phức tạp hơn" | đo, load test, PoC nhỏ |
| Khác ưu tiên | đúng hạn hay an toàn, nhanh hay rẻ | xác lập bối cảnh, leo thang, ghi ADR |

Giờ có thêm một bên: bot review AI, nói rất tự tin nhưng không biết bối cảnh.

## 3. Mô hình tư duy

**Ý chính:** đi từ ý kiến sang dữ kiện, rồi tới một quyết định cả nhóm làm theo; chọn bước nhẹ nhất giải được loại bất đồng đang có.

Bảy bước: nghe và tóm lại ý bên kia → viết ưu nhược → xác lập bối cảnh → chọn theo bối cảnh → đo hoặc PoC → leo thang → disagree and commit kèm ADR.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Trả lời trong MR | lần đầu, điểm nhỏ, cần bản ghi | đã hai vòng cùng một điểm |
| Nói trực tiếp 15 phút | sau hai vòng; hiểu lầm về mục đích | thiếu số liệu, nói chỉ thành cãi to hơn |
| Đo, PoC | giả định kiểm chứng được trong vài giờ | khác ưu tiên: số đo không trả lời được "nên ưu tiên gì" |
| Leo thang | khác ưu tiên, hai bên đã viết rõ phương án | còn chưa nghe hết ý bên kia |
| Làm theo bot AI | gợi ý khớp chuẩn team, có test chứng minh | cần bối cảnh bot không có: SLA, rủi ro tiền, ADR cũ |

## 4. Trong Java

**Ý chính:** case study chờ kiểm tra gian lận: đo bằng định luật Little thay vì cãi, rồi tách timeout nghiệp vụ 2–3 giây, hết giờ thì fail-closed.

Endpoint thanh toán gửi command lên Kafka cho dịch vụ chống gian lận rồi hỏi Redis tới khi có kết quả, chờ tối đa theo timeout của **Redis** (300.000 ms). Reviewer: request giữ thread Tomcat tới 5 phút. Tác giả: nghiệp vụ cần câu trả lời ngay.

Đo trước khi cãi: 200 worker thread Tomcat, chờ 5 giây thì 40 request/giây là hết. Quyết định: timeout nghiệp vụ 2 giây, hết giờ trả `PENDING_REVIEW`; API bất đồng bộ là việc tiếp theo.

Phương án (a), timeout có tên riêng `payment.fraud-check.timeout=2s`:

```java
@ConfigurationProperties("payment.fraud-check")
record FraudCheckProperties(Duration timeout) {}

PaymentStatus pay(PaymentCommand cmd) {
    Verdict verdict = fraudClient.check(cmd)               // CompletableFuture<Verdict>
            .completeOnTimeout(Verdict.UNKNOWN,
                    props.timeout().toMillis(), TimeUnit.MILLISECONDS)
            .join();                                       // chờ tối đa 2 giây
    return switch (verdict) {
        case APPROVED -> PaymentStatus.APPROVED;
        case REJECTED -> PaymentStatus.REJECTED;
        case UNKNOWN -> PaymentStatus.PENDING_REVIEW;      // fail-closed: chưa chắc thì không duyệt
    };
}
```

Chạy bản Java thuần trên JDK 21: gian lận trả sau 100 ms ra `APPROVED`; sau 5 giây thì ra `PENDING_REVIEW` ở giây thứ 2,1. Ngôn ngữ khác: Go dùng `context.WithTimeout`; Node.js dùng `AbortSignal.timeout()`; C# dùng `CancellationTokenSource(TimeSpan)`.

::::deep[Fail-open hay fail-closed, và timeout mượn của hạ tầng]
:::tradeoff[Hết thời gian chờ kiểm tra gian lận: fail-open hay fail-closed]{level=senior}
| | Fail-open: hết giờ coi như hợp lệ, duyệt | Fail-closed: hết giờ chuyển `PENDING_REVIEW` hoặc từ chối |
| --- | --- | --- |
| Được | Khách không bị chặn, không mất doanh thu | An toàn về tiền |
| Mất | Kẻ gian chỉ cần làm dịch vụ chống gian lận chậm đi là qua | Khách thật bị chờ hoặc từ chối oan; cần luồng xử lý tiếp |
| Hợp với | Tính năng phụ (gợi ý, cá nhân hoá) | Giao dịch tài chính |

Quyết có chủ ý và ghi lại, đừng để code mặc định trả `null` rồi caller tự hiểu.
:::

:::pitfall[Timeout nghiệp vụ lấy từ timeout của hạ tầng]{level=senior}
`spring.data.redis.timeout` (trước Spring Boot 3 là `spring.redis.timeout`) là thời gian chờ đọc của **một lệnh Redis**; ai đó tăng nó vì mạng chập chờn sẽ vô tình làm request thanh toán giữ thread lâu hơn hàng trăm lần. Mỗi lời gọi chờ cần timeout nghiệp vụ riêng, có tên rõ: `payment.fraud-check.timeout=2s`.
:::

- `completeOnTimeout` chỉ hoàn thành future bằng giá trị mặc định; nó không huỷ việc đang chạy bên dưới. Kết quả đến muộn vẫn cần được xử lý (cập nhật giao dịch đang `PENDING_REVIEW`).
- `join()` vẫn giữ thread Tomcat, nhưng giờ tối đa 2 giây thay vì 5 phút: theo Little, 200 thread chịu được khoảng 100 request/giây trong trường hợp xấu nhất.
::::

::::deep[Chi tiết case study: polling, load test và các phương án]
| Bước | Trong case này |
| --- | --- |
| Bối cảnh | Luồng thanh toán, mục tiêu p99 dưới 2 giây; ưu tiên "không bao giờ duyệt giao dịch gian lận" hơn "luôn trả lời nhanh" |
| Đo | 200 worker thread Tomcat: chờ 5 giây thì 40 request/giây là hết, cả health check cũng timeout; chờ 5 phút thì chưa tới một request/giây |
| Phương án | (a) timeout nghiệp vụ 2–3 giây, hết giờ trả `PENDING_REVIEW`; (b) API bất đồng bộ trả `202 Accepted` kèm id; (c) `ReplyingKafkaTemplate`; (d) gọi thẳng HTTP |
| Quyết định | (a) ngay trong PR này, (b) là việc tiếp theo; ghi ADR (bản đầy đủ ở Bài 3) |

- Tomcat mặc định có 200 worker thread; mọi endpoint khác của service đều timeout khi hết thread.
- Polling: ngủ giữa các lần hỏi Redis, thời gian chờ tăng dần, tới khi có kết quả hoặc hết giờ.
- Định luật Little: số việc đang xử lý = tốc độ đến × thời gian xử lý. Load test ngắn trên staging cho thấy đúng hiện tượng cạn thread.
- (a) là fail-closed: chưa chắc thì không duyệt. (b) client hỏi trạng thái hoặc nhận webhook. (c) là `ReplyingKafkaTemplate` của Spring thay vì tự hỏi Redis. (d) chỉ khi thật sự cần đồng bộ.
- ADR "Timeout của kiểm tra gian lận và hành vi khi hết giờ": con số, lý do fail-closed, điều kiện xem lại (ví dụ p99 dịch vụ chống gian lận dưới 300 ms).
- `spring.data.redis.timeout` bảo vệ kết nối; thời gian chờ kết quả nghiệp vụ là cam kết với người dùng.
- Fail-open: kẻ gian cũng có thể chờ lúc dịch vụ chống gian lận quá tải. Fail-closed cần luồng xử lý tiếp: duyệt bất đồng bộ khi kết quả đến, hoặc người kiểm tra.
- Với virtual thread (`spring.threads.virtual.enabled=true`), `server.tomcat.threads.max` không còn tác dụng, nhưng chờ 5 phút vẫn giữ kết nối, connection pool và bộ nhớ: timeout nghiệp vụ vẫn cần.
::::

::::deep[Bảy bước chi tiết, thuật ngữ và khi người bất đồng là junior]
| # | Bước | Làm gì |
| --- | --- | --- |
| 1 | Nghe cả hai phía | Mỗi bên tóm lại ý bên kia đến khi bên kia nói "đúng, ý mình là vậy" |
| 2 | Viết ưu nhược | Viết ra cho từng phương án, không chỉ nói |
| 3 | Xác lập bối cảnh | Team đang ưu tiên gì: đúng hạn, độ tin cậy, chi phí, dễ bảo trì |
| 4 | Chọn theo bối cảnh | Phương án hợp bối cảnh, không phải phương án "đẹp nhất" |
| 5 | Làm PoC hoặc đo | Khi tranh luận xoay quanh giả định kiểm chứng được (hiệu năng, độ phức tạp) |
| 6 | Đưa ra nhóm, leo thang | Tech lead hoặc solution architect, rồi head of engineering |
| 7 | Disagree and commit | Người không đồng ý vẫn làm hết sức; ghi ADR kèm điều kiện xem lại |

- Cùng một lựa chọn có thể đúng ở dự án này, sai ở dự án khác, nên bối cảnh đi trước lựa chọn.
- PoC (proof of concept) là bản thử nhỏ để kiểm chứng giả định.
- ADR (Architecture Decision Record) là văn bản ngắn ghi quyết định và lý do.
- Khi người bất đồng là junior bạn đang kèm, [bài mentoring cho senior engineer](/posts/mentoring-cho-senior-engineer) bàn cách tách khẩu vị khỏi nguyên tắc, hỏi lý do của họ trước và không thắng bằng chức danh.
::::

::::deep[Review mẫu 2: distributed lock bằng Redis, viết thành comment]
Mỗi comment TODO nêu **hậu quả cụ thể** và **cách sửa**, để tác giả không phải đoán. Phân tích đầy đủ và bản viết lại ở [Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review); ở đây chỉ là cách viết comment.

| Nhãn | Comment |
| --- | --- |
| TODO | Giá trị khoá là hằng số `1`, `unlock` là `DEL` không điều kiện: client hết hạn xoá khoá của người khác. Dùng token ngẫu nhiên và script Lua so token rồi mới xoá. |
| TODO | TTL bị nhân 1000 hai lần (khởi tạo và trong `lock`): khoá 30 giây thành 8 tiếng. Dùng `Duration` thay vì nhân tay. |
| TODO | Tên property trong YAML và code không khớp, app không khởi động. Dùng `@ConfigurationProperties` có validate. |
| TODO | Lấy nhiều khoá song song không thứ tự: hai request giao nhau retry mãi (livelock). Sắp xếp key, lấy tuần tự. |
| QUESTION | `unlock` chạy bất đồng bộ trên `newCachedThreadPool` không giới hạn, caller trả về trước khi nhả khoá: có chủ ý không? |
| FYI | Khoá trên một Redis node không an toàn khi failover. Khoá bảo vệ tính đúng của dữ liệu thì cần fencing token hoặc khoá database. |
::::

::::deep[Thuật ngữ: livelock và fencing token]
- Client có khoá đã hết hạn có thể xoá khoá của client khác; token ngẫu nhiên sinh mới cho mỗi lần lấy khoá. Ghi đơn vị trong kiểu dữ liệu thay vì nhân tay.
- App không khởi động nếu thiếu property.
- Hai request có tập khoá giao nhau: mỗi bên giữ một phần rồi cùng retry mãi.
- Failover không an toàn vì replication bất đồng bộ.
- Livelock: hai bên vẫn chạy nhưng không ai tiến được.
- Fencing token: số tăng dần mà storage dùng để từ chối người giữ khoá cũ.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Spring Boot 3.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide): property Redis chuyển từ `spring.redis.*` sang `spring.data.redis.*`.
- [Spring Boot application properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): `server.tomcat.threads.max` mặc định `200`, không có tác dụng khi bật virtual thread; `spring.data.redis.timeout` là read timeout.
- [Spring Framework: rolling back a declarative transaction](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html): mặc định chỉ rollback với unchecked exception và `Error`; checked exception không rollback nếu không khai báo rollback rule.
- [`CompletableFuture.completeOnTimeout`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html#completeOnTimeout(T,long,java.util.concurrent.TimeUnit)) (từ Java 9).
::::

## 5. Làm việc với AI

**Ý chính:** AI giỏi trình bày hai phía và soạn giấy tờ; người giữ bối cảnh, quyết định và trách nhiệm.

**Giao cho AI:** tóm tắt công bằng lập luận mỗi bên (steelman), lập bảng ưu nhược, viết script load test, soạn nháp ADR.

**Người vẫn giữ:** ưu tiên của team, hành vi khi lỗi (fail-open hay fail-closed), quyết định trong ADR cũ, và chữ ký approve.

**Tự kiểm khi AI tham gia tranh luận:**

- [ ] Gợi ý của bot được xử lý như comment `OPTIONAL`, trừ khi người duyệt nâng lên `TODO`.
- [ ] Số liệu AI đưa (thread, latency, tải) đã được đo lại hoặc tính lại, không chép nguyên.
- [ ] Gợi ý "tăng timeout", "retry thêm", "fail-open" được kiểm với SLA và rủi ro tiền.
- [ ] ADR do AI soạn có phương án bị loại, lý do và điều kiện xem lại.
- [ ] Bot không bị dùng làm trọng tài: "AI cũng bảo vậy" không phải lý lẽ.

Checklist theo rủi ro cho PR do agent viết: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

**Prompt mẫu:**

```text
Đây là thread review giữa hai người về PR thanh toán (dán thread).
1. Tóm tắt lập luận mạnh nhất của mỗi bên, mỗi bên tối đa 5 dòng, không đứng về phía nào.
2. Chỉ ra điểm nào là giả định đo được và cách đo trong dưới 2 giờ.
3. Chỉ ra điểm nào là khác ưu tiên, cần tech lead quyết.
4. Không đề xuất phương án cuối cùng.
```

## 6. Bài tập thời AI

**Ý chính:** tìm lỗi chặn merge trong code trông đúng, chọn trong các đề xuất, quyết khi bot và người không đồng ý.

### Bài 1: Duyệt luồng đặt phòng v2 do AI viết

Agent mở PR "Booking v2 theo [Template Method](/posts/template-method-va-composition), test xanh" cho dự án đặt homestay mẫu (Spring Boot 3, PostgreSQL). Tìm các lỗi chặn merge, viết `TODO` có hậu quả và cách sửa; dưới đây chỉ trích dòng cần cho comment.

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

Cộng thêm: bảng `booking` có cột `request_id text not null` nhưng **không** có ràng buộc UNIQUE; `DiscountService` trả tiền giảm âm (`subtotal × -0.05`); `PricingService` có hai overload `calculate` giống hệt nhau.

::::deep[Lời giải Bài 1: sáu comment chặn merge]
Sáu comment chặn merge, theo mức độ:

| # | Chỗ | Vấn đề → hậu quả | Đề nghị |
| --- | --- | --- | --- |
| 1 | `BookingV2Controller`, `BookingFactory`, `BaseBookingService` | Field không `final`, `@RequiredArgsConstructor` bỏ qua: request đầu vào `/api/v2/bookings` NPE ở `bookingFactory.build` | `private final`, test `@SpringBootTest`, luật ArchUnit ([bài 1, mục 4](/posts/code-review-hieu-qua)) |
| 2 | `booking.request_id` | Không UNIQUE: retry tạo hai booking | `UNIQUE (request_id)`, trùng thì trả booking cũ ([Idempotency](/posts/idempotency-trong-he-thong-phan-tan)) |
| 3 | `execute`, `postProcess` | Email, Kafka gửi **trong** transaction: commit lỗi vẫn có email | Outbox, `@TransactionalEventListener(AFTER_COMMIT)` ([Spring event](/posts/observer-pattern-va-spring-event)) |
| 4 | `@SneakyThrows` + `jakarta.transaction.Transactional` | Checked exception không rollback: transaction vẫn **commit** | Bỏ `@SneakyThrows`, hoặc `rollbackOn = Exception.class` |
| 5 | Query khoá đêm | Thiếu `ORDER BY ha.date`: khoá khác thứ tự, deadlock, lỗi 500 | Thêm `ORDER BY` ([locking](/posts/transaction-isolation-locking)) |
| 6 | `validateRequest` | `LocalDate.now()` theo múi giờ JVM: nhận check-in ngày đã qua | Inject `Clock`, tính theo múi giờ homestay |
::::

::::deep[Chi tiết sáu comment TODO]
1. App vẫn khởi động. Kiểm tra với Lombok 1.18.42: class không có field `final` nào nhận constructor rỗng, nên Spring không inject gì. NPE là NullPointerException.
2. Client retry do mạng chập hoặc bấm hai lần. Trên bảng đang chạy, tạo index `CONCURRENTLY`.
3. Commit thất bại thì khách đã nhận email cho booking không tồn tại. Chuyển sang gửi sau commit thì crash giữa chừng làm mất event, nên event Kafka cần outbox.
4. Mặc định chỉ rollback với unchecked exception; checked exception ném lén qua `@SneakyThrows` thì commit dù method thất bại. Đây là `jakarta.transaction.Transactional`, không phải annotation của Spring; thuộc tính là `rollbackOn`.
5. Hai booking chồng một phần khoảng ngày có thể khoá dòng theo thứ tự khác nhau. Postgres huỷ một bên với `deadlock detected`. `ORDER BY` làm mọi transaction khoá cùng thứ tự.
6. Server chạy UTC thì từ 0h đến 7h sáng giờ Việt Nam, "hôm nay" của server vẫn là hôm qua.
- `ZoneId.systemDefault()` thường là UTC trong container. Nghiệp vụ gắn địa điểm: ngày nhận phòng, ngày giao hàng, hạn thanh toán.
- `PricingService`: một overload nhận `homestay` nhưng không dùng.
::::

::::deep[Các comment không chặn merge: QUESTION, OPTIONAL, NIT, FYI, PRAISE]
- **QUESTION** (query khoá đêm): `SELECT new HomestayAvailability(...)` là constructor expression (JPQL tạo object mới từ các cột), nên kết quả không phải entity được persistence context quản lý. Vậy `saveAll(aDays)` sẽ `merge` từng dòng (thêm một SELECT mỗi đêm), và mình chưa chắc Hibernate có gắn `FOR UPDATE` cho dạng query này không. Bạn đã xem SQL log chưa? Nếu không cần constructor expression, `SELECT ha FROM HomestayAvailability ha ... ORDER BY ha.date` vừa được khoá vừa được dirty checking (Hibernate tự phát hiện field đổi và ghi lại).
- **OPTIONAL** (`BookingFactory.build` và `validateHomestay`): homestay được đọc hai lần mỗi request. Có thể truyền homestay đã đọc vào service.
- **NIT** (`PricingService`): hai overload `calculate` giống hệt nhau, bản nhận `homestay` không dùng tham số. Xoá một bản.
- **NIT** (`DiscountService`): quy ước tiền giảm là số âm rồi cộng vào subtotal dễ bị người sau đảo dấu; kết quả cũng không làm tròn (`100.00 × -0.05 = -5.0000`). Đề nghị tiền giảm không âm và `setScale` theo tiền tệ.
- **FYI** (`BookingFactory`): comment ghi "Abstract Factory" nhưng class chỉ chọn một bean theo loại, tức simple factory. Tên `BookingServiceSelector` đỡ gây hiểu nhầm; nhánh `default` cũng làm loại chỗ ở mới lặng lẽ đi theo luồng mặc định.
- **PRAISE**: bảng availability một dòng mỗi đêm cộng khoá dòng là thiết kế đúng cho bài toán (kiểm tra chồng ngày thành đếm dòng, giá theo từng đêm), và log có `request_id` ở mọi bước rất dễ truy vết.
::::

::::deep[Bẫy múi giờ trong `validateRequest`]
:::pitfall[LocalDate.now() lấy múi giờ của JVM, không phải múi giờ của nghiệp vụ]{level=mid}
`LocalDate.now()` dùng `ZoneId.systemDefault()`, khác nhau giữa máy dev, CI và production. Nghiệp vụ gắn địa điểm tính "hôm nay" theo múi giờ nơi đó: `LocalDate.now(clock.withZone(homestay.zone()))`.

Inject `Clock` (`Clock.systemUTC()` ở production, `Clock.fixed(...)` trong test) để test được quanh nửa đêm.
:::
::::

::::deep[Vì sao side effect phải ra khỏi transaction]
:::pitfall[Gửi email và phát event bên trong transaction]{level=senior}
Side effect ra bên ngoài (email, SMS, Kafka, webhook) trong method `@Transactional` chạy **trước** khi biết transaction có commit không. Commit thất bại (deadlock, vi phạm ràng buộc, timeout) thì bên ngoài đã nhận thông báo cho dữ liệu không tồn tại, và không thu hồi được.

Việc mất được: đẩy ra sau commit (`@TransactionalEventListener(AFTER_COMMIT)`). Việc không được mất: transactional outbox (ghi event vào bảng trong cùng transaction, một relay đẩy đi sau).
:::
::::

::::deep[Bản sau review: code Java chạy được và kết quả kiểm tra]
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

`synchronized` ở đây chỉ giả lập transaction trong demo một process. Trên hệ thống thật, tính đúng đến từ khoá dòng của database và ràng buộc UNIQUE, không phải lock trong JVM (nhiều instance chạy song song).
::::

### Bài 2: Chọn trong ba lời giải AI đề xuất

**Đề:** cho mảng chuỗi chữ thường (tối đa 10^4 chuỗi, mỗi chuỗi tối đa 100 ký tự), gom các chuỗi là đảo chữ (anagram) của nhau thành nhóm, thứ tự tuỳ ý. Ví dụ `["eat","tea","tan","ate","nat","bat"]` cho `[eat, tea, ate]`, `[tan, nat]`, `[bat]`; `[""]` cho `[[""]]`. AI đưa ba lời giải dưới đây cho cùng một đề. Chọn lời giải sẽ merge, viết comment có nhãn cho cả ba.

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

::::deep[Lời giải Bài 2: kết quả chạy và comment cho từng lời giải]
Mình chạy cả ba (kèm bản thứ tư dùng key là mảng đếm 26 chữ cái) trên ví dụ và trên 10.000 chuỗi ngẫu nhiên dài 1–8 ký tự (7.630 nhóm):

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

- **A** — **PRAISE** đúng và dễ đọc, `isAnagram` dùng mảng đếm là O(k). **TODO** độ phức tạp O(n²·k): với n = 10^4 là khoảng 5×10^7 lần so sánh. Đo được 219 ms với chuỗi ngắn, nhưng chuỗi 100 ký tự sẽ chậm hơn nhiều, và nó tăng theo bình phương khi input lớn lên. Đề nghị gom theo key bằng `HashMap` để còn O(n·k log k) hoặc O(n·k).
- **B** — **PRAISE** O(n·k log k), ngắn, đúng với mọi ký tự (không chỉ a–z). **OPTIONAL** với k nhỏ (≤ 100) đây đã là lời giải nên chọn; key đếm 26 chữ cái chỉ đáng khi k lớn.
- **C** — **TODO** sai: hai chuỗi khác chữ cái vẫn có thể cùng tổng (`"ad"` và `"bc"` đều là 197), nên bị gom chung. Hàm băm (tổng) chỉ là điều kiện cần; key của map phải là **dạng chuẩn** (canonical form: một giá trị xác định duy nhất nhóm), như chuỗi đã sắp xếp hay mảng đếm. Thêm test với cặp `["ad","bc"]`.
::::

### Bài 3: Bot review và tác giả cùng muốn fail-open

Sau khi PR case study chuyển sang timeout 2 giây, bot review AI comment: "Đề xuất fail-open khi hết giờ: tỉ lệ thanh toán thành công tăng khoảng 3%". Tác giả đồng ý. Bạn là tech lead: quyết, và viết ADR ngắn.

::::deep[Lời giải Bài 3: giữ fail-closed, ADR-017]
Giữ fail-closed. Con số 3% có thể đúng, nhưng bot không biết bối cảnh: đây là luồng tiền, và fail-open cho kẻ gian một cách qua cửa là làm dịch vụ chống gian lận chậm đi. Cách tăng tỉ lệ thành công mà không mở cửa: xử lý `PENDING_REVIEW` nhanh khi kết quả đến muộn. Ghi lại để lần sau không cãi lại từ đầu:

```markdown
# ADR-017: Timeout của kiểm tra gian lận trên luồng thanh toán đồng bộ

Trạng thái: Đã chấp nhận (2026-11-18)

## Bối cảnh
POST /payments/sync chờ kết quả từ dịch vụ chống gian lận qua Kafka. Thời gian chờ đang lấy từ
spring.data.redis.timeout (300 s). Mục tiêu p99 của endpoint là 2 s; Tomcat có 200 worker thread.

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
::::

## Ghi nhớ

- [ ] Phân loại bất đồng (khẩu vị, đo được, khác ưu tiên) rồi chọn bước nhẹ nhất giải được nó.
- [ ] Hai vòng comment cùng một điểm: nói trực tiếp 15 phút, ghi kết luận vào MR.
- [ ] Định luật Little: thread bận = tốc độ request × thời gian chờ; tính được lúc thread pool cạn.
- [ ] Timeout nghiệp vụ tách khỏi timeout hạ tầng; fail-open hay fail-closed quyết có chủ ý.
- [ ] Nhận ra bẫy Spring: field không `final`, `@SneakyThrows` với `@Transactional`, `LocalDate.now()`.
- [ ] Coi comment của AI reviewer là ý kiến cần kiểm, không để bot làm trọng tài.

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
