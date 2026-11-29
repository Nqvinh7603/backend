---
title: "PM muốn một con số chắc chắn cho deadline, hoặc ước lượng của bạn đã sai nhiều. Bạn xử lý thế nào?"
level: senior
access: pro
order: 320
subtopic: estimation
tags: [estimation, stakeholder, trade-off]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, handling-technical-disagreement]
---

## Trả lời ngắn

Mình không đưa con số chắc chắn khi chưa có cơ sở, nhưng cũng không từ chối: đưa **một khoảng kèm độ tin cậy**, nêu **giả định**, và đề xuất **đòn bẩy** (cắt phạm vi, thêm người đúng chỗ, dời ngày). Ngày cố định thì phạm vi phải linh hoạt. Ước lượng sai thì **báo sớm** kèm nguyên nhân và lựa chọn.

## 1. Trao đổi trade-off với PM thế nào?

- "Với phạm vi hiện tại, mình tự tin **85%** là xong trong **5–7 tuần**."
- "Nếu cần chắc ngày 1/3, bản đầu chỉ có thanh toán thẻ; ví điện tử làm bản sau."
- Đưa bảng **phương án, phạm vi, ngày, rủi ro** để PM chọn.

PM là người quyết; việc của mình là làm trade-off **minh bạch**.

## 2. Khi ước lượng sai nhiều (STAR)

- **Situation**: đồng bộ tồn kho ước lượng 2 tuần, hết tuần đầu mới làm 20%.
- **Task**: báo sớm, đưa dự án về đường ray.
- **Action**: báo PM ngay trong ngày, không đợi sprint review. Nguyên nhân: API đối tác phân trang không ổn định. Hai lựa chọn: làm đủ thêm 2 tuần, hoặc đồng bộ ban đêm trước, real-time sau. Team chọn phương án hai.
- **Result**: giao bản đồng bộ ban đêm đúng hạn; team thêm bước **spike** (thử nghiệm ngắn) bắt buộc cho mọi việc tích hợp bên ngoài.

## 3. Giúp team ước lượng tốt hơn theo thời gian?

- So ước lượng với thực tế trong retro, tìm **loại việc hay lệch**.
- Dự báo bằng **dữ liệu lịch sử** (cycle time, throughput), không chỉ cảm giác.
- Chia việc nhỏ hơn: việc càng nhỏ, sai số càng nhỏ.
- Ghi lại **việc ẩn** hay bị quên: migration, đối soát, phê duyệt bảo mật.

## Tóm tắt

- Đưa khoảng kèm độ tin cậy và giả định, không đưa một con số.
- Ngày cố định thì cắt phạm vi; PM quyết, mình làm trade-off minh bạch.
- Lệch thì báo ngay, kèm nguyên nhân và lựa chọn.
- Cải thiện ước lượng bằng retro, dữ liệu lịch sử, việc nhỏ hơn.

## Câu hỏi nối tiếp

- **PM ép cam kết ngày ngắn hơn?** Ghi rõ rủi ro bằng văn bản, đề xuất cắt phạm vi; không âm thầm cắt test.
- **Điều gì làm câu trả lời ghi điểm?** Nhận phần trách nhiệm của mình trong chuyện ước lượng sai, không đổ lỗi.
- **Bẫy:** "Thêm người sẽ xong sớm hơn." Thêm người muộn thường làm chậm hơn (luật Brooks).

::::deep[Luật Brooks và vì sao thêm người muộn làm chậm]
Luật Brooks: thêm người vào dự án phần mềm đang trễ làm nó trễ hơn. Người mới cần onboarding, người cũ mất thời gian kèm, và số kênh giao tiếp tăng theo kiểu n(n−1)/2. Thêm người chỉ giúp khi việc chia được thành phần độc lập và người mới đã quen codebase.
::::
