---
title: "Postmortem blameless là gì? Thế nào là một action item tốt?"
level: mid
access: pro
order: 100
tags: [postmortem, incident, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, estimating-feature-work]
---

## Trả lời ngắn

Blameless nghĩa là postmortem tìm xem hệ thống và quy trình đã cho phép lỗi xảy ra thế nào, không tìm người để trách. Lý do: nếu bị trách, người ta giấu thông tin, và lần sau một người khác cũng sẽ mắc đúng lỗi đó. Action item tốt thì cụ thể, có người chịu trách nhiệm, có hạn, kiểm chứng được, và ưu tiên những thay đổi làm lỗi không thể xảy ra hoặc được phát hiện sớm hơn, thay vì "cẩn thận hơn".

## Giải thích sâu

### Cấu trúc postmortem
- Tóm tắt, ảnh hưởng (bao nhiêu user, bao lâu, mất bao nhiêu tiền/SLO).
- Timeline theo phút: phát hiện, phản ứng, khắc phục.
- Nguyên nhân gốc và các yếu tố góp phần (thường nhiều hơn một).
- Điều gì đã đi tốt, điều gì may mắn.
- Action items.

Hỏi "vì sao hệ thống cho phép một lệnh xoá chạy trên production mà không cần xác nhận?" thay vì "vì sao A chạy lệnh đó?".

### Action item
| Kém | Tốt |
|---|---|
| "Cẩn thận hơn khi deploy" | "Thêm canary 5% với tự động rollback khi 5xx > 1%, owner: B, hạn 15/12" |
| "Cải thiện monitoring" | "Alert khi Hikari pending > 0 trong 2 phút, kèm link runbook" |
| "Review kỹ migration" | "CI chặn migration khoá bảng lớn (kiểm tra bằng squawk/pg-lint)" |

Thứ tự ưu tiên: loại bỏ khả năng gây lỗi → phát hiện sớm → giảm phạm vi ảnh hưởng → khôi phục nhanh hơn → tài liệu, đào tạo. Theo dõi tỉ lệ action item hoàn thành; postmortem mà action item không ai làm là lãng phí.

### On-call bị đánh thức quá nhiều
Kiểm kê alert trong 2–4 tuần: alert nào dẫn tới hành động thật? Xoá hoặc hạ cấp alert không cần làm gì ngay; alert theo triệu chứng người dùng thấy (SLO, error budget burn rate) thay vì nguyên nhân (CPU 80%); mỗi alert phải có runbook; sửa tận gốc các nguồn alert lặp lại và đặt mục tiêu, ví dụ dưới 2 page ngoài giờ mỗi tuần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu mẫu: "Mình viết postmortem cho lần mình làm hỏng production, và action item chính là chặn lỗi đó bằng CI chứ không phải 'mình sẽ cẩn thận'."
- Hỏi tiếp: "Blameless có phải không ai chịu trách nhiệm?" → trách nhiệm là sửa hệ thống, không phải không có hậu quả với hành vi cố ý.
- **Hiểu lầm thường gặp:** chỉ có một root cause. Sự cố thật thường là chuỗi nhiều yếu tố cùng lúc.
