---
title: "Làm sao để code review không thành bottleneck và không sa vào tranh cãi format?"
level: senior
access: pro
order: 340
subtopic: code-review
tier: extended
tags: [code-review, ci, team-process]
posts: [code-review-hieu-qua]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for]
quiz:
  question: "Team hay tranh cãi về format và vị trí dấu ngoặc trong code review. Cách xử lý page khuyên là gì?"
  options:
    - "Để senior chốt từng comment format cho dứt tranh cãi"
    - "Bắt buộc sửa mọi comment trước khi được merge"
    - "Đưa format vào CI, góp ý khẩu vị gắn NIT, không chặn merge"
    - "Bỏ code review với mọi PR dưới 100 dòng"
  answer: 2
  why: "Thứ máy kiểm được thì để CI lo (Spotless), góp ý thuần khẩu vị là NIT không chặn merge. Bắt sửa mọi comment hay để người phân xử từng lần chỉ làm review chậm thêm."
  wrong:
    - "Senior thành nút cổ chai mới, và mỗi PR vẫn phải phân xử lại cùng một chuyện mà máy làm được."
    - "Góp ý khẩu vị cũng chặn merge thì review còn chậm hơn, và tranh cãi format càng căng."
    - "PR nhỏ vẫn có thể chứa bug hay lỗ hổng. Bỏ review không giải quyết chuyện format mà mất luôn lớp kiểm tra."
---

## Trả lời ngắn

Ba hướng: **PR nhỏ**, **thời gian phản hồi có mục tiêu và được đo**, và **tự động hoá mọi thứ máy kiểm được**. Góp ý thuần khẩu vị gắn **NIT**, không chặn merge.

```mermaid
flowchart TD
  P["PR chờ 2–3 ngày"] --> M["Đo thời gian tới review đầu"]
  M --> C["Format, lint, ArchUnit vào CI"]
  C --> O["CODEOWNERS, PR dưới 400 dòng"]
  O --> R["Review đầu dưới 1 ngày"]
```

**3 ý phải nói:**

1. Format để máy lo.
2. Đo thời gian chờ review.
3. Góp ý khẩu vị là NIT.

## 1. Vì sao format không nên cãi trong review?

Giống trận bóng có trọng tài: luật việt vị máy đo được thì không ai cãi tay đôi nữa. Formatter (Spotless, Prettier) và lint chạy trong CI; sai format thì CI đỏ, reviewer khỏi nhắc. Luật kiến trúc ("controller không gọi repository") cũng viết thành test (ArchUnit).

## 2. Giảm thời gian chờ thế nào?

- **Đo** thời gian từ lúc mở PR tới review đầu; đặt mục tiêu, ví dụ dưới 1 ngày làm việc.
- **PR nhỏ**, dưới khoảng 400 dòng: đọc nhanh, review kỹ.
- **CODEOWNERS** tự gán đúng người; xoay vòng để không dồn vào một senior.
- Dành giờ cố định trong ngày để review.

## 3. Góp ý thế nào cho khỏi tắc?

Gắn nhãn cho comment:
- **Chặn merge**: bug, bảo mật, sai nghiệp vụ.
- **NIT**: đặt tên, khẩu vị; tác giả tự quyết.
- **Hỏi**: "vì sao chọn cách này?", không ra lệnh.

## Câu hỏi nối tiếp

- **Hai người cãi mãi một comment?** Quá hai lượt thì nói trực tiếp 5 phút; vẫn không xong thì ghi thành quy ước team.
- **PR gấp lúc sự cố?** Cho merge với một người duyệt, review bổ sung sau.
- **Bẫy:** bắt sửa mọi comment, kể cả NIT, trước khi merge: review chậm và mọi người ngại mở PR.
