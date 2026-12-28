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

Scrum có 5 sự kiện: Sprint (tối đa một tháng) chứa bốn sự kiện trong bảng. Definition of Done (DoD) là tiêu chí chung cho mọi story.

| Sự kiện | Để làm gì |
|---|---|
| Sprint Planning | chọn việc và mục tiêu sprint |
| Daily Scrum (15 phút) | xem tiến độ, gỡ vướng |
| Sprint Review | demo cho stakeholder, lấy góp ý |
| Retrospective | team cải tiến cách làm |

**3 ý phải nói:**

1. Sprint cũng là một sự kiện.
2. DoD áp cho mọi story.
3. Thiếu một tiêu chí là chưa done.

## 1. Một Sprint hai tuần đi qua các sự kiện nào

Sáng thứ Hai, team họp Sprint Planning, chốt mục tiêu "khách huỷ được đơn" và chọn story. Mỗi ngày dev chỉnh kế hoạch ở Daily Scrum. Cuối tuần thứ hai, team nhận góp ý ở Sprint Review, rồi chọn một điểm cần cải tiến ở Retrospective.

## 2. DoD của một team backend

Story "huỷ đơn" demo được trên máy dev nhưng chưa có test, chưa review thì chưa done theo danh sách này:

- Code đã review, CI xanh cả unit test và integration test.
- Đạt acceptance criteria của story.
- Migration đã chạy thử trên staging.
- Có log, metric cho luồng mới; tài liệu API cập nhật.
- Đã deploy lên staging và kiểm lại.

Scrum không tính "xong 80%". Story chưa đạt DoD thì quay về Product Backlog, chưa có điểm.

## 3. Acceptance criteria riêng từng story, DoD dùng chung

"Huỷ đơn trước khi giao thì được hoàn tiền" là acceptance criteria của riêng story huỷ đơn. "Có test, đã review" là DoD, story nào cũng phải đạt. Đủ cả hai mới xong.

## Câu hỏi nối tiếp

- **Backlog refinement có phải sự kiện không?** Không, đó là việc làm thường xuyên để chia nhỏ story.
- **Daily Scrum có phải buổi báo cáo cho sếp không?** Không, dev dùng nó để phối hợp với nhau.
- **Bẫy:** Dời test sang sprint sau mà vẫn tính story là done. Velocity cao hơn thực tế, còn test thường không ai viết.
