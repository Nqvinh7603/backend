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
    - "Retry làm CI bớt đỏ nhưng test vẫn đọc giờ thật; bug hết hạn thật cũng lọt nếu một lần may xanh."
    - "Sleep lâu hơn làm test chậm, mà CI chậm hơn dự tính thì vẫn đỏ vì giờ thật không kiểm soát được."
    - "Test đỏ vì phụ thuộc giờ thật, nguyên nhân sửa được. Tắt đi là mất luôn phép kiểm logic hết hạn."
---

## Trả lời ngắn

Agent **không phân biệt lỗi thật với test chập chờn**, nên chọn đường rẻ nhất: **tắt test**. Sửa gốc: **inject `Clock`** cho test **tất định**, rồi **CI cấm tắt test**.

```mermaid
flowchart TD
  A["Test dùng giờ thật, sleep"] --> B["Lúc xanh lúc đỏ"]
  B --> C["Agent tắt test cho xanh"]
  C -->|"sửa gốc"| D["Inject Clock,<br/>Clock.fixed"]
  D -->|"chặn tái diễn"| E["ArchUnit + CI chặn"]
```

**3 ý phải nói:**

1. Từ chối PR thêm `@Disabled`.
2. Giờ thật và `sleep` gây chập chờn.
3. Luật phải nằm trong CI, không chỉ trong prompt.

## 1. Vì sao test chập chờn?

Giống hẹn "gặp lúc trời tạnh mưa": hôm tạnh sớm, hôm tạnh muộn, kết quả mỗi lần một khác. Test dùng `LocalDateTime.now()` và `Thread.sleep` phụ thuộc giờ thật và tốc độ máy, nên lúc xanh lúc đỏ.

## 2. Sửa gốc thế nào?

```java
class OrderService { private final Clock clock; ... LocalDateTime.now(clock) ... }
var clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
var service = new OrderService(clock);   // thời gian cố định, test luôn ra một kết quả
```

## 3. Chặn tái diễn bằng gì?

- ArchUnit cấm gọi `LocalDateTime.now()` không truyền `Clock`.
- CI chặn `@Disabled` không kèm mã issue.
- Thêm dòng vào AGENTS.md, nhưng chỉ là nhắc nhở; CI mới là cổng thật.

## Câu hỏi nối tiếp

- **Vì sao với agent nghiêm trọng hơn?** Agent làm nhanh, nhiều PR, tắt test hàng loạt mà không ai để ý.
- **Retry test chập chờn có được không?** Chỉ giấu lỗi, có khi che một bug thật.
- **Bẫy:** "Tăng thời gian `sleep` là hết chập chờn." Chỉ giảm tần suất, test vẫn phụ thuộc tốc độ máy.
