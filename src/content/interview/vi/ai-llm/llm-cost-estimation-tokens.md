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

**Chi phí = token vào × giá vào + token ra × giá ra**, nhân số tác vụ mỗi ngày. Tính theo **tác vụ hoàn thành**, gồm cả retry và các vòng gọi tool.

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

## 1. Một phép tính mẫu?

Giống tính tiền taxi: phải tính cả đoạn đường vòng và thời gian chờ, không chỉ khoảng cách đường chim bay.

- Một tác vụ gồm 3 vòng gọi tool, mỗi vòng ~4.000 token vào, cả tác vụ ~800 token ra.
- Token vào: 3 × 4.000 = 12.000; ra: 800.
- Nhân giá từng loại, rồi nhân số tác vụ mỗi ngày.

## 2. Token vào gồm những gì?

System prompt, lịch sử hội thoại, mô tả tool, kết quả tool, tài liệu RAG: tất cả gửi lại mỗi vòng.

## 3. Giảm chi phí theo thứ tự nào?

- Cache prompt (phần đầu cố định).
- Batch cho việc không cần trả lời ngay.
- Bớt token vào/ra: rút gọn ngữ cảnh, giới hạn độ dài trả lời.
- Sau cùng mới đổi model nhỏ hơn, có đo chất lượng.

## Câu hỏi nối tiếp

- **Vì sao không ước theo số ký tự?** Tiếng Việt tốn nhiều token hơn tiếng Anh, mỗi tokenizer lại khác.
- **Retry có tính tiền không?** Có, mỗi lần thử là trả token lại.
- **Bẫy:** "Ước theo một lần gọi là đủ." Tác vụ có tool gọi nhiều vòng, mỗi vòng gửi lại toàn bộ ngữ cảnh.
