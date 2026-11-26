---
title: "Mười phút đầu của vòng system design, bạn làm gì với một đề bài mơ hồ?"
level: junior
access: free
order: 20
tags: [interview-process, requirements]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [functional-vs-non-functional-requirements, back-of-envelope-qps-and-downtime, defend-design-trade-offs-in-interview]
---

## Trả lời ngắn

Không vẽ hộp ngay. Dành 5–10 phút hỏi để chốt phạm vi: ai dùng, 2–3 tính năng cốt lõi, cái gì ngoài phạm vi, quy mô (DAU, tỉ lệ đọc/ghi) và NFR quan trọng nhất. Viết các giả định lên bảng và xin người phỏng vấn xác nhận, rồi mới ước lượng, đưa API, data model và kiến trúc tổng thể.

## Giải thích sâu

Một khung 45–60 phút phổ biến:

| Giai đoạn | Thời gian | Kết quả |
|---|---|---|
| Làm rõ yêu cầu | 5–10' | Functional, NFR, ngoài phạm vi |
| Ước lượng | 3–5' | QPS, storage, băng thông |
| API + data model | 5–10' | Endpoint, bảng/khoá chính |
| High-level design | 10–15' | Luồng ghi, luồng đọc |
| Deep dive | 10–15' | 1–2 nút thắt, trade-off |
| Tổng kết | 2–3' | Rủi ro, hướng mở rộng |

Với đề "thiết kế Tinder", đừng cố làm cả app. Chọn lát cắt: "Mình tập trung vào gợi ý hồ sơ gần đây và match khi hai bên cùng swipe phải; chat, thanh toán để ngoài phạm vi. Giả sử 50 triệu DAU, mỗi người 100 swipe/ngày." Câu hỏi nên hỏi: actor là ai, hành động nào xảy ra nhiều nhất, dữ liệu nào không được sai, độ trễ chấp nhận được, có yêu cầu realtime không.

Cùng kỹ thuật này dùng cho pet project hay ticket thật: biến "người dùng có thể đặt phòng" thành actor + mục tiêu → câu hỏi mở (giữ phòng bao lâu, huỷ, múi giờ, hai người đặt cùng phòng) → trong/ngoài phạm vi → tiêu chí chấp nhận Given/When/Then → NFR có số. Câu chưa trả lời được thì ghi thành giả định.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói to suy nghĩ; người phỏng vấn chấm cách bạn dẫn dắt nhiều hơn sơ đồ cuối cùng.
- Hỏi có trọng tâm, không hỏi dàn trải 20 câu; mỗi câu hỏi nên làm thay đổi thiết kế.
- Nếu người phỏng vấn nói "tuỳ bạn", tự chọn giả định hợp lý và nói rõ lý do.
- **Hiểu lầm thường gặp:** hỏi nhiều là thiếu tự tin. Thực ra nhảy vào giải pháp khi chưa chốt yêu cầu là tín hiệu xấu nhất ở vòng này.
