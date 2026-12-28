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
  question: "PM đòi một ngày xong chắc chắn khi việc còn nhiều ẩn số. Trả lời thế nào là tốt nhất?"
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

Đưa một khoảng kèm độ tin cậy và giả định, rồi đề xuất cắt phạm vi hoặc dời ngày. Thấy lệch thì báo ngay hôm đó.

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

## 1. PM nhắn: "15/3 xong chắc chứ?"

API thanh toán chưa ai trong team gọi thử, nên gật đầu lúc này là hứa suông. Từ chối trả lời cũng dở, vì PM vẫn phải lên kế hoạch ngay hôm nay. Nhắn lại:

> Với phạm vi hiện tại, mình 85% tin xong trong 5–7 tuần, giả định API thanh toán ổn định và yêu cầu không đổi. Nếu bắt buộc là 15/3, mình đề xuất bỏ phần báo cáo khỏi bản đầu.

## 2. Ngày đứng yên thì phạm vi phải co lại

Hỏi PM xem ngày hay phạm vi mới là thứ không đổi được. Còn ẩn số mà giữ chặt cả hai thì cuối cùng sẽ làm ẩu hoặc trễ. Ngày không đổi được thì xếp tính năng theo ưu tiên rồi cắt từ dưới lên. Ngày đổi được thì báo theo khoảng.

Thêm người chỉ giúp khi việc chia ra được.

## 3. Hết 60% thời gian, mới xong 30% việc

Giữ tốc độ đó thì làm xong sẽ tốn gấp đôi thời gian đã định. Báo PM ngay hôm nhìn ra con số này. Nói kèm nguyên nhân, ví dụ API đối tác chạy khác tài liệu, và các đường còn đi được: cắt bớt, dời ngày, hoặc thêm người.

Xong dự án, ghi ước lượng cạnh thời gian thực tế.

## Câu hỏi nối tiếp

- **PM vẫn ép một ngày?** Đưa ngày cuối của khoảng, ghi rõ giả định bằng văn bản.
- **Báo sớm có làm mình trông yếu?** Không, báo muộn mới mất lòng tin.
- **Bẫy:** Tự nhân đôi ước lượng rồi im lặng thì PM không biết rủi ro nằm đâu và lần sau sẽ tự chia đôi số của bạn.
