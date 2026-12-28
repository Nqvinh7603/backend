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
  wrong:
    - "Retention và quyền của log chung đặt cho log vận hành: nhiều người đọc được, hạn lưu không theo chính sách dữ liệu khách."
    - "Mức DEBUG không phải phân quyền: bật lên là nội dung nằm trong cùng log, ai đọc được log đều thấy."
    - "Token chỉ cho biết chi phí, không cho biết câu trả lời đúng hay sai. Chấm chất lượng vẫn cần mẫu nội dung."
---

## Trả lời ngắn

Không bật cho toàn bộ. Prompt chứa dữ liệu khách, còn log chung thì nhiều người đọc được. Lấy 1–5% request, lọc thông tin cá nhân rồi cất vào kho riêng có phân quyền.

```mermaid
flowchart TD
  A["Call LLM"] -->|"metric, trace"| O["Observability chung,<br/>không nội dung"]
  A -->|"1–5% mẫu"| P["Lọc PII"]
  P --> K["Kho riêng phân quyền,<br/>lưu 14–30 ngày"]
  K -->|"gen_ai.response.id"| O
```

**3 ý phải nói:**

1. Log chung thì nhiều người đọc được.
2. Lọc PII trước khi ghi.
3. Nối mẫu với trace qua response id.

## 1. Prompt chứa PII đi vào log chung

"Kiểm tra giúp chị đơn hàng, CCCD của chị là…". Câu này đi nguyên vào prompt. Nếu đang bật ghi nội dung, nó nằm luôn trong log chung, nơi team dev và vận hành tìm hằng ngày.

Hạn lưu ở đó đặt cho log vận hành, không theo chính sách dữ liệu khách. Để ở mức DEBUG không giúp gì, vì bật lên là nội dung vẫn vào đúng chỗ đó.

## 2. Spring AI, OpenTelemetry mặc định không ghi prompt

Spring AI để `log-prompt` và `log-completion` là `false`. OpenTelemetry GenAI cũng không ghi nội dung nếu bạn không bật. Cứ giữ vậy. Token, thời gian, model vẫn có đủ trong metric và trace.

## 3. Lưu mẫu đã lọc PII vào kho riêng

Nhu cầu của team có thật, vì số token không nói được câu trả lời đúng hay sai. Chỉ cần làm ở chỗ khác:

- Lấy 1–5% request, lọc PII rồi mới ghi.
- Nếu đủ dùng thì lưu biến của template và `prompt_version`, khỏi lưu nguyên văn.
- Kèm `gen_ai.response.id` để từ mẫu tìm về trace.
- Giới hạn người đọc, tự xoá sau 14–30 ngày.

Hạn chế là bộ lọc PII vẫn sót, và request bạn cần xem có thể không nằm trong mẫu.

## Câu hỏi nối tiếp

- **Cần xem đúng một request đang lỗi thì sao?** Bật ghi tạm cho user hoặc request đó, có hạn giờ và có audit.
- **Mẫu còn dùng làm gì?** Chọn ra tập vàng để chấm mỗi lần đổi prompt.
- **Bẫy:** Ghi hết trước, lọc PII sau. Lúc job lọc chạy thì dữ liệu gốc đã nằm trong log và cả bản backup.
