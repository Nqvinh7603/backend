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

Trả lời từng comment: đồng ý thì sửa, chưa hiểu thì hỏi, không đồng ý thì nêu lý do kèm bằng chứng. Quá hai vòng thì gọi nhau.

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

## 1. Đọc hết 15 comment rồi mới sửa

Comment thứ 2 xin đổi tên biến. Comment thứ 9 chỉ ra câu query thiếu điều kiện lọc theo khách hàng, tức là người này xem được đơn của người kia. Sửa lần lượt từ trên xuống thì cái nặng nhất lại nằm chờ.

Vậy nên đọc một lượt, làm bug, lỗ hổng bảo mật và test thiếu trước. Tên biến, format thì sửa luôn nếu nhanh, còn lâu thì tạo ticket và ghi "để PR sau".

Mỗi nhóm sửa đẩy thành commit riêng, rồi trả lời "đã sửa ở `a1b2c3`".

## 2. Reviewer muốn trả `null`, bạn muốn ném exception

Đừng chỉ viết "em thấy cách này ổn hơn". Đưa ra thứ kiểm tra được, rồi hỏi điều họ đang lo:

> "Em ném exception vì trả `null` thì chỗ gọi sẽ lỗi `NullPointerException` ở một dòng khác, khó tìm hơn. Em có thêm test cho trường hợp này. Anh/chị thấy còn rủi ro gì không ạ?"

Benchmark hay tài liệu chính thức cũng dùng được. Có khi họ biết một chỗ gọi bạn chưa thấy, thì đổi ý.

Hai vòng chưa xong thì gọi nhau rồi ghi kết luận vào PR. Vẫn chưa ngã ngũ thì hỏi người thứ ba hoặc theo quy ước của team. Đừng tự bấm resolve.

## Câu hỏi nối tiếp

- **Ai resolve thread?** Thường là người viết comment, trừ khi team quy ước khác.
- **Bị nhắc cùng một lỗi nhiều lần?** Ghi vào checklist tự review, hoặc đề xuất rule lint để máy bắt.
- **Bẫy:** Sửa theo tất cả cho nhanh được duyệt. Không hiểu vì sao phải sửa thì PR sau lặp lại, có khi còn đổi code đúng thành sai.
