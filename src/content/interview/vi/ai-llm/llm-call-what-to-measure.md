---
title: "Một LLM call trong production cần đo những gì?"
level: mid
access: free
order: 220
subtopic: cost-observability
tags: [observability, opentelemetry, llm, token-usage]
posts: [observability-cho-llm-call]
related: [llm-cost-spike-investigation, llm-prompt-content-logging-pii, how-to-test-llm-output]
---

## Trả lời ngắn

Mỗi call cần: **model yêu cầu và model thực trả về**, **token vào, token ra, token đọc từ cache**, **thời gian** (và thời gian tới token đầu nếu streaming), **`finish_reason`**, cộng hai nhãn nghiệp vụ là **feature** và **phiên bản prompt**. OpenTelemetry có **GenAI semantic conventions** cho các thuộc tính này (`gen_ai.request.model`, `gen_ai.usage.input_tokens`), nhưng còn ở trạng thái **Development** nên tên còn đổi.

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

## Tóm tắt

- Model yêu cầu/trả về, token vào/ra/cache, thời gian, finish reason.
- Nhãn feature và phiên bản prompt.
- OTel GenAI conventions, còn Development nên tên có thể đổi.
- Metric nhãn ít giá trị; nội dung chỉ khi cần, đã lọc PII.

## Câu hỏi nối tiếp

- **Tên nào đã đổi?** `gen_ai.system` → `gen_ai.provider.name`, `prompt_tokens` → `input_tokens`; dashboard theo tên thư viện thật sự phát ra.
- **Lưu tiền hay lưu token?** Lưu token, tính tiền trên dashboard từ bảng giá; giá đổi không phải sửa code.
- **Bẫy:** "Model trả về luôn là model yêu cầu." Với alias có thể khác; nhóm chất lượng theo **model trả về**.

::::deep[Vì sao user_id không làm nhãn metric]
Mỗi giá trị nhãn khác nhau tạo một **time series** riêng. `user_id` với một triệu người dùng nhân với model × feature × loại token là hàng chục triệu series: Prometheus tốn RAM, query chậm, hoá đơn backend tăng vọt. Chi tiết theo người dùng thuộc về **trace** và log (có traceId), nơi mỗi request là một bản ghi chứ không phải một series sống mãi.
::::
