---
title: "Test code có dùng LocalDateTime.now() thế nào để không phụ thuộc giờ chạy?"
level: mid
access: pro
order: 160
subtopic: unit-tests
tier: extended
tags: [clock, java-time, unit-test, flaky-test]
posts: [datetime-timezone-cho-backend, unit-test-junit-5-va-mockito]
related: [junit5-parameterized-tests, unit-test-aaa-junit5, agent-disables-flaky-tests, java-time-vs-legacy-date]
quiz:
  question: "`isExpired()` gọi `Instant.now()` bên trong. Test kiểm \"đơn hết hạn sau 30 phút\" lúc xanh lúc đỏ. Sửa gốc thế nào?"
  options:
    - "Thêm `Thread.sleep(30 * 60 * 1000)` để chờ đủ 30 phút thật"
    - "Đánh dấu `@Disabled` vì test phụ thuộc thời gian là test xấu"
    - "Tiêm `Clock` vào class, gọi `Instant.now(clock)`; test dùng `Clock.fixed` rồi đẩy giờ"
    - "Chạy lại test 3 lần, xanh một lần là được"
  answer: 2
  why: "Giờ là một phụ thuộc như DB: tiêm `Clock` thì test tự đặt và đẩy thời gian, chạy tức thì và luôn ra cùng kết quả. Sleep, tắt test hay retry chỉ che lỗi."
  wrong:
    - "Mỗi lần chạy mất 30 phút mà code vẫn đọc giờ thật, nên sát mốc 30 phút vẫn lúc xanh lúc đỏ."
    - "Tắt test là bỏ luôn việc kiểm logic hết hạn. Phụ thuộc giờ sửa được, không phải lý do để bỏ test."
    - "Retry chỉ giấu việc test không tất định; bug thật cũng bị bỏ qua nếu một lần chạy tình cờ xanh."
---

## Trả lời ngắn

Coi giờ hiện tại là một phụ thuộc: tiêm `Clock` vào class và gọi `Instant.now(clock)`. Production dùng `Clock.systemUTC()`, test dùng `Clock.fixed(...)`, nên chạy lúc nào cũng ra cùng kết quả.

```mermaid
flowchart TD
  S["OrderService"] -->|"Instant.now(clock)"| C["Clock"]
  C -->|"production"| P["Clock.systemUTC()"]
  C -->|"test"| T["Clock.fixed / đẩy giờ"]
```

**3 ý phải nói:**

1. Code nghiệp vụ không gọi `now()` thiếu tham số.
2. `Clock` là bean Spring, test thay được.
3. Không dùng `Thread.sleep` để chờ giờ trôi.

## 1. Test đơn hết hạn sau 30 phút bằng `Clock.fixed`

Đơn tạo lúc 10:00, quá 10:30 là hết hạn. Nếu `isExpired` tự đọc giờ máy, test phải chờ nửa tiếng hoặc chỉnh lùi giờ tạo đơn, và kết quả sát mốc sẽ tuỳ máy chạy nhanh hay chậm. Khi service nhận `Clock`, test đặt luôn giờ là 10:31:

```java
@Bean Clock clock() { return Clock.systemUTC(); }

boolean isExpired(Order o) {
    return Instant.now(clock).isAfter(o.createdAt().plus(30, MINUTES));
}

var t0 = Instant.parse("2026-12-09T10:00:00Z");
var svc = new OrderService(Clock.fixed(t0.plus(31, MINUTES), ZoneOffset.UTC));
assertTrue(svc.isExpired(orderCreatedAt(t0)));   // luôn xanh
```

## 2. Mốc đúng 30 phút và múi giờ của `Clock`

`isAfter` trả `false` khi hai thời điểm bằng nhau, nên đơn đúng 30:00 vẫn còn hạn. Viết đủ ba test ở 29:59, 30:00 và 30:01 để ai đổi phép so sánh thì test đỏ.

`LocalDate.now(clock)` còn phụ thuộc zone của clock. Lúc 18:00 UTC ngày 9/12, ở Việt Nam đã là 1 giờ sáng ngày 10/12, nên cùng một thời điểm ra hai ngày khác nhau. Trong test phải ghi rõ zone. Hai ngày nữa đáng thử là 31/1, khi cộng thêm một tháng, và đêm đổi giờ DST nếu có khách ở nước dùng DST.

## Câu hỏi nối tiếp

- **Chỉ cần thời điểm, không cần zone?** Dùng `InstantSource` (Java 17), hẹp hơn `Clock`.
- **Test cần thời gian trôi giữa chừng?** Viết một clock cho test có method `advance(Duration)` để tự đẩy giờ.
- **Bẫy:** Mockito mock được static `Instant.now()`, nhưng class vẫn giấu việc nó phụ thuộc giờ và test nào cũng phải mock lại. Tiêm `Clock` rõ hơn và chạy nhanh hơn.
