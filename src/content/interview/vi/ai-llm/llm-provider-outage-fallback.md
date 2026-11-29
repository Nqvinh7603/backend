---
title: "Provider LLM chậm và trả 429, cả service sập theo: chẩn đoán và sửa thế nào?"
level: senior
access: pro
order: 130
subtopic: llm-calls
tags: [llm, incident, bulkhead, circuit-breaker, fallback]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-call-timeout-retry-deadline, circuit-breaker-bulkhead-cascading-failure]
---

## Trả lời ngắn

Đây là **lỗi dây chuyền**: lời gọi LLM chậm cộng retry **giữ thread lâu**, LLM **dùng chung thread pool** với API quan trọng nên pool cạn thì **mọi thứ cùng chết**. Trước mắt **tắt tính năng bằng feature flag** hoặc giảm traffic tới LLM; sửa gốc bằng **bulkhead riêng**, **deadline tổng**, **một lớp retry** theo `retry-after`, **circuit breaker** và **fallback**.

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

## Tóm tắt

- LLM chậm + pool chung = mọi API cùng chết.
- Cứu trước: feature flag, giảm retry, hạ timeout.
- Bulkhead riêng, circuit breaker tính cả gọi chậm.
- Fallback nhiều tầng, bật lại dần.

## Câu hỏi nối tiếp

- **Fallback sang model khác có rủi ro gì?** Prompt và kiểm chất lượng viết cho model chính; model phụ cần bộ kiểm riêng.
- **Điều gì ghi điểm?** Phân biệt cứu traffic ngay (feature flag) với sửa gốc (cách ly tài nguyên).
- **Bẫy:** "Provider lỗi thì lỗi của provider." Việc cả hệ thống sập là do mình không cách ly tài nguyên.

::::deep[Vì sao 429 theo token/phút bất ngờ]
Rate limit của LLM provider thường có nhiều trục: request/phút, **token vào/phút**, token ra/phút. Một đợt request với prompt dài (ví dụ RAG kèm 20.000 token) chạm trần token vào/phút khi số request còn thấp. Dashboard chỉ theo request/phút sẽ không thấy. Theo dõi token/phút so với hạn mức, và dùng bulkhead/rate limiter phía mình theo **token** chứ không chỉ theo số request.
::::
