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
  question: "Tính năng có phần tích hợp API bên thứ ba bạn chưa từng dùng. Nên ước lượng thế nào?"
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

Chia tính năng thành lát dọc nhỏ, ước lượng ba điểm từng lát. Chỗ chưa biết thì làm spike có timebox rồi mới báo.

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

## 1. Chia lát dọc (vertical slice)

Màn lịch sử đơn hàng chia theo tầng thì làm bảng DB trước, rồi service, rồi UI, và phải tới bước cuối mới có thứ để bấm thử.

Chia lát dọc thì lát đầu là "user xem được danh sách đơn", đi hết từ API qua logic tới DB và dùng được ngay. Lát sau thêm bộ lọc, lát sau nữa đồng bộ đơn từ đối tác. Lát nhỏ dễ đoán hơn, và mới xong lát đầu đã biết mình đoán lệch bao nhiêu.

## 2. Ước lượng ba điểm với PERT

Mỗi lát ghi số ngày khi suôn sẻ (O), khi bình thường (M) và khi xui (P). Với 2, 3 và 6 ngày, công thức PERT (O + 4M + P) / 6 cho khoảng 3,3 ngày. P cách xa O nghĩa là lát đó còn chỗ chưa rõ.

Cộng thêm việc hay bị quên: test, review, migration, log, tài liệu, deploy.

## 3. Spike cho API chưa từng dùng

API đối tác chưa ai gọi thử thì số nào cũng là đoán mò. Dành 1–2 ngày gọi thử thật (spike), hết giờ thì dừng, rồi chia lát và ước lượng lại. Khi đó báo được:

> Khoảng 6–9 ngày, giả định API đối tác chạy đúng tài liệu. Rủi ro lớn nhất là phần đồng bộ, vì spike mới thử với dữ liệu mẫu.

## Câu hỏi nối tiếp

- **Story point hay ngày?** Tuỳ team; quan trọng là so với thực tế để hiệu chỉnh.
- **Ước lượng cho cả team?** Ước lượng cùng nhau (planning poker), chênh lệch lớn là dấu hiệu có ẩn số.
- **Bẫy:** Cộng 20% buffer vào một con số đoán thì vẫn là đoán. API lạ có thể tốn gấp mấy lần, 20% không đỡ nổi.
