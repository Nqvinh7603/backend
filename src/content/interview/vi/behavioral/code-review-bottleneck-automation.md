---
title: "Làm sao để code review không thành nút cổ chai và không sa vào tranh cãi format?"
level: senior
access: pro
order: 30
tags: [code-review, ci, team-process]
posts: [code-review-hieu-qua]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for]
---

## Trả lời ngắn

Ba hướng: PR nhỏ, mục tiêu thời gian phản hồi được đo, và tự động hoá mọi thứ máy kiểm tra được. Khi một reviewer để 30 comment về đặt tên và format, mình không tranh luận từng cái mà đưa các luật đó vào CI, và thống nhất rằng góp ý thuần khẩu vị là NIT không chặn merge.

## Giải thích sâu

### Tình huống (STAR)
- **Situation**: PR trung bình chờ 2–3 ngày, review xoay quanh format, dev bắt đầu gộp PR to để "đỡ phải chờ".
- **Task**: giảm thời gian chờ mà không giảm chất lượng.
- **Action**: đo thời gian từ mở PR tới review đầu tiên; đặt mục tiêu phản hồi trong vài giờ, tối đa một ngày làm việc; đưa format, lint vào CI; CODEOWNERS để chia người review; khuyến khích PR dưới 400 dòng.
- **Result**: thời gian tới review đầu giảm từ ~2 ngày xuống dưới 1 ngày, comment về format gần như biến mất.

### Luật đưa vào CI cho codebase Spring Boot
- Format: Spotless (google-java-format / palantir), fail build nếu chưa format.
- Lint và phân tích tĩnh: Checkstyle, SpotBugs, Error Prone, SonarQube quality gate.
- Test: unit + integration với Testcontainers; diff coverage cho code mới thay vì ép coverage tổng.
- Bảo mật: quét dependency (OWASP Dependency-Check, Dependabot/Renovate), quét secret (gitleaks).
- Kiến trúc: ArchUnit, ví dụ controller không gọi thẳng repository, domain không phụ thuộc Spring.

### Câu mẫu
"Mình đề xuất chúng ta để máy lo phần format. Những góp ý còn lại về khẩu vị mình sẽ gắn NIT, bạn tự quyết. Comment chặn merge chỉ dành cho đúng đắn, bảo mật và vi phạm chuẩn đã thống nhất."

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Team chỉ có một senior?" → chia review cho mid, senior chỉ review phần thiết kế và rủi ro cao; pairing cho thay đổi lớn.
- Ý ghi điểm: đưa số liệu trước và sau, cho thấy mình sửa quy trình chứ không chỉ sửa một người.
- **Hiểu lầm thường gặp:** cần hai người approve mọi PR để an toàn. Thường chỉ làm chậm gấp đôi; dùng hai approve cho vùng rủi ro cao thôi.
