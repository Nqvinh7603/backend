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
  wrong:
    - "Provider chỉ trả lời các lời gọi tới nó; nó không can thiệp được vào traffic của API thanh toán."
    - "Lưu một câu trả lời dài không khoá database. API thanh toán chết vì không còn thread rảnh để nhận request."
    - "Ngược lại: retry làm mỗi request giữ thread lâu hơn và dội thêm 429. Thêm retry chỉ làm nặng hơn."
---

## Trả lời ngắn

Đây là **lỗi dây chuyền**: LLM chậm cộng retry **giữ thread lâu**, lại **chung thread pool** với API quan trọng, nên pool cạn là **mọi thứ cùng chết**. Cứu ngay bằng **feature flag**.

```mermaid
flowchart TD
  R["Request cần LLM"] --> B["Bulkhead: tối đa N"]
  B -->|"hết chỗ"| F["Fallback ngay"]
  B --> C["Circuit breaker"]
  C -->|"mở: lỗi, chậm"| F
  C --> L["Provider LLM"]
```

**3 ý phải nói:**

1. Pool riêng cho lời gọi LLM.
2. Circuit breaker tính cả gọi chậm.
3. Fallback có thứ tự.

## 1. 15 phút đầu làm gì?

Giống một quầy trong siêu thị kẹt máy quẹt thẻ khiến cả hàng dồn sang làm tắc lối đi: việc đầu tiên là đóng quầy đó.

- Tắt tính năng LLM bằng feature flag.
- Giảm retry, hạ timeout để trả thread cho API khác.
- Theo dõi pool, latency của API thanh toán.

## 2. Sửa gốc gồm gì?

- **Bulkhead**: pool hoặc `Semaphore` riêng cho LLM, cạn cũng không kéo API khác.
- **Deadline tổng** và **một lớp retry**, tôn trọng `retry-after`.
- **Circuit breaker** tính cả gọi chậm, không chỉ gọi lỗi.

## 3. Fallback theo thứ tự nào?

| Bước | Fallback |
|---|---|
| 1 | provider hoặc region khác |
| 2 | model nhỏ hơn |
| 3 | câu trả lời mặc định, báo tạm thời không khả dụng |

Khi provider ổn lại, bật lại dần theo token mỗi phút.

## Câu hỏi nối tiếp

- **Dấu hiệu nhận ra?** API không liên quan cũng timeout, thread pool đầy, nhiều thread chờ HTTP tới provider.
- **Vì sao không retry mạnh hơn?** Retry khi provider quá tải làm nó càng tệ và giữ thread lâu hơn.
- **Bẫy:** "API thanh toán không gọi LLM nên không ảnh hưởng." Chung pool thì cạn cùng nhau.
