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

1. Chốt **2–3 tính năng cốt lõi** và cái gì **ngoài phạm vi**.
2. Hỏi **quy mô** (DAU, tỉ lệ đọc/ghi) và **NFR số một**; viết **giả định lên bảng** và xin xác nhận.
3. Sau đó mới **ước lượng → API, data model → kiến trúc tổng thể**; đề rộng thì **chọn một lát cắt** và nói rõ.

## 1. Chia 45–60 phút thế nào?

| Giai đoạn | Thời gian | Kết quả |
|---|---|---|
| Làm rõ yêu cầu | 5–10' | Functional, NFR, ngoài phạm vi |
| Ước lượng | 3–5' | QPS, storage, băng thông |
| API + data model | 5–10' | Endpoint, bảng/khoá chính |
| High-level design | 10–15' | Luồng ghi, luồng đọc |
| Deep dive | 10–15' | 1–2 nút thắt, trade-off |
| Tổng kết | 2–3' | Rủi ro, hướng mở rộng |

## 2. Hỏi những câu gì?

- **Actor** là ai?
- Hành động nào **xảy ra nhiều nhất**?
- Dữ liệu nào **không được sai**?
- Độ trễ chấp nhận được? Có cần **realtime** không?

Mỗi câu hỏi nên **làm thay đổi thiết kế**; đừng hỏi dàn trải 20 câu.

## 3. Đề rộng như "thiết kế Tinder" thì sao?

Chọn **một lát cắt** và nói rõ:

> "Mình tập trung vào gợi ý hồ sơ gần đây và match khi hai bên cùng swipe phải; chat, thanh toán để ngoài phạm vi. Giả sử 50 triệu DAU, mỗi người 100 swipe/ngày."

## 4. Dùng cho ticket thật được không?

Được, cùng kỹ thuật:

- "Người dùng đặt được phòng" → **actor + mục tiêu**.
- **Câu hỏi mở**: giữ phòng bao lâu, huỷ, múi giờ, hai người đặt cùng phòng.
- **Trong/ngoài phạm vi** → tiêu chí chấp nhận **Given/When/Then** → NFR có số.
- Câu chưa trả lời được thì ghi thành **giả định**.

## Câu hỏi nối tiếp

- **Người phỏng vấn nói "tuỳ bạn"?** Tự chọn giả định hợp lý và nói rõ lý do.
- **Họ chấm gì nhiều nhất?** Cách bạn dẫn dắt và nói to suy nghĩ, hơn là sơ đồ cuối cùng.
- **Bẫy:** "Hỏi nhiều là thiếu tự tin." Nhảy vào giải pháp khi chưa chốt yêu cầu mới là tín hiệu xấu nhất ở vòng này.

::::deep[Mẫu ghi giả định lên bảng]
Một góc bảng nên có ba khối ngắn: **Trong phạm vi** (gợi ý hồ sơ gần, swipe, match), **Ngoài phạm vi** (chat, thanh toán, kiểm duyệt ảnh), **Giả định** (50M DAU, 100 swipe/người/ngày → ~58K swipe/s trung bình; match phải đúng, gợi ý cũ vài phút được). Mỗi lần người phỏng vấn đổi một giả định, sửa ở đây trước rồi mới sửa thiết kế.
::::
