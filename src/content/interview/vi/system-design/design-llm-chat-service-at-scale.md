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
    - "10 request mỗi cái 100k token vẫn là 1 triệu token mỗi phút, còn người dùng bình thường thì bị giới hạn không cần thiết."
    - "Timeout dài hơn cho request khổng lồ chạy trọn vẹn, tức là tốn GPU hơn chứ không giảm."
    - "Prompt 100k token gần như không bao giờ trùng nhau từng chữ, nên cache hiếm khi trúng."
---

## Trả lời ngắn

Chat API đẩy từng đoạn chữ về client qua SSE. Trước GPU có giới hạn token theo gói và hàng đợi ưu tiên gói trả phí.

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
2. Giới hạn theo token, không theo số request.
3. Hàng đợi theo gói bảo vệ GPU khi quá tải.

## 1. Stream câu trả lời qua SSE

Model cần 10–20 giây để sinh xong 500 token. Chờ đủ mới trả thì người dùng nhìn màn hình trống suốt lúc đó. Đẩy từng đoạn qua SSE thì khoảng 1 giây là họ đọc được chữ đầu.

Đổi lại, mỗi câu trả lời giữ kết nối 10–20 giây. Dùng virtual thread hoặc WebFlux để các kết nối này không chiếm hết thread.

## 2. Ước lượng 25 tỷ token mỗi ngày

Giả sử một lượt chat có 2.000 token vào, gồm cả lịch sử, và 500 token ra. 1 triệu người, mỗi người 10 lượt là 10 triệu lượt, tức 25 tỷ token. Hoá đơn đi theo con số này, nên giới hạn phải đếm token vào và ra mỗi phút theo từng gói.

Có ba cách giảm:

- Tóm tắt lịch sử dài.
- Bật prompt caching cho system prompt.
- Chuyển câu hỏi dễ sang model nhỏ.

## 3. Hàng đợi có giới hạn khi GPU quá tải

Hàng đợi vô hạn chỉ làm mọi người chờ tới lúc timeout. Đặt giới hạn, đầy thì trả `429` kèm `Retry-After`. Gói trả phí được ưu tiên, gói miễn phí có thể chuyển sang model rẻ hơn. Nhà cung cấp model lỗi thì chuyển sang bên dự phòng, xem [khi provider sập](https://steelreed.com/interview/ai-llm/llm-provider-outage-fallback/).

## Câu hỏi nối tiếp

- **Người dùng đóng tab giữa chừng?** Huỷ lời gọi model để khỏi trả tiền token thừa.
- **Lưu tin nhắn lúc nào?** Câu hỏi lưu ngay, câu trả lời lưu khi stream xong hoặc bị ngắt.
- **Bẫy:** Chỉ giới hạn số request thì prompt 100k token vẫn lọt qua, dù nó tốn token bằng 40 lượt chat ở ví dụ trên.
