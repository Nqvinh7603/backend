---
title: "Code review: giải quyết bất đồng (cả với AI reviewer) và một buổi review mẫu"
description: "Khi reviewer, tác giả và bot review không đồng ý: phân loại bất đồng, đi từ ý kiến sang số đo (định luật Little), leo thang và disagree-and-commit kèm ADR, qua case study chờ kiểm tra gian lận 5 phút. Người vẫn giữ quyết định nào khi AI review lượt đầu, kèm buổi review mẫu luồng đặt phòng Spring Boot."
date: 2026-11-18
area: work
level: senior
access: pro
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
- Định luật Little: thread bận = tốc độ request × thời gian chờ. 200 thread, chờ 5 giây thì 40 request/giây là hết.
- Comment của AI reviewer là một ý kiến có lý lẽ, không phải phán quyết; người chọn và chịu trách nhiệm.
- Comment `TODO` tốt luôn có hậu quả cụ thể và cách sửa.

**Đọc tiếp nếu:** một PR của bạn từng nằm cả tuần vì hai người (hoặc một người và một bot) không chịu nhau.
:::

::::sheet
### Các bước giải quyết bất đồng trong review
Khi hai bên không đồng ý, hãy tìm dữ kiện thay vì tranh luận tiếp bằng ý kiến. Sau hai vòng comment về cùng một điểm thì nói trực tiếp 15 phút.

- Mỗi bên tóm lại ý bên kia cho đến khi đúng
- Viết ưu nhược từng phương án, thống nhất ưu tiên của team
- Đo hoặc làm PoC khi giả định kiểm chứng được
- Leo thang nếu cần, rồi **disagree and commit** và ghi ADR

### Tính số thread bận bằng định luật Little
Theo **định luật Little**, số thread đang bận bằng tốc độ request nhân thời gian chờ. Một endpoint chờ lâu có thể chiếm hết thread của cả service.

| Thời gian chờ | Hết 200 thread Tomcat ở mức |
| --- | --- |
| 5 giây | 40 request/giây |
| 5 phút | Dưới 1 request/giây |

### Timeout nghiệp vụ, fail-open và fail-closed
Timeout nghiệp vụ được đặt theo SLA và tách khỏi timeout của Redis. Team phải quyết định trước khi hết giờ thì **fail-open** hay **fail-closed**.

```mermaid
flowchart TD
  A["Chờ kiểm tra gian lận"] --> B{"Quá 2–3 giây?"}
  B -->|không| C["Trả kết quả"]
  B -->|có, tiền| D["Fail-closed: PENDING_REVIEW"]
  B -->|có, tính năng phụ| E["Fail-open: bỏ qua"]
```

### Lỗi chặn merge trong luồng đặt phòng
Code có các lỗi sau vẫn biên dịch được và đọc qua thấy đúng, nên reviewer cần chủ động tìm.

| Code | Hậu quả |
| --- | --- |
| Field không `final` + `@RequiredArgsConstructor` | NPE ở request đầu tiên |
| `request_id` không UNIQUE | Retry tạo booking trùng |
| `@SneakyThrows` + `@Transactional` | Gặp checked exception, transaction vẫn commit |
| Khoá dòng không `ORDER BY` | Có thể deadlock |

### Cách viết comment TODO
Mỗi comment `TODO` nêu hậu quả cụ thể và cách sửa, để tác giả không phải đoán reviewer muốn gì.

```text
TODO: TTL bị nhân 1000 hai lần, khoá 30 giây
thành khoá 8 tiếng. Dùng Duration thay vì
nhân tay.
```

### Ghi nhớ
- Chọn phương án hợp với bối cảnh của team.
- Ghi kết luận vào MR cho người đọc sau.
- Giao dịch tiền thường chọn fail-closed.
- Gửi email, event Kafka sau commit, event không được mất thì dùng outbox.
### Điểm phỏng vấn
- Bất đồng trong review kéo dài thì làm gì? → Nói trực tiếp, đo, leo thang nếu cần, rồi ghi ADR.
- Vì sao endpoint chờ lâu nguy hiểm? → Mỗi request giữ một thread, nên ít request cũng đủ dùng hết thread.
- Chọn fail-open hay fail-closed? → Theo rủi ro, thanh toán thì fail-closed, tính năng phụ thì fail-open.
### Lỗi thường gặp
- Lấy `spring.data.redis.timeout` làm thời gian chờ nghiệp vụ.
- Dùng `LocalDate.now()` theo múi giờ JVM thay vì múi giờ homestay.
- Viết "chỗ này chưa ổn" mà không nêu hậu quả và cách sửa.
::::

