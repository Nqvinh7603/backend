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

Hỏi **lý do của người kia** trước. **Khẩu vị** thì để tác giả quyết; **nguyên tắc** thì đưa về tiêu chí và dữ liệu. Đã chốt thì **disagree and commit**.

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

## 1. Bắt đầu thế nào?

Giống hai người chỉ đường khác nhau: hỏi "vì sao đi đường đó" trước; có khi họ biết đoạn đang sửa mà mình không biết.

Hỏi: "Bạn chọn cách này vì lo điều gì?" Rồi phân loại:
- **Khẩu vị** (đặt tên, cách tách hàm): để tác giả quyết.
- **Nguyên tắc** (đúng đắn, bảo mật, chi phí vận hành): bàn tiếp.

## 2. Bàn chuyện nguyên tắc thế nào?

- Thống nhất **tiêu chí** trước: độ trễ, chi phí, thời gian làm.
- Mang **dữ liệu**: đo thử, prototype nhỏ, ví dụ sự cố cũ.
- Comment qua lại quá hai lượt thì **nói trực tiếp** 15 phút.
- Vẫn bế tắc: nhờ người có quyền quyết (tech lead, kiến trúc sư), ghi lại quyết định và lý do.

## 3. Disagree and commit là gì?

**Phản đối rõ trước khi chốt**, đã chốt thì **làm hết sức** theo quyết định đó, không âm thầm làm khác, không cãi lại trong mọi PR. Chỉ mở lại khi có **dữ liệu mới**, ví dụ số đo cho thấy rủi ro đã thành thật.

## Câu hỏi nối tiếp

- **Bạn sai thì sao?** Nói thẳng "mình sai, cách của bạn tốt hơn"; điều đó tăng lòng tin.
- **Người kia senior hơn nhiều?** Vẫn nêu ý kiến bằng dữ liệu, hỏi nhiều hơn khẳng định.
- **Bẫy:** im lặng đồng ý cho êm, hoặc "đồng ý" rồi âm thầm giữ cách của mình.
