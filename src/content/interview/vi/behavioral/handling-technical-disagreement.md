---
title: "Bạn xử lý bất đồng về thiết kế với đồng nghiệp thế nào? Disagree and commit nghĩa là gì?"
level: senior
access: pro_only
order: 630
subtopic: people
tags: [disagreement, communication, trade-off]
posts: [code-review-bat-dong-va-review-mau, mentoring-cho-senior-engineer, phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [code-review-what-to-look-for, giving-critical-feedback-engineer, deadline-pressure-estimate-communication, trade-off-analysis-like-senior]
quiz:
  question: "Team đã chốt phương án mà bạn phản đối. Disagree and commit nghĩa là bạn làm gì?"
  options:
    - "Làm hết sức theo quyết định; có dữ liệu mới thì mở lại"
    - "Làm theo, nhưng âm thầm giữ phương án của mình làm dự phòng"
    - "Tiếp tục phản đối trong mọi PR có liên quan"
    - "Im lặng đồng ý ngay từ đầu để tránh xung đột"
  answer: 0
  why: "Phản đối rõ trước khi chốt, đã chốt thì làm hết sức, chỉ mở lại khi có dữ liệu mới. Im lặng từ đầu bỏ mất phần disagree; cãi tiếp sau khi chốt bỏ mất phần commit."
  wrong:
    - "Giữ phương án riêng là chưa commit: công sức bị chia đôi và team không biết bạn đang làm gì."
    - "Đã chốt mà vẫn cãi lại ở từng PR là có disagree nhưng thiếu commit, và làm chậm cả team."
    - "Im lặng từ đầu là bỏ mất phần disagree: team không được nghe rủi ro mà bạn thấy trước khi chốt."
---

## Trả lời ngắn

Hỏi lý do của người kia trước. Khẩu vị thì để tác giả quyết, nguyên tắc thì đưa về tiêu chí và dữ liệu.

```mermaid
flowchart TD
  B["Bất đồng thiết kế"] --> W["Hỏi lý do của họ"]
  W --> K{"Chỉ là khẩu vị?"}
  K -->|"Có"| A["Để tác giả quyết"]
  K -->|"Không"| D["Tiêu chí, dữ liệu, nói trực tiếp"]
  D -->|"vẫn bế tắc"| E["Người có quyền quyết"]
  E --> C["Disagree and commit"]
```

**3 ý phải nói:**

1. Hỏi lý do trước khi cãi.
2. Đưa về tiêu chí và dữ liệu.
3. Đã chốt thì làm hết sức.

## 1. Hỏi lý do trước khi phản đối

Việc cần làm là gửi email sau khi đặt hàng. Đồng nghiệp muốn dùng Kafka, bạn thấy một bảng job trong PostgreSQL là đủ. Trước khi cãi, hỏi: "Bạn chọn Kafka vì lo điều gì?" Có khi họ biết sắp có ba team nữa cần đọc cùng event đó.

Nếu hoá ra chỉ khác khẩu vị, như đặt tên hay cách tách hàm, thì để tác giả quyết. Chuyện đúng sai, bảo mật hay chi phí vận hành thì bàn tiếp.

## 2. So sánh bằng tiêu chí và dữ liệu

Hai người chốt tiêu chí trước, ví dụ độ trễ, chi phí và thời gian làm. Rồi tìm dữ liệu: đo thử, dựng prototype nhỏ, lật lại một sự cố cũ.

Comment qua lại quá hai lượt thì nói trực tiếp 15 phút. Vẫn kẹt thì nhờ người có quyền quyết, như tech lead, và ghi lại lý do.

## 3. Disagree and commit sau khi chốt

Disagree and commit là phản đối rõ trước khi chốt, chốt rồi thì làm hết sức theo quyết định chung. Chốt Kafka thì viết consumer cho tử tế, không lén giữ bảng job làm dự phòng, cũng không cãi lại ở từng PR.

Chỉ mở lại khi có dữ liệu mới, ví dụ số giờ trông cụm Kafka mỗi tháng vượt dự tính.

## Câu hỏi nối tiếp

- **Bạn sai thì sao?** Nói thẳng "mình sai, cách của bạn tốt hơn".
- **Người kia senior hơn nhiều?** Vẫn nêu ý kiến bằng dữ liệu, hỏi nhiều hơn khẳng định.
- **Bẫy:** Im lặng cho êm rồi lúc hỏng mới bảo "mình biết trước mà". Team mất cơ hội nghe rủi ro khi còn sửa được.
