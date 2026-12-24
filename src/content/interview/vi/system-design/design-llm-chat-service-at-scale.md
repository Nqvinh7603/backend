---
status: hidden
title: "Thiết kế dịch vụ chat AI (kiểu ChatGPT) cho 1 triệu người dùng: streaming, giới hạn token và chi phí GPU?"
level: senior
access: pro
order: 670
subtopic: deep-designs
tags: [llm, streaming, sse, rate-limiting, cost]
related: [llm-streaming-sse-vs-async-job, llm-cost-estimation-tokens, llm-provider-outage-fallback]
quiz:
  question: "Dịch vụ chat AI giới hạn 60 request/phút mỗi người, nhưng hoá đơn GPU vẫn tăng vọt vì vài người gửi prompt 100k token. Sửa gì?"
  options:
    - "Giảm xuống 10 request mỗi phút cho mọi người"
    - "Tăng timeout để request dài chạy xong"
    - "Giới hạn theo token (vào + ra) mỗi phút, theo gói"
    - "Cache mọi câu trả lời theo nội dung prompt"
  answer: 2
  why: "Chi phí tỉ lệ với token, không với số request. Đếm token vào và ra theo gói mới chặn đúng thứ tốn tiền; giảm số request vẫn để lọt prompt khổng lồ, cache ít trúng vì prompt khác nhau."
  wrong:
    - "10 request mỗi cái 100k token vẫn là 1 triệu token mỗi phút, còn người dùng bình thường thì bị siết oan."
    - "Timeout dài hơn cho request khổng lồ chạy trọn vẹn, tức là tốn GPU hơn chứ không giảm."
    - "Prompt 100k token gần như không bao giờ trùng nhau từng chữ, nên cache hiếm khi trúng."
---

## Trả lời ngắn

**Stream qua SSE** (server đẩy từng đoạn chữ) để chữ đầu hiện sau ~1 giây. Trước GPU đặt **giới hạn theo token** và **hàng đợi theo gói**.

```mermaid
flowchart TD
  C["Client"] -->|"SSE"| G["Chat API"]
  G --> L["Giới hạn token theo gói"]
  L --> Q["Hàng đợi, ưu tiên gói trả phí"]
  Q --> M["Model: GPU hoặc nhà cung cấp"]
  G --> D["DB: hội thoại, token đã dùng"]
```

**3 ý phải nói:**

1. Stream để chữ đầu hiện sớm.
2. Giới hạn theo token, không theo request.
3. Hàng đợi theo gói che GPU khan hiếm.

## 1. Vì sao stream?

Giống người kể chuyện nói từng câu thay vì im 30 giây rồi đọc một mạch. Câu trả lời 500 token mất 10–20 giây; stream thì chữ đầu tiên hiện sau ~1 giây. Kết nối SSE giữ lâu nên dùng virtual thread hoặc WebFlux, không chiếm thread cổ điển.

## 2. Chi phí tính thế nào?

| Thứ đo | Ví dụ |
| --- | --- |
| Token mỗi lượt | 2.000 vào + 500 ra |
| Lượt mỗi ngày | 1 triệu người × 10 = 10 triệu |
| Token mỗi ngày | ~25 tỷ: con số quyết định hoá đơn |

Giảm: cắt bớt lịch sử dài (tóm tắt), **prompt caching** phần hệ thống, model nhỏ cho câu dễ.

## 3. GPU quá tải thì sao?

- Hàng đợi có hạn; đầy thì trả `429` kèm thời gian chờ.
- Gói trả phí ưu tiên; gói miễn phí có thể chuyển model rẻ.
- Nhà cung cấp lỗi: chuyển nhà dự phòng, xem [provider sập](https://steelreed.com/interview/ai-llm/llm-provider-outage-fallback/).

## Câu hỏi nối tiếp

- **Người dùng đóng tab giữa chừng?** Huỷ lời gọi model để khỏi trả tiền token thừa.
- **Lưu tin nhắn lúc nào?** Lưu câu hỏi ngay, câu trả lời khi stream xong hoặc bị ngắt.
- **Bẫy:** "Giới hạn số request là đủ." Một prompt 100k token tốn bằng hàng trăm request thường.
