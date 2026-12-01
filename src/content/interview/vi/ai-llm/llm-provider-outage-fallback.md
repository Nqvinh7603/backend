---
title: "Provider LLM chậm và trả 429, cả service sập theo: chẩn đoán và sửa thế nào?"
level: senior
access: pro
order: 240
subtopic: llm-calls
tags: [llm, incident, bulkhead, circuit-breaker, fallback]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-call-timeout-retry-deadline, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "Provider LLM chậm và trả 429; API thanh toán không dùng LLM cũng timeout theo. Nguyên nhân gốc hay gặp nhất?"
  options:
    - "Provider LLM chặn luôn cả traffic đi ra của API thanh toán"
    - "Database bị khoá vì các câu trả lời LLM quá dài khi được lưu"
    - "Thiếu retry nên các lời gọi LLM thất bại quá nhanh và dồn dập"
    - "Dùng chung thread pool: gọi LLM chậm + retry giữ thread, cạn pool"
  answer: 3
  why: "Lời gọi LLM chậm cộng retry giữ thread lâu, cùng pool với API quan trọng nên pool cạn là mọi thứ chết theo. Sửa bằng bulkhead riêng, deadline, một lớp retry và circuit breaker; thêm retry chỉ làm nặng hơn."
---

## Trả lời ngắn

Đây là **lỗi dây chuyền**: LLM chậm cộng retry **giữ thread lâu**, lại **dùng chung thread pool** với API quan trọng, nên pool cạn là **mọi thứ cùng chết**. Cứu ngay bằng **feature flag**; sửa gốc bằng **bulkhead, circuit breaker, fallback**.

```mermaid
flowchart TD
  R["Request cần LLM"] --> B["Bulkhead: tối đa N"]
  B -->|"hết chỗ"| F["Fallback ngay"]
  B --> C["Circuit breaker"]
  C -->|"mở: lỗi, chậm"| F
  C --> L["Provider LLM"]
```

**3 ý phải nói:**

1. 15 phút đầu: **tắt tính năng bằng feature flag**, **giảm retry, hạ timeout** để trả thread cho API khác.
2. Sửa gốc: **bulkhead riêng**, **deadline tổng**, **một lớp retry** theo `retry-after`, **circuit breaker tính cả gọi chậm**.
3. **Fallback có thứ tự**: provider/region khác → model nhỏ hơn → câu mặc định; **bật lại dần** theo token/phút.

## 1. Dấu hiệu nhận ra?

- p99 lời gọi LLM tăng vọt (**4 s lên 38 s**), tỉ lệ **429** tăng.
- Thread pool web **bận 100%**; API **không dùng LLM cũng lỗi**.
- 429 thường tính theo **token/phút**, không chỉ request/phút: prompt dài chạm giới hạn sớm.

## 2. 15 phút đầu làm gì?

1. **Tắt tính năng** hoặc về tỉ lệ nhỏ người dùng bằng feature flag.
2. **Giảm retry, hạ timeout**: thread được trả lại là API khác hồi phục.
3. **Ghi số liệu** (token/phút, tỉ lệ 429) để xin tăng rate limit.

## 3. Sửa gốc gồm gì?

- **Bulkhead**: tối đa N lời gọi LLM cùng lúc, hết chỗ thì **trả fallback ngay**.
- **Circuit breaker** (Resilience4j) mở theo tỉ lệ lỗi **và tỉ lệ gọi chậm**.
- **Fallback có thứ tự**: region hoặc provider khác → model nhỏ hơn → câu trả lời mặc định; **log nhánh đã dùng**.
- **Bật lại dần** (canary) theo token/phút đo được.

## Câu hỏi nối tiếp

- **Fallback sang model khác có rủi ro gì?** Prompt và kiểm chất lượng viết cho model chính; model phụ cần bộ kiểm riêng.
- **Điều gì ghi điểm?** Phân biệt cứu traffic ngay (feature flag) với sửa gốc (cách ly tài nguyên).
- **Bẫy:** "Provider lỗi thì lỗi của provider." Việc cả hệ thống sập là do mình không cách ly tài nguyên.

::::deep[Vì sao 429 theo token/phút bất ngờ]
Rate limit của LLM provider thường có nhiều trục: request/phút, **token vào/phút**, token ra/phút. Một đợt request với prompt dài (ví dụ RAG kèm 20.000 token) chạm trần token vào/phút khi số request còn thấp. Dashboard chỉ theo request/phút sẽ không thấy. Theo dõi token/phút so với hạn mức, và dùng bulkhead/rate limiter phía mình theo **token** chứ không chỉ theo số request.
::::
