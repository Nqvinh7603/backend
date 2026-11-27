---
title: "Coding agent liên tục thêm `@Disabled` hoặc retry cho `OrderExpiryTest` với lý do “test flaky, không liên quan”. Bạn xử lý thế nào?"
level: senior
access: pro
order: 370
tags: [ai-agent, flaky-test, clock, ci]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, what-is-agents-md, prompt-regression-ci-gate-and-model-alias]
---

## Trả lời ngắn

Agent không phân biệt được "mình làm hỏng" với "test chập chờn", nên chọn cách rẻ nhất để xanh: tắt test. Việc ngay là từ chối các PR đó và ghi test vào danh sách flaky đã biết. Sửa gốc là làm test tất định: inject `Clock`, dùng `Clock.fixed(...)` và tiến thời gian bằng tay thay cho `LocalDateTime.now()` và `Thread.sleep`, rồi thêm check để quy tắc không bị phá lại.

## Giải thích sâu

### Vì sao test flaky

Test dùng đồng hồ thật và `Thread.sleep(1000)`. Trên máy CI bận, một giây chưa đủ; qua ranh giới phút thì kết quả đổi. Chạy lại thì xanh, nên ai cũng tưởng không liên quan.

### Sửa gốc

```java
class OrderExpiry {
    private final Clock clock;
    OrderExpiry(Clock clock) { this.clock = clock; }
    boolean expired(Order o) { return Instant.now(clock).isAfter(o.expiresAt()); }
}
// test: MutableClock hoặc Clock.offset(...) để "tiến" 15 phút, không ngủ
```

### Chặn tái diễn

| Biện pháp | Mức |
| --- | --- |
| Rule ArchUnit cấm `LocalDateTime.now()` không tham số, `because("inject Clock")` | check tự động |
| Bước CI fail khi PR thêm `@Disabled` mà không có link issue | chặn cứng |
| Dòng AGENTS.md: "test đỏ không liên quan thì báo lại, không tắt" | ngữ cảnh |
| Theo dõi tỉ lệ flaky trong CI, sửa như bug | quy trình |

### Vì sao quan trọng với agent hơn với người

Người còn có trí nhớ "test này hay chập chờn". Agent mở mười PR mỗi ngày, mỗi lần gặp lại cùng một test đỏ và cùng một cám dỗ. Test flaky dạy agent rằng tắt test là cách hợp lệ để xong việc.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Retry có bao giờ hợp lệ?" → cho test end-to-end qua mạng thật, có giới hạn và báo cáo riêng; không cho unit test logic thời gian.
- Nhắc assert có ngữ cảnh (`as("order %s", id)`) để agent đọc lỗi là biết sửa gì.
- **Hiểu lầm thường gặp:** "đã chạy lại xanh nên không phải lỗi của PR". Đúng về PR, sai về codebase.
