---
title: "Scrum có những sự kiện nào, và Definition of Done của team bạn gồm những gì?"
level: junior
access: pro
order: 510
subtopic: estimation
tier: extended
tags: [scrum, agile, definition-of-done, sprint]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, ci-required-checks-block-merge, code-review-purpose-pr-preparation]
quiz:
  question: "Story đã code xong và demo chạy trên máy dev, nhưng chưa có test và chưa review. Theo Definition of Done của đa số team, story này?"
  options:
    - "Done, vì PO đã xem demo"
    - "Chưa done, vì chưa đạt đủ tiêu chí chung như test và review"
    - "Done 80%, được tính 80% story point"
    - "Done, test bổ sung ở sprint sau"
  answer: 1
  why: "Definition of Done là chuẩn chất lượng chung cho mọi việc: chưa qua test, review thì chưa done, không có \"gần xong\". Dời test sang sprint sau là nợ ẩn mà velocity không phản ánh."
  wrong:
    - "Demo chạy trên máy dev chưa đạt các tiêu chí chung. PO xem demo không thay được test và review."
    - "Scrum không tính done theo phần trăm: story hoặc đạt Definition of Done, hoặc chưa, và chưa thì không được điểm."
    - "Dời test sang sprint sau là nợ ẩn: velocity sprint này bị thổi lên và test đó thường không bao giờ được viết."
---

## Trả lời ngắn

Scrum có 5 sự kiện, đều nằm trong một **Sprint** (tối đa một tháng, thường 2 tuần). **Definition of Done** là danh sách tiêu chí **chung cho mọi việc**: chưa đạt hết thì chưa xong.

| Sự kiện | Để làm gì |
|---|---|
| Sprint Planning | chọn việc và mục tiêu sprint |
| Daily Scrum (15 phút) | xem tiến độ, gỡ vướng |
| Sprint Review | demo cho stakeholder, lấy góp ý |
| Retrospective | team cải tiến cách làm |

**3 ý phải nói:**

1. Mọi sự kiện nằm trong Sprint.
2. DoD áp cho mọi story.
3. Chưa qua test thì chưa done.

## 1. Một DoD cho team backend

Giống checklist trước khi máy bay cất cánh: không phi công nào bỏ qua dù đang vội.

- Code đã review, CI xanh (unit test và integration test).
- Đạt acceptance criteria của story.
- Migration database đã chạy thử trên staging.
- Log, metric cho luồng mới; tài liệu API cập nhật.
- Deploy lên staging và kiểm lại.

## 2. DoD khác acceptance criteria thế nào?

- **Acceptance criteria**: riêng từng story, "huỷ đơn trước khi giao thì hoàn tiền".
- **DoD**: chung cho mọi story, "có test, đã review, đã lên staging".
- Story chỉ xong khi đạt **cả hai**.

## Câu hỏi nối tiếp

- **Backlog refinement là sự kiện?** Không, đó là hoạt động liên tục để làm rõ và chia nhỏ việc.
- **Daily Scrum là báo cáo cho sếp?** Không; là để dev phối hợp, ai cần bàn sâu thì bàn sau buổi.
- **Bẫy:** "Code xong là done, test để QA lo." DoD có test thì phần đó là việc của cả team, tính trong story.
