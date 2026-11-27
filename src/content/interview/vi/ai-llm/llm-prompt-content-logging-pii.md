---
title: "Team muốn bật ghi toàn bộ prompt và câu trả lời ra log để debug và chấm chất lượng. Bạn đồng ý không?"
level: senior
access: pro
order: 280
tags: [observability, pii, content-capture, spring-ai]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-cost-spike-investigation, llm-as-judge-trust-and-calibration]
---

## Trả lời ngắn

Không bật ở mức toàn bộ. Nội dung prompt và câu trả lời chứa dữ liệu khách; Spring AI và các instrumentation OpenTelemetry đều tắt ghi nội dung mặc định vì lý do này. Tôi đề xuất một advisor ghi 1-5% mẫu đã lọc PII vào kho riêng có phân quyền và hạn lưu 14-30 ngày, nối với trace bằng `gen_ai.response.id` và `prompt_version`.

## Giải thích sâu

### Mặc định đã tắt

| Thư viện | Cấu hình | Mặc định |
| --- | --- | --- |
| Spring AI chat | `spring.ai.chat.observations.log-prompt`, `log-completion` | `false` |
| Spring AI tool | `spring.ai.tools.observations.include-content` | `false` |
| Spring AI vector store | `spring.ai.vectorstore.observations.log-query-response` | `false` |
| OTel GenAI instrumentation | `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` | `NO_CONTENT` |

Trong semantic conventions, `gen_ai.input.messages` và `gen_ai.output.messages` là opt-in và được ghi chú là có thể chứa dữ liệu nhạy cảm.

### Vì sao không đẩy vào log chung

- Cả team và mọi dashboard đọc được log.
- Hạn lưu log thường 30-90 ngày, không theo chính sách dữ liệu khách.
- Không có bước lọc PII; số điện thoại, email, số thẻ nằm nguyên văn.

### Kho mẫu riêng

- Bảng `llm_sample` có phân quyền, lọc PII trước khi ghi, lấy mẫu 1-5%, hạn lưu ngắn.
- Lưu biến điền vào template và `prompt_version`; template nằm trong Git.
- 2% của 100.000 call mỗi ngày là 2.000 mẫu, dư cho chấm chất lượng hằng tuần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đổi ý khi có yêu cầu kiểm toán phải lưu mọi câu trả lời: vẫn kho riêng, mã hoá, phân quyền.
- Nối tiếp: "Debug một ca cụ thể?" → bật tạm cho một tenant hoặc request có đồng ý, có thời hạn.
- **Hiểu lầm thường gặp:** chỉ log ở môi trường staging là an toàn. Staging thường chứa bản sao dữ liệu thật.
