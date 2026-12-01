---
title: "Team muốn bật ghi toàn bộ prompt và câu trả lời ra log để debug và chấm chất lượng. Bạn đồng ý không?"
level: senior
access: pro
order: 340
subtopic: cost-observability
tags: [observability, pii, content-capture, spring-ai]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-cost-spike-investigation, llm-as-judge-trust-and-calibration]
quiz:
  question: "Team muốn bật ghi toàn bộ prompt và câu trả lời vào log chung để debug. Cách làm đúng?"
  options:
    - "Đồng ý, vì log chung đã có retention và phân quyền sẵn"
    - "Đồng ý, chỉ cần ghi ở mức DEBUG để không ai thấy"
    - "Không: lấy 1–5% mẫu đã lọc PII vào kho riêng có phân quyền"
    - "Không ghi gì cả, chất lượng chỉ đánh giá bằng metric token"
  answer: 2
  why: "Prompt chứa dữ liệu khách nên thư viện tắt ghi nội dung mặc định; log chung thì ai cũng đọc, hạn lưu sai chính sách và không lọc PII. Kho mẫu riêng vẫn đủ để debug và chấm chất lượng."
---

## Trả lời ngắn

**Không bật ghi toàn bộ.** Prompt và câu trả lời **chứa dữ liệu khách**, nên thư viện **tắt ghi nội dung mặc định**; thay vào đó lấy **1–5% mẫu đã lọc PII** vào **kho riêng có phân quyền**.

```mermaid
flowchart TD
  A["Call LLM"] -->|"metric, trace"| O["Observability chung,<br/>không nội dung"]
  A -->|"1–5% mẫu"| P["Lọc PII"]
  P --> K["Kho riêng phân quyền,<br/>lưu 14–30 ngày"]
  K -->|"gen_ai.response.id"| O
```

**3 ý phải nói:**

1. Spring AI (`log-prompt`, `log-completion` = `false`) và OTel GenAI (`NO_CONTENT`) **mặc định không ghi nội dung**.
2. **Log chung** sai ở ba chỗ: **ai cũng đọc**, **hạn lưu sai chính sách**, **không lọc PII**.
3. Kho mẫu: **lọc PII trước khi ghi**, lưu biến template + `prompt_version`, nối với trace qua **`gen_ai.response.id`**.

## 1. Mặc định của các thư viện?

| Thư viện | Cấu hình | Mặc định |
|---|---|---|
| Spring AI chat | `spring.ai.chat.observations.log-prompt`, `log-completion` | `false` |
| Spring AI tool | `spring.ai.tools.observations.include-content` | `false` |
| Spring AI vector store | `spring.ai.vectorstore.observations.log-query-response` | `false` |
| OTel GenAI instrumentation | `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` | `NO_CONTENT` |

Trong semantic conventions, `gen_ai.input.messages` và `gen_ai.output.messages` là **opt-in**, ghi chú là có thể chứa dữ liệu nhạy cảm.

## 2. Vì sao không đẩy vào log chung?

- **Cả team và mọi dashboard** đọc được log.
- Hạn lưu log thường **30–90 ngày**, không theo chính sách dữ liệu khách.
- **Không có bước lọc PII**: số điện thoại, email, số thẻ nằm nguyên văn.

## 3. Kho mẫu riêng trông thế nào?

- Bảng `llm_sample` **có phân quyền**, **lọc PII trước khi ghi**, lấy mẫu **1–5%**, hạn lưu ngắn.
- Lưu **biến điền vào template** và `prompt_version`; template nằm trong Git.
- 2% của 100.000 call/ngày = **2.000 mẫu**, dư cho chấm chất lượng hằng tuần.

## Câu hỏi nối tiếp

- **Kiểm toán bắt lưu mọi câu trả lời?** Vẫn kho riêng, mã hoá, phân quyền.
- **Debug một ca cụ thể?** Bật tạm cho một tenant hoặc request có đồng ý, có thời hạn.
- **Bẫy:** "Chỉ log ở staging là an toàn." Staging thường chứa bản sao dữ liệu thật.

::::deep[Vì sao lưu biến thay vì prompt đã ghép]
Prompt đã ghép = template + biến; template giống nhau ở mọi call và đã nằm trong Git theo `prompt_version`. Lưu biến (câu hỏi đã lọc PII, id tài liệu RAG, tham số) cùng `prompt_version` giảm dung lượng nhiều lần và cho phép **dựng lại prompt** khi cần điều tra, hoặc **chạy lại** mẫu với prompt mới để so sánh, mà không phải lưu bản sao toàn văn dữ liệu khách.
::::
