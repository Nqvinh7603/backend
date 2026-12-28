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

Giúp người mới tự làm được việc sớm: chạy được app ngày đầu, một PR nhỏ lên production tuần đầu, có buddy và mốc 30-60-90 ngày.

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

1. Setup bằng một lệnh.
2. Ticket nhỏ đi hết quy trình.
3. Đo số ngày tới PR đầu.

## 1. Ngày đầu chạy được app bằng một lệnh

9 giờ sáng, người mới clone repo và chạy script setup. Script báo lỗi vì cần một biến môi trường mà chỉ người cũ biết. Setup quá một ngày là lỗi của team, nên cùng họ sửa luôn script cho người vào sau.

Buddy nên là một người cố định, mỗi ngày dành 15 phút hỏi "đang kẹt chỗ nào?". Người mới thường ngại hỏi trước.

## 2. Tuần đầu đưa một PR nhỏ lên production

Chọn sẵn ticket trước ngày họ vào, ví dụ sửa một thông báo lỗi. Code chỉ vài dòng, nhưng họ phải đi qua review, CI, deploy và xem log sau khi lên. Tới ticket sau, họ chỉ còn phải lo phần nghiệp vụ.

## 3. Kế hoạch 30-60-90 ngày và cách đo

- 30 ngày: làm việc nhỏ trong một module, biết hỏi ai.
- 60 ngày: tự làm tính năng vừa, tham gia review.
- 90 ngày: tham gia trực sự cố, góp ý thiết kế.

Cuối mỗi mốc, cùng họ xem lại và chỉnh kế hoạch. Hai thứ đáng theo dõi là số ngày tới PR đầu trên production và những việc còn phải hỏi buddy sau một tháng. Hỏi thêm tài liệu nào sai hay thiếu, rồi sửa ngay.

## Câu hỏi nối tiếp

- **Team không có thời gian onboard thì sao?** Giữ lại ba thứ rẻ nhất: buddy 15 phút mỗi ngày, script setup, một ticket chọn sẵn.
- **PR đầu bị chậm thì xem gì?** Xem kẹt ở setup, chờ review hay ticket quá lớn, rồi sửa đúng bước đó.
- **Bẫy:** Giao một tuần chỉ đọc tài liệu rồi đếm số trang. Tới ticket đầu tiên họ vẫn chưa biết chạy test hay deploy.
