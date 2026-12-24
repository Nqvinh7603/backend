---
title: "PR của bạn nhận 15 comment, có cái bạn không đồng ý. Bạn xử lý thế nào?"
level: junior
access: pro
order: 320
subtopic: code-review
tags: [code-review, pull-request, feedback]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for, handling-technical-disagreement]
quiz:
  question: "Reviewer đề nghị đổi cách xử lý lỗi, bạn nghĩ cách hiện tại đúng hơn. Phản hồi nào tốt nhất?"
  options:
    - "Trả lời lý do kèm ví dụ hoặc test, hỏi reviewer còn thấy rủi ro gì"
    - "Resolve comment luôn rồi merge"
    - "Sửa theo cho nhanh dù không hiểu vì sao"
    - "Nhờ người khác approve thay"
  answer: 0
  why: "Review là trao đổi kỹ thuật: nêu lý do và bằng chứng thì hoặc thuyết phục được, hoặc học được điều mình chưa thấy. Tự resolve hay đi đường vòng làm mất niềm tin."
  wrong:
    - "Tự resolve là gạt góp ý mà không trả lời. Reviewer mất niềm tin, và có thể bạn bỏ lỡ một rủi ro thật."
    - "Sửa mà không hiểu thì không học được gì, và có thể đổi code đang đúng thành sai."
    - "Đi vòng qua reviewer là né trao đổi. Bất đồng vẫn còn đó và quan hệ trong team xấu đi."
---

## Trả lời ngắn

Comment là về **code**, không về bạn. Trả lời **từng comment**: sửa, nêu **lý do kèm bằng chứng**, hoặc hỏi lại. Quá hai vòng thì **gọi nhanh** rồi ghi kết luận vào PR.

```mermaid
flowchart TD
  C["Một comment"] --> Q{"Hiểu và đồng ý?"}
  Q -->|"đồng ý"| F["Sửa, ghi commit"]
  Q -->|"chưa hiểu"| A["Hỏi lại"]
  Q -->|"không đồng ý"| W["Lý do + test hoặc số liệu"]
  W -->|"quá 2 vòng"| T["Gọi nhanh, ghi kết luận"]
```

**3 ý phải nói:**

1. Không trả lời phòng thủ.
2. Không comment nào bị bỏ lặng.
3. Lỗi lặp lại thì đưa vào checklist.

## 1. Xử lý 15 comment thế nào?

Giống nhận bài chấm lại: đọc hết, phân loại, rồi sửa từ cái nặng nhất.

- **Blocking** (bug, bảo mật, thiếu test): sửa trước.
- **Gợi ý, nit** (đặt tên, format): sửa nếu rẻ, hoặc ghi "để PR sau" kèm ticket.
- Đẩy commit sửa riêng, trả lời "đã sửa ở `a1b2c3`" để reviewer xem lại nhanh.

## 2. Khi không đồng ý

- Nêu lý do bằng dữ liệu: test, benchmark, tài liệu chính thức.
- Hỏi điều reviewer lo: thường họ thấy rủi ro bạn chưa thấy.
- Vẫn bế tắc thì hỏi người thứ ba hoặc theo quy ước team, không tự resolve.

## Câu hỏi nối tiếp

- **Ai resolve thread?** Thường để người comment resolve, trừ khi team quy ước khác.
- **Bị nhắc cùng một lỗi nhiều lần?** Ghi vào checklist tự review, hoặc đề xuất rule lint để máy bắt.
- **Bẫy:** "Sửa theo mọi comment cho nhanh được duyệt." Sửa mà không hiểu thì lần sau lặp lại, và có khi làm sai thêm.
