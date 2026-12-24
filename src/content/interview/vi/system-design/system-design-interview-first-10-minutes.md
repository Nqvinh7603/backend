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

**Không vẽ hộp ngay.** Dành **5–10 phút hỏi** để chốt phạm vi, quy mô và **NFR quan trọng nhất**, viết giả định lên bảng, xin xác nhận, rồi mới ước lượng và thiết kế.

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

## 1. Chia 45–60 phút thế nào?

Giống thợ may: đo người trước rồi mới cắt vải.

| Giai đoạn | Thời gian |
|---|---|
| Làm rõ yêu cầu | 5–10' |
| Ước lượng | 3–5' |
| API + data model | 5–10' |
| Thiết kế tổng thể | 10–15' |
| Đào sâu 1–2 nút thắt | 10–15' |

## 2. Hỏi những câu gì?

- **Ai** dùng? Hành động nào **xảy ra nhiều nhất**?
- Dữ liệu nào **không được sai**?
- Có cần **realtime** không?

Mỗi câu nên **làm thay đổi thiết kế**; đừng hỏi dàn trải 20 câu.

## 3. Đề rộng như "thiết kế Twitter"?

Chọn **một lát cắt** và nói rõ:

> "Mình tập trung vào đăng tweet và đọc timeline; tìm kiếm, quảng cáo để ngoài phạm vi. Giả sử 100 triệu DAU."

## Câu hỏi nối tiếp

- **Người phỏng vấn nói "tuỳ bạn"?** Tự chọn giả định hợp lý và nói lý do.
- **Họ chấm gì nhiều nhất?** Cách bạn dẫn dắt và nói to suy nghĩ.
- **Bẫy:** "Hỏi nhiều là thiếu tự tin." Nhảy vào giải pháp khi chưa chốt yêu cầu mới là tín hiệu xấu.
