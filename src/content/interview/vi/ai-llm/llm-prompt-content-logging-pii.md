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

**Không bật ghi toàn bộ.** Prompt **chứa dữ liệu khách**, nên thư viện **tắt ghi nội dung mặc định**. Lấy **1–5% mẫu đã lọc PII** vào **kho riêng có phân quyền**.

```mermaid
flowchart TD
  A["Call LLM"] -->|"metric, trace"| O["Observability chung,<br/>không nội dung"]
  A -->|"1–5% mẫu"| P["Lọc PII"]
  P --> K["Kho riêng phân quyền,<br/>lưu 14–30 ngày"]
  K -->|"gen_ai.response.id"| O
```

**3 ý phải nói:**

1. Log chung thì ai cũng đọc được.
2. Lọc PII trước khi ghi.
3. Nối mẫu với trace qua response id.

## 1. Mặc định của các thư viện?

Giống phòng khám: hồ sơ bệnh án không dán lên bảng tin chung, chỉ người có quyền mới xem trong phòng hồ sơ riêng.

- Spring AI: `log-prompt`, `log-completion` mặc định `false`.
- OpenTelemetry GenAI: mặc định không ghi nội dung.

## 2. Vì sao không đẩy vào log chung?

| Vấn đề | Hậu quả |
|---|---|
| Ai cũng đọc được | lộ dữ liệu khách cho người không cần |
| Hạn lưu theo chính sách log | giữ dữ liệu cá nhân quá lâu |
| Không lọc PII | số điện thoại, CCCD nằm trong log |

## 3. Kho mẫu riêng trông thế nào?

- Lấy mẫu 1–5% request, lọc PII trước khi ghi.
- Lưu biến của template và `prompt_version`, không lưu nguyên văn khi không cần.
- Gắn `gen_ai.response.id` để nối với trace khi debug.

## Câu hỏi nối tiếp

- **Debug một sự cố cụ thể thì sao?** Bật ghi tạm theo user hoặc request, có hạn, có audit.
- **Mẫu này dùng vào việc gì khác?** Làm tập vàng để chấm chất lượng.
- **Bẫy:** "Bật ghi toàn bộ vào log chung cho dễ debug." Lộ dữ liệu khách và sai chính sách lưu trữ.
