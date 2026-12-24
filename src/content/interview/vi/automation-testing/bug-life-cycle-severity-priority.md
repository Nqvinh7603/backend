---
title: "Vòng đời của bug gồm những trạng thái nào? Severity và priority khác nhau ra sao?"
level: junior
access: free
order: 140
subtopic: manual-basics
tags: [bug-life-cycle, severity, priority, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [writing-good-bug-report, smoke-sanity-regression-testing]
quiz:
  question: "Logo công ty trên trang chủ bị sai màu ngay trước buổi ra mắt với khách. Severity và priority nào hợp lý?"
  options:
    - "Severity cao, priority cao"
    - "Severity cao, priority thấp"
    - "Severity thấp, priority cao"
    - "Severity thấp, priority thấp"
  answer: 2
  why: "Severity đo mức hỏng của hệ thống: logo sai màu không làm hỏng chức năng nào nên thấp. Priority đo mức cần sửa gấp theo kinh doanh: sắp gặp khách nên cao."
  wrong:
    - "Sửa gấp là đúng, nhưng logo sai màu không làm hỏng chức năng nào nên severity không cao."
    - "Ngược cả hai: không chức năng nào hỏng nên severity thấp, còn sắp gặp khách nên phải sửa gấp."
    - "Severity thấp là đúng, nhưng buổi ra mắt với khách sắp diễn ra nên priority phải cao."
---

## Trả lời ngắn

Bug đi từ **New** → **Assigned** → **Fixed** → **Retest** → **Closed**, hoặc **Reopened** nếu còn lỗi. **Severity** là mức hỏng về kỹ thuật (tester đánh giá). **Priority** là mức cần sửa gấp (PO quyết).

```mermaid
flowchart LR
  N["New"] --> A["Assigned"] --> F["Fixed"] --> R["Retest"]
  R -->|"đạt"| C["Closed"]
  R -->|"còn lỗi"| O["Reopened"] --> A
  N -->|"không phải bug, trùng"| X["Rejected"]
```

**3 ý phải nói:**

1. Tester đóng bug sau khi test lại, không phải dev.
2. Severity: hỏng nặng cỡ nào.
3. Priority: sửa trước hay sau.

## 1. Bốn tổ hợp

| | Priority cao | Priority thấp |
|---|---|---|
| Severity cao | thanh toán lỗi | crash ở tính năng hiếm ai dùng |
| Severity thấp | sai logo trước buổi demo | lỗi chính tả trang trợ giúp |

## 2. Trạng thái khác hay gặp

- **Deferred**: để bản sau, có lý do.
- **Duplicate**: trùng bug có sẵn, dẫn link.
- **Cannot reproduce**: cần thêm bước, dữ liệu, log.

## Câu hỏi nối tiếp

- **Dev nói "not a bug"?** Đối chiếu đặc tả; mơ hồ thì hỏi PO, đừng cãi cảm tính.
- **Bug mở lại nhiều lần nói lên gì?** Sửa vội, thiếu test tái hiện, hoặc báo bug chưa rõ.
- **Bẫy:** cho rằng severity cao luôn sửa trước. Thứ tự sửa theo priority do kinh doanh quyết.
