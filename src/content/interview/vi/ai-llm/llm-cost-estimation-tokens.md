---
title: "Ước lượng chi phí của một tính năng dùng LLM thế nào?"
level: mid
access: pro
order: 140
subtopic: basics
tags: [llm, token, cost, estimation]
posts: [chi-phi-va-do-tre-llm-api, uoc-luong-back-of-the-envelope]
related: [prompt-caching-prefix-cache-miss, llm-reduce-latency-p99]
quiz:
  question: "Ước chi phí một tính năng chat có gọi tool. Cách tính nào đúng?"
  options:
    - "Theo tác vụ hoàn thành: mọi vòng tool và retry, mỗi vòng gửi lại context"
    - "Đếm ký tự của câu hỏi rồi chia 4 ra số token, nhân giá"
    - "Chỉ tính token vào, vì token ra rẻ hơn nhiều so với token vào"
    - "Tính một lời gọi cho mỗi câu hỏi, vì gọi tool không tốn thêm token nào"
  answer: 0
  why: "Mỗi vòng tool gửi lại toàn bộ context, và token ra thường đắt hơn token vào vài lần, nên phải tính theo tác vụ hoàn thành với token đo thật từ `usage`. Ước theo ký tự sai, nhất là với tiếng Việt."
  wrong:
    - "Chia 4 là ước lượng thô cho tiếng Anh, tiếng Việt tốn nhiều token hơn; nó còn bỏ sót system prompt, lịch sử và tool."
    - "Thường là ngược lại: token ra đắt hơn token vào vài lần, nên bỏ nó là thiếu một khoản lớn."
    - "Mỗi vòng gọi tool là thêm một lời gọi model, gửi lại toàn bộ context kèm kết quả tool."
---

## Trả lời ngắn

Lấy token vào × giá vào, cộng token ra × giá ra, rồi nhân số tác vụ mỗi ngày. Đếm theo tác vụ đã xong, gồm mọi vòng tool và retry.

```mermaid
flowchart TD
  A["Token vào × giá vào"] --> S["Chi phí một call"]
  B["Token ra × giá ra"] --> S
  S -->|"× vòng tool, retry"| T["Chi phí một tác vụ"]
  T -->|"× tác vụ mỗi ngày"| D["Chi phí mỗi ngày"]
```

**3 ý phải nói:**

1. Đo token thật từ trường `usage`.
2. Mỗi vòng tool gửi lại toàn bộ ngữ cảnh.
3. Token ra đắt hơn token vào vài lần.

## 1. Chi phí một tác vụ có ba vòng tool

Khách hỏi "đơn của tôi đâu", model được gọi ba vòng. Mỗi vòng gửi khoảng 4.000 token, cả ba sinh ra khoảng 800.

- Token vào: 3 × 4.000 = 12.000.
- Token ra: 800. Nếu giá ra gấp 5 giá vào thì bằng tiền 4.000 token vào.
- Cả tác vụ tương đương 16.000 token vào. Nhân giá, rồi nhân số tác vụ mỗi ngày.

Chỉ tính một lời gọi thì hụt hai phần ba token vào.

## 2. Mỗi lời gọi gửi lại toàn bộ ngữ cảnh

Model không nhớ gì giữa hai lời gọi. Vòng nào cũng phải gửi lại system prompt, lịch sử chat, mô tả tool, kết quả tool và tài liệu RAG.

Đừng đếm chữ của câu hỏi. Chạy vài chục tác vụ thật rồi đọc `usage`.

## 3. Thứ tự giảm chi phí token

Bắt đầu từ những chỗ không làm câu trả lời kém đi:

1. Cache phần đầu cố định của prompt.
2. Việc không cần trả lời ngay thì chạy batch.
3. Rút gọn ngữ cảnh, giới hạn độ dài câu trả lời.
4. Đổi sang model nhỏ hơn, khi đã có cách đo chất lượng.

## Câu hỏi nối tiếp

- **Lấy số ký tự chia 4 được không?** Đó là cách ước thô cho tiếng Anh. Tiếng Việt tốn nhiều token hơn, và mỗi tokenizer đếm một kiểu.
- **Retry có tính tiền không?** Lần thử nào model đã chạy thì đều có thể bị tính, kể cả khi bên mình hết timeout trước.
- **Bẫy:** Bỏ qua token ra vì thấy nó ít. Trong ví dụ trên, 800 token ra chiếm một phần tư số tiền.
