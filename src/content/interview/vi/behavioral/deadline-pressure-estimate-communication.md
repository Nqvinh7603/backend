---
title: "PM muốn một con số chắc chắn cho deadline, hoặc ước lượng của bạn đã sai nhiều. Bạn xử lý thế nào?"
level: senior
access: pro
order: 90
tags: [estimation, stakeholder, trade-off]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, handling-technical-disagreement]
---

## Trả lời ngắn

Mình không đưa một con số chắc chắn khi chưa có cơ sở, nhưng cũng không từ chối: đưa một khoảng kèm độ tin cậy, nêu giả định, và đề xuất các đòn bẩy (cắt phạm vi, thêm người ở đúng chỗ, dời ngày). Nếu ngày cố định thì phạm vi phải linh hoạt. Khi ước lượng sai, mình báo sớm ngay khi thấy lệch, kèm nguyên nhân và các lựa chọn, rồi rút bài học để cải thiện ước lượng của team.

## Giải thích sâu

### Trao đổi trade-off với PM
- "Với phạm vi hiện tại, mình tự tin 85% là xong trong 5–7 tuần."
- "Nếu cần chắc chắn ngày 1/3, mình đề xuất bản đầu chỉ có thanh toán thẻ; ví điện tử làm ở bản sau."
- Đưa ra bảng: phương án, phạm vi, ngày, rủi ro, để PM chọn. Người quyết định là PM; việc của mình là làm trade-off minh bạch.

### Khi ước lượng sai nhiều (STAR mẫu)
- **Situation**: "Tính năng đồng bộ tồn kho ước lượng 2 tuần, sau tuần đầu mới làm 20%."
- **Task**: "Báo sớm và đưa dự án về đường ray."
- **Action**: "Mình báo PM ngay trong ngày, không đợi sprint review: nguyên nhân là API đối tác phân trang không ổn định. Đưa hai lựa chọn: làm đầy đủ thêm 2 tuần, hoặc đồng bộ ban đêm trước, real-time làm sau. Team chọn phương án hai."
- **Result**: "Giao bản đồng bộ ban đêm đúng hạn. Sau đó team thêm bước spike bắt buộc cho mọi việc tích hợp bên ngoài."

### Giúp team ước lượng tốt hơn theo thời gian
- So sánh ước lượng với thực tế trong retro, tìm loại việc hay bị lệch.
- Dùng dữ liệu lịch sử (cycle time, throughput) để dự báo thay vì chỉ dựa vào cảm giác.
- Chia việc nhỏ hơn: việc càng nhỏ, sai số càng nhỏ.
- Ghi lại các "việc ẩn" hay bị quên (migration, đối soát, phê duyệt bảo mật).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Nếu PM ép bạn cam kết ngày ngắn hơn?" → nói rõ rủi ro bằng văn bản, đề xuất cắt phạm vi; không âm thầm cắt test.
- Ý ghi điểm: nhận phần trách nhiệm của mình trong câu chuyện sai, không đổ lỗi.
- **Hiểu lầm thường gặp:** thêm người sẽ xong sớm hơn. Thêm người muộn thường làm chậm hơn (luật Brooks) vì chi phí onboarding và phối hợp.
