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

Cache prompt là **cache theo phần đầu**: phần đầu phải **giống hệt từng byte** giữa các request. Đưa **phần cố định lên đầu, phần thay đổi xuống cuối**.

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

## 1. Vì sao tỉ lệ cache gần 0?

Giống tra từ điển theo trang đã đánh dấu: chỉ cần chữ đầu khác là mở sai trang, phải tra lại từ đầu. System prompt mở đầu bằng `Now: 2026-12-01T10:15:03Z` làm mỗi request có phần đầu khác, nên không lần nào trúng cache.

## 2. Sắp xếp prompt thế nào?

- Với Anthropic, prefix tính theo thứ tự: tool → system → messages.
- Đầu: hướng dẫn cố định, mô tả tool theo thứ tự cố định.
- Cuối: giờ hiện tại, dữ liệu người dùng, câu hỏi.
- JSON sắp key cố định; prompt phải đủ dài trên ngưỡng tối thiểu để được cache.

## 3. Kiểm tra thế nào?

- Test gửi hai request liên tiếp, kiểm request thứ hai có token đọc từ cache.
- Metric tỉ lệ token đọc từ cache theo tính năng.
- Với Anthropic, ghi cache có phí: phần đầu đổi liên tục còn đắt hơn không cache.

## Câu hỏi nối tiếp

- **Định tuyến nhiều model ảnh hưởng gì?** Cache tách theo model, chia nhỏ ra là ít trúng hơn.
- **TTL dài hơn có giúp không?** Không, nếu phần đầu vẫn khác mỗi lần.
- **Bẫy:** "Bật prompt caching là tự tiết kiệm." Phần đầu không ổn định thì không lần nào trúng.
