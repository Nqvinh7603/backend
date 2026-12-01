---
title: "Một LLM call trong production cần đo những gì?"
level: mid
access: free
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
---

## Trả lời ngắn

Mỗi call cần: **model yêu cầu và model thực trả về**, **token vào, ra, đọc từ cache**, **thời gian**, **`finish_reason`**, cộng hai nhãn nghiệp vụ **feature** và **phiên bản prompt**.

```mermaid
flowchart TD
  A["Mỗi call LLM"] --> M["Metric: token, model,<br/>feature, prompt_version"]
  A --> T["Trace: span từng call"]
  A -->|"chỉ khi cần"| N["Nội dung: lấy mẫu,<br/>lọc PII"]
```

**3 ý phải nói:**

1. Log `POST /reply 200 4.2s` không nói request nào tốn **40.000 token**; một request người dùng là **nhiều call**, mỗi lượt gửi lại toàn bộ ngữ cảnh.
2. Dùng **OpenTelemetry GenAI conventions** (`gen_ai.usage.input_tokens`…), vẫn ở mức **Development** nên tên có thể đổi; Spring AI phát sẵn qua Micrometer.
3. Metric chỉ gắn **nhãn ít giá trị**, không `user_id`; nội dung chỉ khi cần, **đã lọc PII**.

## 1. Vì sao log thường không đủ?

- Chi phí và chất lượng đổi theo **từng request**, không theo endpoint.
- Một request người dùng có thể thành **nhiều call**: retrieval, vài lượt chat, gọi tool; mỗi lượt **gửi lại toàn bộ ngữ cảnh**.
- Dòng `POST /reply 200 4.2s` không nói được request nào tốn **40.000 token**.

## 2. Thuộc tính OpenTelemetry GenAI?

| Mức | Ví dụ |
|---|---|
| Bắt buộc | `gen_ai.operation.name` (`chat`, `embeddings`, `execute_tool`…), `gen_ai.provider.name` |
| Khuyến nghị | `gen_ai.response.model`, `gen_ai.response.finish_reasons`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens` |
| Opt-in | `gen_ai.input.messages`, `gen_ai.output.messages` (dữ liệu nhạy cảm) |

Span tên `{gen_ai.operation.name} {gen_ai.request.model}`, kind `CLIENT`.

## 3. Chia vào metric, trace, nội dung thế nào?

- **Metric**: nhãn **ít giá trị** (model, feature, `prompt_version`, loại token). **Không** đặt `user_id`, `conversation_id` làm nhãn.
- **Trace**: chi tiết từng request, token theo từng span.
- **Nội dung**: chỉ khi cần, **đã lọc PII**, lấy mẫu, hạn lưu ngắn.

Spring AI phát sẵn observation qua Micrometer: `gen_ai.client.operation`, `gen_ai.client.token.usage`, `spring.ai.tool`, `db.vector.client.operation`.

## Câu hỏi nối tiếp

- **Tên nào đã đổi?** `gen_ai.system` → `gen_ai.provider.name`, `prompt_tokens` → `input_tokens`; dashboard theo tên thư viện thật sự phát ra.
- **Lưu tiền hay lưu token?** Lưu token, tính tiền trên dashboard từ bảng giá; giá đổi không phải sửa code.
- **Bẫy:** "Model trả về luôn là model yêu cầu." Với alias có thể khác; nhóm chất lượng theo **model trả về**.

::::deep[Vì sao user_id không làm nhãn metric]
Mỗi giá trị nhãn khác nhau tạo một **time series** riêng. `user_id` với một triệu người dùng nhân với model × feature × loại token là hàng chục triệu series: Prometheus tốn RAM, query chậm, hoá đơn backend tăng vọt. Chi tiết theo người dùng thuộc về **trace** và log (có traceId), nơi mỗi request là một bản ghi chứ không phải một series sống mãi.
::::