## Tình huống: PR thanh toán chờ kiểm tra gian lận 5 phút

Một PR thanh toán cho request chờ kết quả kiểm tra gian lận tới 300.000 ms. Reviewer chặn merge, tác giả không đồng ý, còn bot review AI gợi ý "tăng timeout để giảm lỗi". Sau ba vòng comment và 9 ngày, PR vẫn chưa merge.

## Ba loại bất đồng trong code review và cách giải quyết

Hai bên đang tranh luận bằng ý kiến, trong khi họ cần dữ kiện hoặc một ưu tiên chung. Hãy tìm dữ kiện trước, rồi chốt một quyết định mà cả nhóm làm theo, kể cả người không đồng ý (disagree and commit), và ghi lại bằng ADR.

| Loại bất đồng | Dấu hiệu | Cách giải |
| --- | --- | --- |
| Sở thích cá nhân | đặt tên, cách viết vòng lặp | `NIT`, hoặc đưa thành luật formatter/linter |
| Giả định đo được | "chậm", "không chịu tải" | đo, load test, PoC nhỏ |
| Khác ưu tiên | đúng hạn hay an toàn, nhanh hay rẻ | xác lập bối cảnh, leo thang, ghi ADR |

### Khi nào trả lời trong MR, nói trực tiếp, đo hoặc leo thang

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Trả lời trong MR | lần đầu, điểm nhỏ, cần bản ghi | đã hai vòng cùng một điểm |
| Nói trực tiếp 15 phút | sau hai vòng; hiểu lầm về mục đích | thiếu số liệu |
| Đo, PoC | giả định kiểm chứng được trong vài giờ | khác ưu tiên: số đo không trả lời "nên ưu tiên gì" |
| Leo thang | khác ưu tiên, hai bên đã viết rõ phương án | còn chưa nghe hết ý bên kia |
| Làm theo bot AI | gợi ý khớp chuẩn team, có test chứng minh | cần bối cảnh bot không có: SLA, rủi ro tiền, ADR cũ |

## Timeout nghiệp vụ trong Java với completeOnTimeout

Tính bằng định luật Little trước khi tranh luận: Tomcat có 200 worker thread, mỗi request chờ 5 giây thì 40 request/giây là hết thread. Team quyết định đặt một timeout nghiệp vụ riêng dài 2 giây, hết giờ thì trả `PENDING_REVIEW`.

```java
@ConfigurationProperties("payment.fraud-check")
record FraudCheckProperties(Duration timeout) {}          // payment.fraud-check.timeout=2s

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
// gian lận trả sau 100 ms: APPROVED; sau 5 giây: PENDING_REVIEW ở giây thứ 2,1
```

Ngôn ngữ khác: Go dùng `context.WithTimeout`; Node.js dùng `AbortSignal.timeout()`.

::::deep[Fail-open hay fail-closed, và timeout mượn của hạ tầng]
- **Fail-open**: dependency lỗi thì cho qua (gợi ý sản phẩm, thống kê). **Fail-closed**: chưa chắc thì không duyệt (thanh toán, phân quyền). Đây là quyết định nghiệp vụ, không phải của bot.
- 300.000 ms ban đầu là timeout của **Redis client** bị dùng làm timeout nghiệp vụ. Timeout hạ tầng (kết nối, đọc socket) và timeout nghiệp vụ ("khách chờ được bao lâu") là hai số khác nhau, cần hai tên khác nhau.
- Khi người bất đồng là junior: hỏi lý do trước, cho họ tự đo; quyết định vẫn ghi vào MR.
::::

## Dùng AI khi có bất đồng trong code review

Bạn có thể giao cho AI việc tóm tắt lập luận của mỗi bên, lập bảng ưu nhược, viết script load test và soạn nháp ADR. Người trong team vẫn quyết định ưu tiên, hành vi khi lỗi, việc giữ hay đổi ADR cũ, và là người approve.

Khi AI tham gia tranh luận, hãy kiểm các điểm sau:

