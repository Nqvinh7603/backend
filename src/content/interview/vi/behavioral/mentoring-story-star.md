---
title: "Kể về một lần bạn mentor một người. Làm sao bạn biết mentoring có hiệu quả?"
level: senior
access: pro
order: 640
subtopic: people
tags: [mentoring, star, growth]
posts: [mentoring-cho-senior-engineer]
related: [onboarding-new-developer, giving-critical-feedback-engineer, handling-technical-disagreement]
quiz:
  question: "Kể chuyện mentor, bạn chứng minh mentoring hiệu quả thế nào?"
  options:
    - "Kể số buổi 1:1 bạn đã dành cho người đó"
    - "Nói người đó rất quý và cảm ơn bạn"
    - "Liệt kê các tài liệu bạn đã gửi cho họ đọc"
    - "Kết quả đo được: ít vòng review hơn, tự làm việc mới"
  answer: 3
  why: "Mentoring hiệu quả lộ ra ở kết quả của người được mentor: ít vòng review hơn, tự xử lý việc mới, sau bao lâu. Số buổi 1:1 hay tài liệu đã gửi chỉ đo công sức bỏ ra."
---

## Trả lời ngắn

Kể theo **STAR** với **kết quả đo được**: người đó tự làm được việc gì mà trước kia không, trong bao lâu. Mentoring hiệu quả khi họ cần **ít vòng review hơn**, tự xử lý việc mới và bắt đầu **giúp người khác**.

```mermaid
flowchart TD
  S["Junior: 4–5 vòng review"] --> P["Pair 2 buổi mỗi tuần"]
  P --> G["Việc tăng dần từng bậc"]
  G --> D["Viết thiết kế ngắn trước"]
  D --> R["3 tháng: 1–2 vòng review"]
```

**3 ý phải nói:**

1. **STAR với kết quả đo được**: thời gian tới khi tự làm, **số vòng review**, lỗi lặp lại.
2. **Giao việc tăng dần**, góp ý ở **bước thiết kế** thay vì đợi tới PR.
3. Chuẩn bị cả **câu chuyện không hiệu quả**: nhận ra cách mình không hợp, **đổi cách**, không giấu vấn đề.

## 1. Câu chuyện thành công (mẫu)

- **Situation**: một bạn junior mất 2–3 tuần cho mỗi tính năng nhỏ, PR qua 4–5 vòng review.
- **Task**: giúp bạn ấy tự làm một tính năng trọn vẹn trong một quý.
- **Action**: pair hai buổi mỗi tuần, ban đầu mình lái, sau đổi vai. Giao việc tăng dần: bug → endpoint → tính năng có migration. Trước mỗi việc bạn ấy viết **một đoạn thiết kế ngắn** để mình góp ý sớm, thay vì góp ý khi đã code xong.
- **Result**: sau ba tháng, bạn ấy làm tính năng export từ thiết kế tới deploy trong một tuần, PR còn 1–2 vòng review, và bắt đầu review PR của người mới.

## 2. Câu chuyện không hiệu quả (mẫu)

> "Mình đưa nhiều tài liệu để bạn ấy tự đọc, một tháng không tiến bộ. Hỏi kỹ thì bạn ấy học tốt hơn khi làm cùng. Mình đổi sang pairing và việc nhỏ có phản hồi nhanh. Khi vẫn chậm ở vài mảng, mình nói minh bạch với manager và cùng đặt mục tiêu có thời hạn."

Điểm chính: **nhận ra cách của mình không hợp, đổi cách, không giấu vấn đề**.

## 3. Đo hiệu quả mentoring bằng gì?

- **Thời gian** tới khi tự làm được loại việc mới.
- **Số vòng review**, số lỗi lặp lại.
- Họ **tự đề xuất giải pháp**, đặt câu hỏi tốt hơn.
- **Phản hồi trực tiếp** của người được mentor trong 1:1.

## Câu hỏi nối tiếp

- **Mentor nhiều người cùng lúc thế nào?** Office hours, tài liệu dùng chung, cho người được mentor trước kèm người sau.
- **Nói "mình" hay "chúng tôi"?** "Mình" cho phần hành động; người phỏng vấn chấm việc bạn làm.
- **Bẫy:** "Mentoring là trả lời câu hỏi." Mentor tốt đặt câu hỏi để người kia tự tìm ra, và dần rút lui.

::::deep[Cách rút lui dần khi mentor]
Một lộ trình hay dùng: mình làm, bạn xem → mình làm, bạn giúp → bạn làm, mình giúp → bạn làm, mình xem. Mỗi bước giảm dần mức can thiệp. Khi họ hỏi, trả lời bằng câu hỏi gợi mở ("bạn đã thử xem log của service nào?") trước khi đưa đáp án. Dấu hiệu nên rút lui: họ tự chia việc, tự ước lượng và tự phát hiện rủi ro trước mình.
::::
