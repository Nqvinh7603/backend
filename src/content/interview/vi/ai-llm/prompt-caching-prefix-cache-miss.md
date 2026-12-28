---
title: "Đã bật prompt caching mà hoá đơn LLM không giảm: vì sao và sửa thế nào?"
level: senior
access: pro
order: 320
subtopic: cost-observability
tags: [llm, prompt-caching, cost]
posts: [chi-phi-va-do-tre-llm-api]
related: [llm-cost-estimation-tokens, llm-reduce-latency-p99]
quiz:
  question: "Đã bật prompt caching nhưng tỉ lệ đọc cache gần 0. System prompt mở đầu bằng `Now: 2026-12-01T10:15:03Z`. Sửa thế nào?"
  options:
    - "Tăng TTL của cache để giữ entry lâu hơn"
    - "Đổi sang model khác hỗ trợ cache tốt hơn cho từng request"
    - "Đưa phần cố định lên đầu, đẩy giờ và phần hay đổi xuống cuối"
    - "Rút system prompt xuống thật ngắn để cache dễ khớp hơn"
  answer: 2
  why: "Cache theo prefix, phần đầu phải giống hệt từng byte; giờ ở đầu làm mỗi request có prefix mới. TTL dài không giúp gì, và prompt quá ngắn còn dưới ngưỡng tối thiểu để được cache."
  wrong:
    - "Entry sống lâu hơn cũng không được đọc, vì mỗi request có prefix khác nhau ngay từ dòng giờ."
    - "Model nào cũng cache theo prefix; dòng giờ ở đầu vẫn làm mỗi request thành một prefix mới."
    - "Dòng giờ ở đầu vẫn phá prefix, và prompt quá ngắn còn dưới ngưỡng tối thiểu để được cache."
---

## Trả lời ngắn

Provider chỉ dùng lại cache khi phần đầu prompt giống hệt từng byte. Đưa phần cố định lên trước, phần hay đổi xuống cuối.

```mermaid
flowchart TD
  A["Tool: thứ tự cố định"] --> B["System: tài liệu cố định"]
  B -->|"hết phần cache được"| C["Phần đổi: ngày, lịch sử"]
  C --> D["Câu hỏi mới"]
  D -->|"kiểm"| E["Token đọc cache > 0"]
```

**3 ý phải nói:**

1. Giờ hoặc id ở đầu prompt phá cache.
2. Thứ tự tool, key JSON phải ổn định.
3. Cache gắn với từng model.

## 1. Timestamp ở đầu prompt làm trượt cache

System prompt của request đầu mở bằng `Now: 2026-12-01T10:15:03Z`. Request sau là `10:15:04Z`. Hai prompt lệch nhau ở chữ số giây, nên 10.000 token chính sách phía sau phải tính lại dù không đổi chữ nào.

Với Anthropic, ghi vào cache (loại 5 phút) đắt hơn token vào thường 25%, nên lần nào 10.000 token đó cũng bị tính như 12.500.

## 2. Thứ tự prompt: tool, system, messages

Anthropic ghép theo thứ tự tool, system, rồi messages. Nên xếp:

1. Mô tả tool, sắp theo tên để app khởi động lại không đổi thứ tự.
2. Hướng dẫn và tài liệu cố định.
3. Ngày giờ, dữ liệu người dùng, câu hỏi.

JSON nhét vào phần cố định thì sắp key theo một thứ tự. Phần này phải đủ dài, dưới mức tối thiểu thì cache bị bỏ qua mà không báo lỗi.

## 3. Kiểm tra token đọc từ cache

Viết test gửi hai request liền nhau, kiểm request thứ hai có token đọc từ cache. Trên production, vẽ tỉ lệ này theo từng tính năng và cảnh báo khi nó tụt. Chỉ cần ai đó thêm tên khách lên đầu prompt là nó rơi gần về 0, còn câu trả lời vẫn đúng nên không ai để ý.

## Câu hỏi nối tiếp

- **Chia request cho nhiều model thì sao?** Mỗi model có cache riêng, nên mỗi cái ít trúng hơn.
- **Tăng TTL có giúp không?** Có, khi request thưa. Phần đầu khác nhau mỗi lần thì giữ lâu mấy cũng không ai đọc.
- **Bẫy:** Rút system prompt thật ngắn cho dễ trúng. Dòng giờ vẫn ở đó, mà prompt có khi tụt dưới mức được cache.