- [ ] Gợi ý của bot được xử lý như comment `OPTIONAL`, trừ khi người duyệt nâng lên `TODO`.
- [ ] Số liệu AI đưa (thread, latency, tải) đã được đo hoặc tính lại.
- [ ] Gợi ý "tăng timeout", "retry thêm", "fail-open" được kiểm với SLA và rủi ro tiền.
- [ ] ADR do AI soạn có phương án bị loại, lý do và điều kiện xem lại.

## Bài tập

### Bài 1: Duyệt luồng đặt phòng do agent viết

Agent mở PR "Booking v2, test xanh" (Spring Boot, PostgreSQL). Tìm các lỗi chặn merge, viết `TODO` có hậu quả và cách sửa.

```java
@SneakyThrows
@Transactional                                   // jakarta.transaction.Transactional
public BookingResponse execute(BookingRequest request) {
    if (request.checkin().isBefore(LocalDate.now())) throw new InvalidDatesException();
    List<HomestayAvailability> nights = availabilityRepo.lockNights(   // PESSIMISTIC_WRITE,
            request.homestayId(), request.checkin(), request.checkout()); // không ORDER BY
    Booking booking = bookingRepo.save(Booking.from(request, nights));  // request_id không UNIQUE
    emailService.sendConfirmation(booking);
    kafka.send("booking-created", booking.id());
    return BookingResponse.of(booking);
}
```

::::deep[Lời giải Bài 1]
| Chỗ | Hậu quả | Đề nghị |
| --- | --- | --- |
| `@SneakyThrows` + `jakarta.transaction.Transactional` | checked exception không rollback: transaction vẫn **commit** | bỏ `@SneakyThrows`, hoặc `rollbackOn = Exception.class` |
| Email, Kafka trong transaction | commit lỗi vẫn có email cho booking không tồn tại | `@TransactionalEventListener(AFTER_COMMIT)`; event không được mất thì outbox |
| `request_id` không UNIQUE | client retry tạo hai booking | `UNIQUE (request_id)`, trùng thì trả booking cũ |
| Khoá đêm không `ORDER BY` | hai booking chồng ngày khoá khác thứ tự: deadlock, lỗi 500 | `ORDER BY ha.date` |
| `LocalDate.now()` | server UTC: từ 0h tới 7h sáng giờ Việt Nam nhận check-in ngày đã qua | inject `Clock`, tính theo múi giờ homestay |

Mỗi dòng viết thành một comment `TODO`: hậu quả cụ thể trước, cách sửa sau. Kèm một `PRAISE` cho bảng availability một dòng mỗi đêm cộng khoá dòng.
::::

### Bài 2: Trả lời bot đề nghị tăng timeout và fail-open

Trên PR thanh toán đã đặt timeout 2 giây, bot review AI comment: "Timeout 2 giây có thể làm tăng tỉ lệ `PENDING_REVIEW`. Đề xuất tăng lên 10 giây và fail-open (`APPROVED`) khi hết giờ để không chặn khách." Tác giả muốn làm theo. Bạn trả lời thế nào?

::::deep[Lời giải Bài 2]
- Tách hai ý: **thời lượng timeout** là giả định đo được; **fail-open** là khác ưu tiên.
- Đo: p99 của dịch vụ gian lận là bao nhiêu? Nếu p99 là 800 ms thì 2 giây đã đủ. Nếu mỗi request chờ 10 giây, 200 thread chỉ phục vụ được 20 request/giây.
- Fail-open trên thanh toán là quyết định rủi ro tiền: cần product owner hoặc tech lead quyết, ghi ADR. Bot không biết tỉ lệ gian lận hay chi phí chargeback.
- Trả lời bot như một comment `OPTIONAL`: cảm ơn, ghi lại lý do không làm, và mở ticket theo dõi tỉ lệ `PENDING_REVIEW` trên dashboard.
::::

## Tóm tắt

- Phân loại bất đồng: sở thích cá nhân, giả định đo được, khác ưu tiên.
- Hai vòng cùng một điểm thì nói trực tiếp; kết luận ghi vào MR.
- Dùng định luật Little để tính timeout thay vì tranh luận bằng cảm tính.
- Bot AI là một ý kiến; người quyết hành vi khi lỗi và chịu trách nhiệm.
- `TODO` có hậu quả cụ thể và cách sửa.

Đọc thêm: [Code review hiệu quả](/posts/code-review-hieu-qua).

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
