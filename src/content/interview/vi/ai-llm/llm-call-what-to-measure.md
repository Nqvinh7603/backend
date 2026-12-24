---
title: "Một LLM call trong production cần đo những gì?"
level: mid
access: pro
order: 310
subtopic: cost-observability
tags: [observability, opentelemetry, llm, token-usage]
posts: [observability-cho-llm-call]
related: [llm-cost-spike-investigation, llm-prompt-content-logging-pii, how-to-test-llm-output]
quiz:
  question: "Log chỉ có `POST /reply 200 4.2s`. Muốn biết request nào tốn 40.000 token, mỗi LLM call cần ghi thêm gì?"
  options:
    - "Toàn bộ prompt và câu trả lời, ghi thẳng vào log chung"
    - "Chỉ cần tổng thời gian của request, vì token tỉ lệ thuận với thời gian"
    - "`user_id` làm nhãn metric để tách chi phí token theo từng người dùng"
    - "Token vào/ra/cache, model trả về, `finish_reason`, feature, prompt"
  answer: 3
  why: "Một request người dùng có thể gồm nhiều call, nên phải đo từng call theo token, model và nhãn nghiệp vụ. Nhãn metric phải ít giá trị (không `user_id`), và nội dung prompt không ghi tràn vào log chung."
  wrong:
    - "Prompt chứa dữ liệu khách nên không ghi tràn vào log chung; số token cũng lấy từ `usage`, không cần nội dung."
    - "Thời gian chủ yếu theo số token ra. Một call 40.000 token vào vẫn có thể trả lời nhanh nếu câu trả lời ngắn."
    - "`user_id` có quá nhiều giá trị, làm nhãn thì số time series bùng nổ. Để nó trong trace hoặc log."
---

## Trả lời ngắn

Mỗi lời gọi LLM cần ghi: **model**, **token vào, ra, đọc từ cache**, **thời gian**, **`finish_reason`**, cộng hai nhãn nghiệp vụ: **tính năng** và **phiên bản prompt**.

```mermaid
flowchart TD
  A["Mỗi call LLM"] --> M["Metric: token, model,<br/>feature, prompt_version"]
  A --> T["Trace: span từng call"]
  A -->|"chỉ khi cần"| N["Nội dung: lấy mẫu,<br/>lọc PII"]
```

**3 ý phải nói:**

1. Một request người dùng là nhiều lời gọi.
2. Dùng chuẩn OpenTelemetry GenAI.
3. Nhãn metric ít giá trị, không `user_id`.

## 1. Vì sao log thường không đủ?

Giống hoá đơn chỉ ghi "tổng 4 triệu" mà không liệt kê món: không biết món nào đắt. `POST /reply 200 4.2s` không cho biết request nào tốn 40.000 token, vì một request có thể gọi model nhiều vòng, mỗi vòng gửi lại toàn bộ ngữ cảnh.

## 2. Ghi theo chuẩn nào?

OpenTelemetry GenAI conventions: `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`… Spring AI phát sẵn qua Micrometer. Chuẩn này vẫn đang phát triển nên tên có thể đổi.

## 3. Chia vào metric, trace, nội dung thế nào?

| Nơi | Ghi gì |
|---|---|
| Metric | token, thời gian theo model, tính năng, phiên bản prompt |
| Trace | từng lời gọi trong một request |
| Nội dung prompt | chỉ khi cần, đã lọc dữ liệu cá nhân, lưu riêng |

## Câu hỏi nối tiếp

- **Vì sao không gắn `user_id` vào metric?** Quá nhiều giá trị làm hệ metric phình to; để `user_id` trong trace.
- **Model thực trả về có thể khác model yêu cầu?** Có, khi dùng alias; phải ghi cả hai.
- **Bẫy:** "Ghi toàn bộ prompt vào log chung cho dễ debug." Lộ dữ liệu cá nhân và log phình to.
