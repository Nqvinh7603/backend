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
  question: "Team hay tranh cãi về format và vị trí dấu ngoặc trong code review. Nên xử lý thế nào?"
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

Giữ PR nhỏ, đặt mục tiêu thời gian review và đo nó, để CI kiểm mọi thứ máy kiểm được. Góp ý khẩu vị gắn NIT, không chặn merge.

```mermaid
flowchart TD
  P["PR chờ 2–3 ngày"] --> M["Đo thời gian tới review đầu"]
  M --> C["Format, lint, ArchUnit vào CI"]
  C --> O["CODEOWNERS, PR dưới 400 dòng"]
  O --> R["Review đầu dưới 1 ngày"]
```

**3 ý phải nói:**

1. Format, lint chạy trong CI.
2. Đo thời gian chờ review đầu.
3. NIT thì tác giả tự quyết.

## 1. Đưa format và luật kiến trúc vào CI

PR sửa phí vận chuyển có 14 comment, 11 cái về dấu ngoặc và thứ tự import. Ba comment còn lại mới nói tới công thức tính phí, và rất dễ bị trôi.

Cho Spotless hoặc Prettier cùng lint chạy trong CI, sai format thì CI đỏ, reviewer không cần nhắc nữa. Luật như "controller không gọi repository" cũng viết được thành test bằng ArchUnit.

## 2. Giảm thời gian từ lúc mở PR tới review đầu

PR chờ hai, ba ngày thì tác giả đã sang việc khác, quay lại phải đọc từ đầu. Đo khoảng chờ này rồi đặt mục tiêu, ví dụ dưới một ngày làm việc. Để đạt mục tiêu:

- Giữ PR dưới khoảng 400 dòng để đọc một lượt là xong.
- Dùng CODEOWNERS để tự gán người review, xoay vòng cho khỏi dồn vào một senior.
- Mỗi người dành một khung giờ cố định trong ngày để review.

## 3. Phân biệt comment chặn merge và NIT

Bug, lỗ hổng bảo mật và sai nghiệp vụ thì phải sửa mới được merge. Tên biến hay cách viết theo sở thích thì ghi `NIT:` ở đầu, tác giả sửa hay không đều được. Chưa hiểu thì hỏi "vì sao chọn cách này?".

## Câu hỏi nối tiếp

- **Hai người tranh luận mãi một comment thì sao?** Quá hai lượt thì nói trực tiếp 5 phút, rồi ghi thành quy ước team.
- **PR gấp lúc có sự cố?** Cho merge với một người duyệt, review bổ sung sau.
- **Bẫy:** Bắt sửa cả NIT mới cho merge. PR nằm chờ lâu hơn, và mọi người gom việc thành PR lớn để đỡ phải mở nhiều lần.
