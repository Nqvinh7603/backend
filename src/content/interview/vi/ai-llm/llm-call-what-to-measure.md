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
    - "`user_id` có quá nhiều giá trị, làm nhãn thì số time series tăng quá lớn. Để nó trong trace hoặc log."
---

## Trả lời ngắn

Mỗi lời gọi cần ghi model, token vào, ra và đọc từ cache, thời gian, `finish_reason`. Tự gắn thêm tính năng và phiên bản prompt.

```mermaid
flowchart TD
  A["Mỗi call LLM"] --> M["Metric: token, model,<br/>feature, prompt_version"]
  A --> T["Trace: span từng call"]
  A -->|"chỉ khi cần"| N["Nội dung: lấy mẫu,<br/>lọc PII"]
```

**3 ý phải nói:**

1. Một request có thể là nhiều lời gọi.
2. Đặt tên theo OpenTelemetry GenAI.
3. Nhãn metric ít giá trị, không `user_id`.

## 1. Vì sao phải đo từng lời gọi LLM

Dòng log `POST /reply 200 4.2s` báo mọi thứ ổn. Nó không cho biết phía sau có mấy lời gọi model. Giả sử có bốn vòng gọi tool, mỗi vòng gửi lại khoảng 10.000 token ngữ cảnh, thì request đó đã tốn 40.000 token vào. Câu trả lời ngắn nên vẫn xong trong 4,2 giây.

Vì vậy phải ghi ở từng lời gọi. Số token lấy từ `usage` mà provider trả về, đừng tự đếm.

## 2. Đặt tên theo quy ước OpenTelemetry GenAI

Bộ quy ước GenAI đã đặt tên cho hầu hết những thứ này: `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`. Spring AI phát sẵn qua Micrometer. Quy ước còn đang thay đổi, nên trước khi vẽ dashboard hãy xem tên thật mà bản thư viện của bạn phát ra.

Tính năng và phiên bản prompt thì thư viện không biết, bạn phải tự gắn.

## 3. Dữ liệu nào vào metric, trace, kho riêng

Metric giữ token và thời gian, chia theo model, tính năng, phiên bản prompt. Muốn biết request nào thì mở trace, mỗi lời gọi là một span, `user_id` cũng nằm ở đây.

Nội dung prompt để riêng, chỉ lấy khi cần và phải lọc dữ liệu cá nhân trước.

## Câu hỏi nối tiếp

- **Sao không gắn `user_id` vào metric?** Mỗi giá trị nhãn sinh thêm time series. 100.000 người dùng là ít nhất 100.000 series cho một metric.
- **Model trả về có khác model mình gọi không?** Có, khi gọi qua alias. Ghi cả hai.
- **Bẫy:** Chép nguyên prompt vào log chung cho dễ debug. Tên, số điện thoại của khách nằm trong đó, ai đọc được log cũng thấy.
