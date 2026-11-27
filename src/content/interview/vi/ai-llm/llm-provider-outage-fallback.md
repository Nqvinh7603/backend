---
title: "Provider LLM chậm và trả 429, cả service sập theo: chẩn đoán và sửa thế nào?"
level: senior
access: pro
order: 30
tags: [llm, incident, bulkhead, circuit-breaker, fallback]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-call-timeout-retry-deadline, circuit-breaker-bulkhead-cascading-failure]
---

## Trả lời ngắn

Đây là lỗi dây chuyền: lời gọi LLM chậm cộng retry giữ thread lâu, LLM dùng chung thread pool với API quan trọng nên khi pool cạn thì mọi thứ cùng chết. Trước mắt tắt tính năng bằng feature flag hoặc giảm traffic tới LLM; sửa gốc bằng bulkhead riêng, deadline tổng, một lớp retry theo `retry-after`, circuit breaker và fallback.

## Giải thích sâu

### Dấu hiệu

- p99 của lời gọi LLM tăng vọt (4 s lên 38 s), tỉ lệ 429 tăng, thread pool web bận 100%, API không dùng LLM cũng lỗi.
- 429 của LLM provider thường tính theo token/phút, không chỉ request/phút: prompt dài chạm giới hạn sớm.

### 15 phút đầu

1. Tắt tính năng hoặc về tỉ lệ nhỏ người dùng bằng feature flag.
2. Giảm retry, hạ timeout; thread được trả là API khác hồi lại.
3. Ghi lại số liệu (token/phút, tỉ lệ 429) để xin tăng rate limit.

### Sửa gốc

- Bulkhead: tối đa N lời gọi LLM cùng lúc, hết chỗ thì trả fallback ngay.
- Circuit breaker (Resilience4j) mở theo tỉ lệ lỗi và tỉ lệ gọi chậm.
- Fallback có thứ tự: region hoặc provider khác → model nhỏ hơn → câu trả lời mặc định; log nhánh đã dùng.
- Bật tính năng dần (canary) theo token/phút đo được.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Fallback sang model khác có rủi ro gì?" → prompt và kiểm chất lượng viết cho model chính; model phụ cần bộ kiểm riêng.
- Ý ghi điểm: phân biệt việc cứu traffic ngay (feature flag) với sửa gốc (cách ly tài nguyên).
