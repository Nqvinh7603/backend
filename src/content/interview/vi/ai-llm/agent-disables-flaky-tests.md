---
title: "Coding agent liên tục thêm `@Disabled` hoặc retry cho `OrderExpiryTest` với lý do “test flaky, không liên quan”. Bạn xử lý thế nào?"
level: senior
access: pro_only
order: 760
subtopic: ai-written-code
tags: [ai-agent, flaky-test, clock, ci]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, prompt-regression-ci-gate-and-model-alias]
quiz:
  question: "`OrderExpiryTest` dùng `LocalDateTime.now()` và `Thread.sleep`, lúc xanh lúc đỏ; agent cứ thêm `@Disabled`. Sửa gốc thế nào?"
  options:
    - "Inject `Clock`, test dùng `Clock.fixed(...)` và tiến thời gian bằng tay"
    - "Thêm retry 3 lần cho test để CI bớt đỏ ngẫu nhiên"
    - "Tăng thời gian `Thread.sleep` để test có đủ thời gian chờ"
    - "Chấp nhận `@Disabled` vì test flaky không liên quan tới thay đổi"
  answer: 0
  why: "Test chập chờn vì phụ thuộc giờ thật; inject `Clock` làm test tất định. Retry hay sleep lâu hơn chỉ giấu lỗi, và có thể đang che một bug thật."
  wrong:
    - "Retry làm CI bớt đỏ nhưng test vẫn đọc giờ thật; bug hết hạn thật cũng bị bỏ qua nếu một lần chạy tình cờ xanh."
    - "Sleep lâu hơn làm test chậm, mà CI chậm hơn dự tính thì vẫn đỏ vì giờ thật không kiểm soát được."
    - "Test đỏ vì phụ thuộc giờ thật, nguyên nhân sửa được. Tắt đi là mất luôn phép kiểm logic hết hạn."
---

## Trả lời ngắn

Test này lúc xanh lúc đỏ vì nó đọc giờ thật. Trả PR lại, inject `Clock` để kết quả không đổi, rồi cho CI chặn việc tắt test.

```mermaid
flowchart TD
  A["Test dùng giờ thật, sleep"] --> B["Lúc xanh lúc đỏ"]
  B --> C["Agent tắt test cho xanh"]
  C -->|"sửa gốc"| D["Inject Clock,<br/>Clock.fixed"]
  D -->|"chặn tái diễn"| E["ArchUnit + CI chặn"]
```

**3 ý phải nói:**

1. Trả lại PR thêm `@Disabled`, dù CI xanh.
2. Giờ thật và `sleep` làm test chập chờn.
3. Luật đặt trong CI, prompt chỉ để nhắc.

## 1. Vì sao agent thêm `@Disabled` vào test flaky

Agent sửa đúng việc được giao, kèm một dòng `@Disabled("flaky, unrelated")` trên `OrderExpiryTest`. CI xanh nên rất dễ bấm merge. Nó được giao làm cho CI xanh, và tắt test là đường ngắn nhất.

Câu "không liên quan" thì chưa ai chứng minh. Test đỏ có thể vì chập chờn, cũng có thể vì logic hết hạn hỏng thật. Trả PR lại, bỏ dòng đó rồi mở test ra xem.

## 2. Inject `Clock` để test không phụ thuộc giờ thật

Test cũ tạo đơn, gọi `Thread.sleep` rồi kiểm trạng thái. Code so hạn với `LocalDateTime.now()`, nên hôm nào máy CI bận, thời gian trôi lệch dự tính là đỏ. Cho service nhận `Clock` từ ngoài vào:

```java
class OrderService { private final Clock clock; ... LocalDateTime.now(clock) ... }
var clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
var service = new OrderService(clock);   // thời gian cố định, test luôn ra một kết quả
```

Đơn có hạn 30 phút thì dựng thêm một service với `Clock.offset(clock, Duration.ofMinutes(31))` để kiểm lúc đã quá hạn. Giờ nhảy ngay, test không phải chờ.

## 3. Chặn `@Disabled` và `now()` bằng CI, ArchUnit

ArchUnit cấm gọi `LocalDateTime.now()` mà không truyền `Clock`. Thêm một bước quét, PR nào có `@Disabled` không kèm mã issue thì đỏ. Vẫn nên ghi một dòng vào AGENTS.md, nhưng agent có thể bỏ qua nó, còn CI thì không.

## Câu hỏi nối tiếp

- **Vì sao với agent thì đáng lo hơn?** Agent mở nhiều PR trong một ngày, test bị tắt dần mà không ai để ý.
- **Cho test chạy lại ba lần được không?** Chỉ cần may xanh một lần là qua, nên lỗi hết hạn thật cũng lọt theo.
- **Bẫy:** Tăng `sleep` từ 1 lên 5 giây thì test đỏ thưa hơn và chậm hơn bốn giây mỗi lần chạy, còn nguyên nhân vẫn ở đó.
