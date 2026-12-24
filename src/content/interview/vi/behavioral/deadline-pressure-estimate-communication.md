---
title: "PM muốn một con số chắc chắn cho deadline, hoặc ước lượng của bạn đã sai nhiều. Bạn xử lý thế nào?"
level: senior
access: pro
order: 530
subtopic: estimation
tags: [estimation, stakeholder, trade-off]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, handling-technical-disagreement]
quiz:
  question: "PM đòi một ngày xong chắc chắn khi việc còn nhiều ẩn số. Câu trả lời nào page khuyên?"
  options:
    - "Đưa một ngày cụ thể cho PM yên tâm, trễ thì giải thích sau"
    - "Đưa khoảng kèm độ tin cậy và giả định, như 85% xong trong 5–7 tuần"
    - "Từ chối ước lượng cho tới khi hết ẩn số"
    - "Nhân đôi ước lượng của mình rồi báo một ngày"
  answer: 1
  why: "Một khoảng kèm độ tin cậy và giả định cho PM thông tin thật để quyết. Một con số chắc chắn khi chưa có cơ sở là hứa suông; từ chối thì không giúp ai lên kế hoạch."
  wrong:
    - "Đó là hứa khi chưa có cơ sở. Khi trễ, PM đã lỡ cam kết với người khác và bạn mất uy tín."
    - "PM vẫn phải lên kế hoạch ngay bây giờ. Ẩn số hiếm khi hết hẳn, nên từ chối là đẩy rủi ro sang họ."
    - "Nhân đôi vẫn là một con số đoán, không nói ra giả định hay độ tin cậy, nên PM không biết rủi ro nằm đâu."
---

## Trả lời ngắn

Không hứa một ngày chắc chắn, cũng không từ chối: đưa **một khoảng kèm độ tin cậy và giả định**, đề xuất **cắt phạm vi hoặc dời ngày**. Sai thì **báo sớm**.

```mermaid
flowchart TD
  A["PM đòi một ngày chắc"] --> R["Khoảng, độ tin cậy, giả định"]
  R --> F{"Ngày cố định?"}
  F -->|"Có"| S["Cắt phạm vi"]
  F -->|"Không"| D["Đủ phạm vi, ngày theo khoảng"]
  S --> P["PM chọn phương án"]
  D --> P
```

**3 ý phải nói:**

1. Báo khoảng, không báo một ngày.
2. Ngày cố định thì cắt phạm vi.
3. Trễ thì báo sớm.

## 1. Trả lời PM thế nào?

Giống dự báo thời tiết: "80% khả năng mưa chiều nay" hữu ích hơn "chắc chắn mưa lúc 3 giờ".

Câu mẫu: "Với phạm vi hiện tại, mình **85% tin xong trong 5–7 tuần**, giả định API thanh toán ổn định và không đổi yêu cầu. Nếu ngày 15/3 là bắt buộc, mình đề xuất bỏ báo cáo khỏi bản đầu."

## 2. Ngày cố định thì làm gì?

Hỏi: **ngày cố định hay phạm vi cố định?** Không thể cố định cả hai khi còn ẩn số.
- Ngày cố định: xếp tính năng theo ưu tiên, cắt từ dưới lên.
- Thêm người chỉ giúp khi việc chia được.

## 3. Ước lượng đã sai nhiều thì sao?

- **Báo ngay** khi thấy lệch, không đợi tới hạn: "Đã dùng 60% thời gian mà mới xong 30% việc."
- Nêu **nguyên nhân** (API đối tác khác tài liệu) và **lựa chọn** (cắt, dời, thêm người).
- Ghi lại ước lượng và thực tế để lần sau sát hơn.

## Câu hỏi nối tiếp

- **PM vẫn ép một ngày?** Đưa ngày ở mức tin cậy cao (ngày cuối khoảng), ghi rõ giả định bằng văn bản.
- **Báo sớm có làm mình trông yếu?** Ngược lại; báo muộn mới làm mất lòng tin.
- **Bẫy:** đưa một ngày cho PM yên tâm rồi lặng lẽ trễ, hoặc tự nhân đôi ước lượng mà không nói giả định.
