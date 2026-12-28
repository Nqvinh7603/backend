---
title: "Mười phút đầu của vòng system design, bạn làm gì với một đề bài mơ hồ?"
level: junior
access: free
order: 110
subtopic: approach
tags: [interview-process, requirements]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [functional-vs-non-functional-requirements, back-of-envelope-qps-and-downtime, defend-design-trade-offs-in-interview]
quiz:
  question: "Đề bài chỉ có một câu: thiết kế Twitter. Việc đầu tiên nên làm là gì?"
  options:
    - "Vẽ ngay sơ đồ microservices đầy đủ để thể hiện kiến thức"
    - "Chọn database rồi thiết kế schema thật chi tiết"
    - "Hỏi chốt tính năng cốt lõi, quy mô, NFR số một rồi ghi giả định"
    - "Ước lượng QPS ngay từ số người dùng thật của Twitter"
  answer: 2
  why: "Đề mơ hồ thì phạm vi và NFR quyết định cả thiết kế; vẽ hộp hay chọn DB trước là giải sai bài. Ước lượng chỉ có nghĩa sau khi đã chốt quy mô với người phỏng vấn."
  wrong:
    - "Chưa biết phạm vi và quy mô thì sơ đồ đầy đủ rất dễ giải sai bài, và không ai biết hộp nào thật sự cần."
    - "DB và schema phụ thuộc tính năng và NFR. Chưa chốt hai thứ đó thì chọn DB chỉ là đoán."
    - "Quy mô của bài là thứ phải chốt với người phỏng vấn, họ có thể chỉ muốn 10 triệu user. Ước lượng đi sau bước hỏi."
---

## Trả lời ngắn

Dành 5–10 phút hỏi để chốt phạm vi, quy mô và NFR quan trọng nhất. Viết giả định lên bảng, xin xác nhận, rồi mới ước lượng và vẽ sơ đồ.

```mermaid
flowchart TD
  U["Ai dùng?"] --> F["2–3 tính năng cốt lõi"]
  F --> O["Ngoài phạm vi"]
  O --> S["Quy mô: DAU,<br/>tỉ lệ đọc/ghi"]
  S --> N["NFR quan trọng nhất"]
  N --> W["Viết giả định,<br/>xin xác nhận"]
```

**3 ý phải nói:**

1. Chốt 2–3 tính năng cốt lõi.
2. Hỏi quy mô và NFR số một.
3. Ghi giả định lên bảng.

## 1. Thu hẹp đề "thiết kế Twitter" còn hai tính năng

Twitter có đăng bài, timeline, tìm kiếm, tin nhắn, quảng cáo. Một buổi 45 phút không đủ cho chừng đó, nên hãy nói rõ bạn chọn phần nào:

> "Mình tập trung vào đăng tweet và đọc timeline; tìm kiếm, quảng cáo để ngoài phạm vi. Giả sử 100 triệu DAU."

Viết lên bảng rồi hỏi người phỏng vấn có đồng ý không. Nếu họ chỉ muốn 10 triệu user, sửa một con số lúc này dễ hơn nhiều so với sửa cả sơ đồ.

## 2. Ba câu hỏi làm thay đổi thiết kế

- Hành động nào xảy ra nhiều nhất? Đọc nhiều hơn ghi hẳn thì nghĩ tới cache và read replica.
- Dữ liệu nào không được sai? Số dư cần transaction, còn số lượt thích trễ vài giây vẫn ổn.
- Có cần realtime không? Nếu có thì phải tính tới WebSocket.

Câu nào trả lời thế nào thiết kế cũng vậy thì bỏ qua.

## 3. Phân bổ thời gian cho buổi 45–60 phút

| Giai đoạn | Thời gian |
|---|---|
| Làm rõ yêu cầu | 5–10' |
| Ước lượng | 3–5' |
| API + data model | 5–10' |
| Thiết kế tổng thể | 10–15' |
| Đào sâu 1–2 nút thắt | 10–15' |

## Câu hỏi nối tiếp

- **Người phỏng vấn nói "tuỳ bạn" thì sao?** Tự chọn một giả định hợp lý, nói lý do rồi đi tiếp.
- **Họ chấm gì nhiều nhất?** Cách bạn dẫn dắt buổi nói chuyện và nói ra suy nghĩ của mình.
- **Bẫy:** Sợ hỏi nhiều bị coi là thiếu tự tin nên vẽ luôn, tới phút 30 mới biết mình thiết kế sai phạm vi.
