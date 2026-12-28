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
  why: "Lời gọi LLM chậm cộng retry giữ thread lâu, cùng pool với API quan trọng nên pool cạn thì mọi API cùng dừng. Sửa bằng bulkhead riêng, deadline, một lớp retry và circuit breaker; thêm retry chỉ làm nặng hơn."
  wrong:
    - "Provider chỉ trả lời các lời gọi tới nó; nó không can thiệp được vào traffic của API thanh toán."
    - "Lưu một câu trả lời dài không khoá database. API thanh toán ngừng phục vụ vì không còn thread rảnh để nhận request."
    - "Ngược lại: retry làm mỗi request giữ thread lâu hơn và nhận thêm lỗi 429. Thêm retry chỉ làm nặng hơn."
---

## Trả lời ngắn

Lời gọi LLM chậm, lại retry, nên giữ thread rất lâu. API thanh toán dùng chung pool đó nên hết thread theo. Tắt tính năng LLM bằng feature flag trước, rồi mới tách pool.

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

## 1. LLM chậm làm cạn thread pool chung

Service có 200 thread. Bình thường lời gọi LLM mất 2 giây, 10 request mỗi giây giữ 20 thread. Provider chậm lại, cộng thêm retry, mỗi request giờ giữ 20 giây: 10 × 20 = 200, vừa hết pool. API thanh toán không gọi LLM nhưng cũng cần thread, mà hết rồi.

Thread dump cho thấy phần lớn thread đang chờ HTTP tới provider.

## 2. Xử lý sự cố trong 15 phút đầu

Tắt tính năng LLM bằng feature flag. Chưa có flag thì hạ timeout và bỏ retry để thread được trả lại. Theo dõi pool và latency của API thanh toán tới khi về mức cũ.

## 3. Bulkhead, circuit breaker và thứ tự fallback

Giới hạn số lời gọi LLM chạy cùng lúc bằng pool riêng hoặc `Semaphore` (bulkhead). Hết chỗ thì trả fallback ngay, không xếp hàng. Mỗi request có deadline tổng và một lớp retry, tôn trọng `retry-after`. Circuit breaker phải đếm cả lời gọi chậm, vì provider chậm vẫn có thể trả 200.

Thứ tự fallback:

1. Provider hoặc region khác.
2. Model nhỏ hơn.
3. Câu mặc định, báo tính năng tạm nghỉ.

Khi provider ổn lại, mở dần theo token mỗi phút để khỏi dính 429 lần nữa.

## Câu hỏi nối tiếp

- **Bật virtual thread có hết chuyện này không?** Đỡ cạn thread, nhưng thiếu `Semaphore` thì hàng nghìn lời gọi dồn sang provider cùng lúc.
- **Chuyển sang provider khác có cần chuẩn bị gì?** Thử prompt trước, vì model kia chưa chắc trả lời tốt.
- **Bẫy:** Thấy 429 thì tăng retry. Provider đang quá tải nhận thêm request, còn thread bên mình bị giữ lâu hơn.
