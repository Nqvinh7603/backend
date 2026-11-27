---
title: "Đã bật prompt caching mà hoá đơn LLM không giảm: vì sao và sửa thế nào?"
level: senior
access: pro
order: 50
tags: [llm, prompt-caching, cost]
posts: [chi-phi-va-do-tre-llm-api]
related: [llm-cost-estimation-tokens, llm-reduce-latency-p99]
---

## Trả lời ngắn

Cache prompt của provider là cache theo **prefix**: phần đầu prompt phải giống hệt từng byte giữa các request. Thứ hay làm hỏng là giờ hiện tại hay id request ở đầu system prompt, thứ tự tool đổi mỗi lần khởi động, JSON không sắp key, hoặc prompt ngắn hơn ngưỡng tối thiểu. Sửa: đặt phần cố định lên đầu, phần đổi xuống cuối, rồi kiểm số token đọc từ cache.

## Giải thích sâu

### Cơ chế (tháng 11/2026)

- **Anthropic**: đánh dấu `cache_control` hoặc bật tự động; sống 5 phút (mỗi lần đọc làm mới), tuỳ chọn 1 giờ. Ghi cache 1,25× (5 phút) hoặc 2× (1 giờ) giá vào; đọc khoảng 0,1× hoặc thấp hơn. Kiểm `usage.cache_read_input_tokens`.
- **OpenAI**: tự động với prefix từ khoảng 1.024 token; kiểm `usage.input_tokens_details.cached_tokens`.
- Cache gắn với model: định tuyến qua nhiều model là chia nhỏ cache.

### Kiểm tra

```java
String system = POLICY_DOC + "\nNgày: " + LocalDate.now();   // phần cố định trước, ngày (không giờ) sau
```

- Test gửi hai request liên tiếp, assert token đọc từ cache > 0.
- Metric tỉ lệ token đọc cache theo tính năng; cảnh báo khi tụt.
- Với Anthropic, prefix bị đổi mỗi request còn tệ hơn không cache: trả giá ghi cache mỗi lần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Traffic thưa, cách nhau 20 phút thì sao?" → cache 5 phút hết hạn giữa hai request; cân nhắc TTL dài hơn nếu số lần đọc đủ bù giá ghi.
- Ý ghi điểm: nói thứ tự render của request (tool → system → messages) quyết định đâu là prefix.
