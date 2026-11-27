---
title: "Một LLM call trong production cần đo những gì?"
level: mid
access: free
order: 260
tags: [observability, opentelemetry, llm, token-usage]
posts: [observability-cho-llm-call]
related: [llm-cost-spike-investigation, llm-prompt-content-logging-pii, how-to-test-llm-output]
---

## Trả lời ngắn

Mỗi call cần: model yêu cầu và model thực trả về, token vào, token ra, token đọc từ cache, thời gian (và thời gian tới token đầu nếu streaming), `finish_reason`, cộng hai nhãn nghiệp vụ là feature và phiên bản prompt. OpenTelemetry có GenAI semantic conventions cho các thuộc tính này, như `gen_ai.request.model` và `gen_ai.usage.input_tokens`, nhưng vẫn ở trạng thái Development nên tên còn đổi.

## Giải thích sâu

### Vì sao log thường không đủ

Chi phí và chất lượng thay đổi theo từng request, không theo endpoint. Một request người dùng có thể thành nhiều call: retrieval, vài lượt chat, gọi tool; mỗi lượt gửi lại toàn bộ ngữ cảnh. Dòng log `POST /reply 200 4.2s` không nói được request nào tốn 40.000 token.

### Thuộc tính OpenTelemetry GenAI

| Mức | Ví dụ |
| --- | --- |
| Bắt buộc | `gen_ai.operation.name` (`chat`, `embeddings`, `execute_tool`...), `gen_ai.provider.name` |
| Khuyến nghị | `gen_ai.response.model`, `gen_ai.response.finish_reasons`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens` |
| Opt-in | `gen_ai.input.messages`, `gen_ai.output.messages` (dữ liệu nhạy cảm) |

Span tên `{gen_ai.operation.name} {gen_ai.request.model}`, kind `CLIENT`.

### Chia tín hiệu

- **Metric**: nhãn ít giá trị (model, feature, `prompt_version`, loại token). Không đặt `user_id` hay `conversation_id` làm nhãn.
- **Trace**: chi tiết từng request, token theo từng span.
- **Nội dung**: chỉ khi cần, đã lọc PII, lấy mẫu, hạn lưu ngắn.

Spring AI phát sẵn observation qua Micrometer: `gen_ai.client.operation`, `gen_ai.client.token.usage`, `spring.ai.tool`, `db.vector.client.operation`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc tên đã đổi: `gen_ai.system` thành `gen_ai.provider.name`, `prompt_tokens` thành `input_tokens`; dashboard phải theo tên thư viện thật sự phát ra.
- Lưu token, tính tiền trên dashboard từ bảng giá; giá đổi thì không phải sửa code.
- Model trả về có thể khác model yêu cầu khi dùng alias; nhóm chất lượng theo model trả về.
