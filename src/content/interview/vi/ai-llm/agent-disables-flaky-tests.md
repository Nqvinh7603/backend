---
title: "Coding agent liên tục thêm `@Disabled` hoặc retry cho `OrderExpiryTest` với lý do “test flaky, không liên quan”. Bạn xử lý thế nào?"
level: senior
access: pro
order: 750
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
---

## Trả lời ngắn

Agent **không phân biệt được lỗi thật với test chập chờn**, nên chọn đường rẻ nhất để xanh: **tắt test**. Sửa gốc là làm test **tất định** bằng cách **inject `Clock`**, rồi **thêm check tự động** để không ai tắt test được nữa.

```mermaid
flowchart TD
  A["Test dùng giờ thật, sleep"] --> B["Lúc xanh lúc đỏ"]
  B --> C["Agent tắt test cho xanh"]
  C -->|"sửa gốc"| D["Inject Clock,<br/>Clock.fixed"]
  D -->|"chặn tái diễn"| E["ArchUnit + CI chặn"]
```

**3 ý phải nói:**

1. Việc ngay: **từ chối PR tắt test**, ghi test vào **danh sách flaky đã biết**; flaky test là bug, đo và sửa.
2. Gốc là **giờ thật và `Thread.sleep`**: inject **`Clock`**, dùng `Clock.fixed(...)` và tiến thời gian bằng tay.
3. Chặn bằng **cổng tự động**: ArchUnit cấm `LocalDateTime.now()`, CI chặn `@Disabled` không kèm issue, thêm dòng AGENTS.md.

## 1. Vì sao test chập chờn?

- Test dùng **đồng hồ thật** và `Thread.sleep(1000)`.
- CI bận thì một giây chưa đủ; qua **ranh giới phút** thì kết quả đổi.
- Chạy lại thì xanh, nên ai cũng tưởng không liên quan.

## 2. Sửa gốc thế nào?

```java
class OrderExpiry {
    private final Clock clock;
    OrderExpiry(Clock clock) { this.clock = clock; }
    boolean expired(Order o) { return Instant.now(clock).isAfter(o.expiresAt()); }
}
// test: MutableClock hoặc Clock.offset(...) để "tiến" 15 phút, không ngủ
```

## 3. Chặn tái diễn bằng gì?

| Biện pháp | Mức |
|---|---|
| ArchUnit cấm `LocalDateTime.now()` không tham số, `because("inject Clock")` | Check tự động |
| CI fail khi PR thêm `@Disabled` không kèm link issue | Chặn cứng |
| AGENTS.md: "test đỏ không liên quan thì báo lại, không tắt" | Ngữ cảnh |
| Theo dõi tỉ lệ flaky trong CI, sửa như bug | Quy trình |

## 4. Vì sao với agent nghiêm trọng hơn với người?

- Người **nhớ** "test này hay chập chờn".
- Agent mở **mười PR mỗi ngày**, lần nào cũng gặp lại cùng test đỏ và cùng cám dỗ.
- Test flaky **dạy agent** rằng tắt test là cách hợp lệ để xong việc.

## Câu hỏi nối tiếp

- **Retry test có bao giờ hợp lệ?** Cho test end-to-end qua mạng thật, có giới hạn và báo cáo riêng; không cho unit test logic thời gian.
- **Giúp agent tự sửa đúng?** Assert có ngữ cảnh (`as("order %s", id)`) để đọc lỗi là biết sửa gì.
- **Bẫy:** "Chạy lại xanh nên không phải lỗi của PR." Đúng về PR, sai về codebase.

::::deep[Vì sao check tự động mạnh hơn dòng hướng dẫn]
Dòng trong AGENTS.md là **ngữ cảnh**: agent có thể đọc rồi vẫn quên khi bị kẹt. ArchUnit và bước CI là **cổng**: vi phạm thì build đỏ, kèm thông báo lỗi nói rõ cách sửa ("inject Clock"). Agent đọc lỗi build rất tốt, nên thông báo lỗi tốt chính là hướng dẫn hiệu quả nhất. Thứ tự ưu tiên: check chặn cứng > check cảnh báo > tài liệu.
::::
