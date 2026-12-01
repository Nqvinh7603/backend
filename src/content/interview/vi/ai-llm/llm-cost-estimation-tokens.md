---
title: "Ước lượng chi phí của một tính năng dùng LLM thế nào?"
level: mid
access: free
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
  why: "Mỗi vòng tool gửi lại toàn bộ context, và token ra đắt hơn token vào 4–8×, nên phải tính theo tác vụ hoàn thành với token đo thật từ `usage`. Ước theo ký tự sai, nhất là với tiếng Việt."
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

1. Đo token thật bằng trường **`usage`** hoặc **API đếm token**, không ước theo ký tự; tiếng Việt và đổi tokenizer làm số token khác.
2. **Mỗi vòng tool gửi lại toàn bộ context**; **token ra đắt hơn** token vào **4–8×**.
3. Giảm theo thứ tự: **cache prompt → batch → bớt token vào/ra**, rồi mới **đổi model nhỏ hơn**, có đo chất lượng.

## 1. Một phép tính mẫu?

```text
chatbot gửi kèm 20.000 token tài liệu × 50.000 câu hỏi/ngày
= 10⁹ token vào/ngày
× 3 USD / 1 triệu token (giá giả định)
= 3.000 USD/ngày, chỉ riêng phần vào
```

## 2. Token vào gồm những gì?

- **System prompt**, **định nghĩa tool**.
- **Tài liệu RAG**.
- **Lịch sử hội thoại**: phình dần theo số lượt.
- **Câu hỏi** của người dùng.

**Mỗi vòng gọi tool gửi lại toàn bộ context**, nên một tác vụ 5 vòng tốn gần 5 lần token vào.

## 3. Những điều hay bị bỏ sót?

- **Token ra đắt hơn** token vào nhiều lần (**4–8×** ở các provider lớn, tháng 11/2026) và quyết định độ trễ.
- **Tiếng Việt** thường tốn nhiều token hơn tiếng Anh cho cùng nội dung.
- **Đổi model có thể đổi tokenizer**: cùng prompt, số token khác.
- **Retry và output không đạt** phải gọi lại: tính vào chi phí mỗi tác vụ.

## 4. Giảm chi phí theo thứ tự nào?

1. **Cache prompt** cho phần đầu ổn định.
2. **Batch** cho việc không gấp.
3. **Bớt token vào và ra**: ít đoạn RAG, tóm tắt lịch sử, giới hạn output.
4. Rồi mới **đổi sang model nhỏ hơn**, có đo chất lượng.

## Câu hỏi nối tiếp

- **Chặn một người dùng đốt hoá đơn?** Hạn mức token theo người dùng hoặc tenant, kiểm trước khi gọi (Redis `INCRBY` theo ngày).
- **Giá để ở đâu?** Trong cấu hình, vì bảng giá đổi vài tháng một lần.
- **Bẫy:** "Ước token bằng số ký tự chia 4." Chỉ gần đúng với tiếng Anh; tiếng Việt và mã nguồn lệch nhiều, phải đo thật.

::::deep[Vì sao lịch sử hội thoại làm chi phí tăng nhanh]
Lượt thứ n gửi lại cả n−1 lượt trước. Nếu mỗi lượt thêm ~500 token, tổng token vào của một phiên 30 lượt là 500 × (1 + 2 + … + 30) ≈ 232.500 token, chứ không phải 15.000. Giới hạn cửa sổ lịch sử, tóm tắt các lượt cũ, và đặt phần ổn định (system prompt, tool) ở đầu để prompt caching trúng giúp kéo con số này xuống.
::::
