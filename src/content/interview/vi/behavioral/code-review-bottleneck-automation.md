---
title: "Làm sao để code review không thành nút cổ chai và không sa vào tranh cãi format?"
level: senior
access: pro
order: 330
subtopic: code-review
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
---

## Trả lời ngắn

Ba hướng: **PR nhỏ**, **thời gian phản hồi có mục tiêu và được đo**, và **tự động hoá mọi thứ máy kiểm tra được**. Góp ý thuần khẩu vị là **NIT**, không chặn merge, nên không cần cãi từng comment format.

```mermaid
flowchart TD
  P["PR chờ 2–3 ngày"] --> M["Đo thời gian tới review đầu"]
  M --> C["Format, lint, ArchUnit vào CI"]
  C --> O["CODEOWNERS, PR dưới 400 dòng"]
  O --> R["Review đầu dưới 1 ngày"]
```

**3 ý phải nói:**

1. **PR nhỏ**, mục tiêu phản hồi trong vài giờ, tối đa **một ngày làm việc**, và **đo** nó.
2. Máy kiểm được thì vào **CI**: format (Spotless), lint, test, quét bảo mật, kiến trúc (**ArchUnit**).
3. **NIT không chặn merge**; chỉ chặn vì đúng đắn, bảo mật, chuẩn chung; kể bằng **số liệu trước và sau**.

## 1. Tình huống (STAR)

- **Situation**: PR chờ trung bình 2–3 ngày, review xoay quanh format, dev bắt đầu gộp PR to để "đỡ phải chờ".
- **Task**: giảm thời gian chờ mà không giảm chất lượng.
- **Action**: đo thời gian từ mở PR tới review đầu; mục tiêu phản hồi trong vài giờ, tối đa một ngày làm việc; format và lint vào CI; **CODEOWNERS** để chia người review; khuyến khích PR dưới 400 dòng.
- **Result**: thời gian tới review đầu giảm từ ~2 ngày xuống dưới 1 ngày, comment về format gần như biến mất.

## 2. Đưa luật gì vào CI (codebase Spring Boot)?

- **Format**: Spotless (google-java-format hoặc palantir), fail build nếu chưa format.
- **Phân tích tĩnh**: Checkstyle, SpotBugs, Error Prone, quality gate SonarQube.
- **Test**: unit và integration với Testcontainers; **diff coverage** cho code mới thay vì ép coverage tổng.
- **Bảo mật**: quét dependency (OWASP Dependency-Check, Dependabot/Renovate), quét secret (gitleaks).
- **Kiến trúc**: ArchUnit, ví dụ controller không gọi thẳng repository, domain không phụ thuộc Spring.

## 3. Nói với reviewer khó tính thế nào?

> "Mình đề xuất để máy lo phần format. Góp ý còn lại về khẩu vị mình sẽ gắn NIT, bạn tự quyết. Comment chặn merge chỉ dành cho đúng đắn, bảo mật và vi phạm chuẩn đã thống nhất."

Mục tiêu là sửa **quy trình**, không phải sửa **một người**.

## Câu hỏi nối tiếp

- **Team chỉ có một senior?** Chia review cho mid, senior chỉ xem thiết kế và vùng rủi ro cao; pairing cho thay đổi lớn.
- **Điều gì làm câu trả lời ghi điểm?** Số liệu trước/sau và việc sửa quy trình thay vì sửa người.
- **Bẫy:** "Cần hai người approve mọi PR cho an toàn." Thường chỉ chậm gấp đôi; hai approve dành cho vùng rủi ro cao.

::::deep[Đo thời gian review và chọn công cụ]
- Chỉ số đáng đo: thời gian tới review đầu tiên, thời gian từ mở tới merge, số vòng review, kích thước PR.
- Format: Spotless chạy được cả `apply` ở máy dev và `check` trong CI, nên không còn tranh cãi.
- Diff coverage tập trung vào code mới; ép coverage tổng dễ dẫn tới test vô nghĩa cho code cũ.
- ArchUnit biến quy ước kiến trúc thành test, chạy cùng unit test.
::::
