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
---

## Trả lời ngắn

Cache prompt là **cache theo prefix**: phần đầu prompt phải **giống hệt từng byte** giữa các request. Sửa bằng cách đưa **phần cố định lên đầu, phần đổi xuống cuối**, rồi **kiểm token đọc từ cache**.

```mermaid
flowchart TD
  A["Tool: thứ tự cố định"] --> B["System: tài liệu cố định"]
  B -->|"hết phần cache được"| C["Phần đổi: ngày, lịch sử"]
  C --> D["Câu hỏi mới"]
  D -->|"kiểm"| E["Token đọc cache > 0"]
```

**3 ý phải nói:**

1. Thủ phạm hay gặp: **giờ hoặc id request ở đầu system prompt**, **thứ tự tool đổi**, **JSON không sắp key**, prompt **dưới ngưỡng tối thiểu**.
2. Thứ tự render là **tool → system → messages**; cache **gắn với model**, định tuyến nhiều model là chia nhỏ cache.
3. Kiểm bằng **test hai request liên tiếp** và **metric tỉ lệ đọc cache**; với Anthropic, prefix đổi liên tục **còn đắt hơn không cache**.

## 1. Cơ chế của các provider (tháng 11/2026)?

| | Anthropic | OpenAI |
|---|---|---|
| Bật | Đánh dấu `cache_control` hoặc tự động | Tự động, prefix từ ~1.024 token |
| Thời gian sống | 5 phút (đọc làm mới), tuỳ chọn 1 giờ | Do provider quản lý |
| Giá | Ghi 1,25× (5 phút) hoặc 2× (1 giờ) giá vào; đọc ~0,1× hoặc thấp hơn | Token cache rẻ hơn |
| Kiểm | `usage.cache_read_input_tokens` | `usage.input_tokens_details.cached_tokens` |

Cache **gắn với model**: định tuyến qua nhiều model là **chia nhỏ cache**.

## 2. Sắp xếp prompt thế nào?

```java
String system = POLICY_DOC + "\nNgày: " + LocalDate.now();   // cố định trước, ngày (không giờ) sau
```

- Thứ tự render request **tool → system → messages** quyết định đâu là prefix.
- Sắp **tool cố định** và **key JSON** theo thứ tự ổn định.

## 3. Kiểm tra thế nào?

- **Test**: gửi hai request liên tiếp, assert token đọc từ cache **> 0**.
- **Metric** tỉ lệ token đọc cache theo tính năng; cảnh báo khi tụt.
- Với Anthropic, prefix đổi mỗi request **còn tệ hơn không cache**: trả giá ghi cache mỗi lần.

## Câu hỏi nối tiếp

- **Traffic thưa, cách nhau 20 phút?** Cache 5 phút hết hạn giữa hai request; cân nhắc TTL 1 giờ nếu số lần đọc đủ bù giá ghi.
- **Định tuyến nhiều model?** Mỗi model một cache; chia traffic làm hit rate tụt.
- **Bẫy:** "Bật caching là tự rẻ." Prefix không ổn định thì không trúng, và với Anthropic còn trả thêm giá ghi.

::::deep[Tính điểm hoà vốn của TTL 1 giờ]
Với TTL 5 phút: ghi 1,25×, đọc ~0,1×. Với 1 giờ: ghi 2×, đọc ~0,1×. Phần trả thêm khi ghi là 0,75× giá vào của prefix; mỗi lần đọc thay vì ghi lại tiết kiệm khoảng 1,15× (so với ghi 5 phút). Nếu trong một giờ có ít nhất một lần đọc mà TTL 5 phút đã hết hạn, TTL 1 giờ thường đã hoà vốn. Đo khoảng cách giữa các request thật trước khi chọn.
::::
