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
    - "Retry chỉ giấu việc test không tất định; bug thật cũng lọt nếu may xanh một lần."
---

## Trả lời ngắn

Coi **giờ hiện tại là một phụ thuộc**: tiêm `Clock`, gọi `Instant.now(clock)`. Production dùng `Clock.systemUTC()`, test dùng **`Clock.fixed(...)`**. Test chạy tức thì, **luôn ra cùng kết quả**.

```mermaid
flowchart TD
  S["OrderService"] -->|"Instant.now(clock)"| C["Clock"]
  C -->|"production"| P["Clock.systemUTC()"]
  C -->|"test"| T["Clock.fixed / đẩy giờ"]
```

**3 ý phải nói:**

1. Logic nghiệp vụ không gọi `now()` trống.
2. Clock là bean Spring, test thay được.
3. Không `Thread.sleep` chờ giờ trôi.

## 1. Viết thế nào?

Giống hẹn giờ trong phòng thí nghiệm: người làm thí nghiệm tự vặn đồng hồ, không ngồi chờ.

```java
@Bean Clock clock() { return Clock.systemUTC(); }

boolean isExpired(Order o) {
    return Instant.now(clock).isAfter(o.createdAt().plus(30, MINUTES));
}

var t0 = Instant.parse("2026-12-09T10:00:00Z");
var svc = new OrderService(Clock.fixed(t0.plus(31, MINUTES), ZoneOffset.UTC));
assertTrue(svc.isExpired(orderCreatedAt(t0)));   // luôn xanh
```

## 2. Ca nào hay sai?

- **Ranh giới**: đúng 30 phút là hết hạn chưa? Viết test cho cả 29:59, 30:00, 30:01.
- **Múi giờ**: `LocalDate.now(clock)` phụ thuộc zone của clock; cố định zone trong test.
- **Cuối tháng, đổi giờ DST**: đặt clock vào 31/1 hay đêm đổi giờ để thử.

## Câu hỏi nối tiếp

- **Chỉ cần thời điểm, không cần zone?** Dùng `InstantSource` (Java 17), hẹp hơn `Clock`.
- **Test cần thời gian trôi?** Viết một clock đẩy tay (`advance(Duration)`) cho test.
- **Bẫy:** "Mock `Instant.now()` bằng Mockito static." Được nhưng che thiết kế; tiêm `Clock` rõ hơn và nhanh hơn.
