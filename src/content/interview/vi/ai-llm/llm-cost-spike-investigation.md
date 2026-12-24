---
title: "Hoá đơn LLM tăng từ 1.200 USD lên 9.800 USD trong một tháng và không ai chỉ ra được endpoint nào. Bạn điều tra và phòng lần sau thế nào?"
level: senior
access: pro
order: 330
subtopic: cost-observability
tags: [llm, cost, observability, incident]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-prompt-content-logging-pii, prompt-regression-ci-gate-and-model-alias]
quiz:
  question: "Hoá đơn LLM tăng 8 lần trong một tháng, tổng token theo endpoint không chỉ ra thủ phạm. Bước điều tra tiếp theo?"
  options:
    - "Đổi ngay sang model rẻ nhất cho mọi tính năng để cắt chi phí"
    - "Tách token theo feature, model, prompt version, xem phân phối mỗi request"
    - "Mở ticket với provider vì chắc chắn họ đã tính tiền sai tháng này"
    - "Tắt prompt caching vì cache làm tăng số token tính tiền"
  answer: 1
  why: "Tổng che mất chỗ phình; xem phân phối token vào mỗi request theo feature và prompt version mới lộ ra lịch sử nhét nguyên, RAG lấy quá nhiều đoạn hay agent lặp tool. Đổi model mù quáng không sửa nguyên nhân."
  wrong:
    - "Giá mỗi token giảm nhưng chỗ phình vẫn còn và chưa ai biết nó ở đâu; chất lượng thì có thể tụt."
    - "Hoá đơn tính từ token bạn gửi. Chưa xem `usage` của chính mình thì chưa có cơ sở nói provider tính sai."
    - "Token đọc từ cache được tính rẻ hơn token vào thường, nên tắt cache chỉ làm hoá đơn tăng thêm."
---

## Trả lời ngắn

Tách token theo **tính năng, model, phiên bản prompt**, rồi xem **phân phối token vào mỗi request**, không chỉ tổng. Thủ phạm hay gặp: **ngữ cảnh phình** và **agent lặp tool**.

```mermaid
flowchart TD
  A["Token theo feature × model"] --> B["p50/p95 token vào<br/>mỗi request"]
  B --> C["Số lượt tool<br/>mỗi request"]
  C --> D["So theo prompt_version"]
  D --> E["Tỉ lệ cache đọc"]
```

**3 ý phải nói:**

1. Tổng che mất chỗ phình.
2. Đo token vào, ra riêng.
3. Cảnh báo theo ngân sách ngày.

## 1. Điều tra theo thứ tự nào?

Giống hoá đơn điện tăng gấp 8: xem tổng thì không biết, phải xem từng thiết bị và giờ nào tăng.

- Tách theo `feature` và `prompt_version`: tăng từ lúc deploy nào?
- Xem phân phối token vào mỗi request (p50, p95), không chỉ trung bình.
- Mở vài request ở p95 trở lên xem chứa gì.

## 2. Thủ phạm hay gặp?

| Nguyên nhân | Dấu hiệu |
|---|---|
| Nhét nguyên lịch sử hội thoại | token vào tăng dần theo độ dài session |
| RAG lấy quá nhiều đoạn | token vào nhảy vọt sau khi đổi top-k |
| Agent lặp tool | số vòng tool mỗi request tăng, token tăng gần bình phương |

## 3. Phòng lần sau thế nào?

- Cảnh báo khi chi phí ngày vượt ngân sách.
- Đổi prompt qua cấu hình để quay lui nhanh.
- Giới hạn số lượt tool và độ dài lịch sử gửi đi.

## Câu hỏi nối tiếp

- **Đo ở đâu cho đủ?** Bọc ngoài cả vòng gọi tool để tính hết mọi lượt.
- **Đổi sang model rẻ hơn có giải quyết không?** Chỉ giảm giá đơn vị; ngữ cảnh vẫn phình.
- **Bẫy:** "Xem tổng token theo endpoint là ra thủ phạm." Tổng che mất request phình; phải xem phân phối.
