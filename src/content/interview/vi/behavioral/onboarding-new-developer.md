---
title: "Bạn onboard một dev mới vào team như thế nào?"
level: mid
access: pro
order: 620
subtopic: people
tier: extended
tags: [onboarding, mentoring]
posts: [mentoring-cho-senior-engineer]
related: [mentoring-story-star, giving-critical-feedback-engineer]
quiz:
  question: "Bạn đo việc onboard một dev mới thành công bằng gì?"
  options:
    - "Thời gian tới PR đầu tiên lên production và mức tự chủ"
    - "Số trang tài liệu người đó đọc xong trong tuần đầu"
    - "Số giờ ngồi cùng buddy trong tháng đầu tiên"
    - "Điểm bài kiểm tra kiến thức codebase cuối tháng"
  answer: 0
  why: "Mục tiêu là người mới tự giao giá trị sớm, nên đo bằng thời gian tới PR đầu và mức tự chủ. Số tài liệu đã đọc không cho biết họ đã làm được việc hay chưa."
  wrong:
    - "Đọc xong tài liệu không có nghĩa là làm được việc. Đó là đo đầu vào, không phải kết quả."
    - "Ngồi cùng buddy nhiều giờ có khi là dấu hiệu còn phụ thuộc, không phải đã tự làm được."
    - "Điểm kiểm tra đo trí nhớ về codebase, không đo việc họ giao được thay đổi thật lên production."
---

## Trả lời ngắn

Mục tiêu là người mới **tự giao giá trị càng sớm càng tốt**: môi trường chạy được **ngày đầu**, một PR nhỏ lên production **tuần đầu**, một **buddy** cố định và kế hoạch **30-60-90 ngày**.

```mermaid
flowchart TD
  N["Người mới vào"] --> B["Buddy cố định, 1:1 hằng ngày"]
  B --> E["Setup bằng một lệnh"]
  E -->|"quá 1 ngày là bug team"| F["Sửa script setup"]
  E --> T["Ticket nhỏ chọn sẵn"]
  T --> P["PR lên production"]
  P --> M["Đo: ngày tới PR đầu"]
```

**3 ý phải nói:**

1. Setup xong trong ngày đầu.
2. PR đầu lên production tuần đầu.
3. Đo thời gian tới PR đầu.

## 1. Tuần đầu gồm gì?

Giống đón học sinh chuyển trường: có bạn ngồi cạnh chỉ đường (buddy), có sẵn sách vở, và được làm bài nhỏ ngay để thấy mình theo kịp.
- **Buddy cố định**, nói chuyện 15 phút mỗi ngày.
- **Setup bằng một lệnh** (script, Docker Compose). Mất quá một ngày là **lỗi của team**: người mới sửa luôn script, ghi lại chỗ vướng.
- **Ticket nhỏ chọn sẵn**, đi hết review, CI, deploy để học cả quy trình.

## 2. 30-60-90 ngày là gì?

- **30 ngày**: làm được việc nhỏ trong một module, biết hỏi ai.
- **60 ngày**: tự làm tính năng vừa, tham gia review.
- **90 ngày**: tham gia trực sự cố, góp ý thiết kế.

Xem lại với người mới cuối mỗi mốc, điều chỉnh nếu quá nhanh hoặc chậm.

## 3. Đo thành công thế nào?

- **Số ngày tới PR đầu** lên production.
- Mức **tự chủ**: còn hỏi buddy những gì sau 1 tháng.
- Hỏi người mới: chỗ nào trong tài liệu sai hay thiếu, rồi sửa ngay.

## Câu hỏi nối tiếp

- **Người mới ngại hỏi?** Buddy chủ động hỏi "đang kẹt chỗ nào?" mỗi ngày; nói rõ hỏi là được mong đợi.
- **Team không có thời gian onboard?** Onboard tốt là đầu tư: người mới hiệu quả sớm hơn vài tuần.
- **Bẫy:** đo bằng số trang tài liệu đã đọc; đọc nhiều không có nghĩa là làm được việc.
