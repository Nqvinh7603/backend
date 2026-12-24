---
title: "Bạn ước lượng một tính năng mới như thế nào, nhất là khi có nhiều điều chưa biết?"
level: mid
access: pro
order: 520
subtopic: estimation
tags: [estimation, planning]
posts: [uoc-luong-va-chia-viec]
related: [deadline-pressure-estimate-communication, onboarding-new-developer]
quiz:
  question: "Tính năng có phần tích hợp API bên thứ ba bạn chưa từng dùng. Cách ước lượng page khuyên là gì?"
  options:
    - "Ước lượng gộp một con số rồi cộng thêm 20% buffer"
    - "Chia theo tầng DB, service, UI rồi cộng các phần lại"
    - "Spike có timebox cho phần chưa biết, rồi báo khoảng kèm giả định"
    - "Chưa ước lượng, cứ làm rồi báo khi xong"
  answer: 2
  why: "Ẩn số thì làm spike có timebox trước, rồi báo một khoảng kèm giả định và rủi ro. Chia theo tầng kỹ thuật không phải lát dọc giao được giá trị, và không làm ẩn số biến mất."
  wrong:
    - "Buffer 20% là số đoán cho một phần bạn chưa biết gì. API lạ có thể tốn gấp mấy lần."
    - "Chia theo tầng không làm ẩn số về API bên thứ ba nhỏ đi, và từng tầng riêng lẻ không giao được giá trị."
    - "Team và PM không lên kế hoạch được. Người phỏng vấn nghe ra bạn né cam kết thay vì giảm ẩn số."
---

## Trả lời ngắn

Chia tính năng thành **lát dọc** nhỏ, **ước lượng ba điểm** cho từng lát, tách điều chưa biết thành **spike có timebox**, rồi báo **một khoảng kèm giả định**, không phải một con số.

```mermaid
flowchart TD
  S["Làm rõ phạm vi"] --> V["Chia lát dọc"]
  V --> U{"Còn ẩn số lớn?"}
  U -->|"Có"| K["Spike 1–2 ngày"]
  K --> V
  U -->|"Không"| E["Ba điểm O, M, P + việc ẩn"]
  E --> B["Báo khoảng: 6–9 ngày"]
```

**3 ý phải nói:**

1. Chia lát dọc nhỏ.
2. Ẩn số thì spike trước.
3. Báo khoảng kèm giả định.

## 1. Lát dọc là gì?

Giống ăn một chiếc bánh nhiều tầng: cắt miếng từ trên xuống thì miếng nào cũng đủ vị; bóc từng tầng thì phải đợi hết mới ăn được.

Lát dọc là một phần nhỏ chạy được từ đầu tới cuối (API, logic, DB) và giao được giá trị, ví dụ "user xem được lịch sử đơn". Không chia theo tầng "làm DB, rồi service, rồi UI".

## 2. Ước lượng từng lát thế nào?

- **Ba điểm**: lạc quan (O), thường gặp (M), bi quan (P). Ví dụ 2, 3, 6 ngày.
- Cộng **việc hay bị quên**: test, review, migration, log, tài liệu, deploy.
- Phần chưa biết (API bên thứ ba chưa từng dùng): **spike 1–2 ngày** viết thử, rồi ước lượng lại.

## 3. Báo kết quả ra sao?

"Khoảng **6–9 ngày**, giả định API đối tác giống tài liệu. Rủi ro lớn nhất là phần đồng bộ, sẽ biết rõ sau spike thứ Tư." Khi làm, so thực tế với ước lượng và cập nhật sớm nếu lệch.

## Câu hỏi nối tiếp

- **Story point hay ngày?** Tuỳ team; quan trọng là so với thực tế để hiệu chỉnh.
- **Ước lượng cho cả team?** Ước lượng cùng nhau (planning poker), chênh lệch lớn là dấu hiệu có ẩn số.
- **Bẫy:** báo một con số rồi cộng 20% buffer cho yên tâm; ẩn số không biến mất nhờ buffer.
