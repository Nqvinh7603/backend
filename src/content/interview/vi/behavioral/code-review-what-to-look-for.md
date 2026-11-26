---
title: "Khi review một PR backend, bạn nhìn vào những gì ngoài việc code chạy đúng?"
level: mid
access: pro
order: 20
tags: [code-review, quality]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, giving-critical-feedback-engineer, handling-technical-disagreement]
---

## Trả lời ngắn

Mình tập trung vào những thứ test happy path không bắt được: concurrency, lỗi khi dependency ngoài chậm hoặc chết, bảo mật, hiệu năng với dữ liệu thật, tương thích ngược (API, schema, message), và khả năng quan sát (log, metric). Chi tiết format để CI lo. Mình cũng đọc theo thứ tự: thiết kế trước, chi tiết sau, để không viết 20 comment về tên biến cho một PR sai hướng.

## Giải thích sâu

| Khía cạnh | Câu hỏi mình tự đặt |
|---|---|
| Đúng đắn | Edge case: null, rỗng, trùng, múi giờ, số âm? |
| Concurrency | Hai request cùng lúc thì sao? Có check-then-act không? |
| Lỗi ngoài | Timeout bao nhiêu? Retry có idempotent không? |
| Bảo mật | Kiểm tra quyền, input validation, log có lộ PII không? |
| Hiệu năng | N+1 query, thiếu index, load cả bảng vào bộ nhớ? |
| Tương thích | Migration chạy được khi bản cũ còn đang chạy không? |
| Vận hành | Lỗi này xảy ra lúc 3 giờ sáng, log có đủ để debug không? |

Ví dụ comment cụ thể:
- Code so ngày check-in với `LocalDate.now()`: "`LocalDate.now()` dùng múi giờ của server và khó test. Đề xuất inject `Clock` và dùng múi giờ của khách sạn."
- Gom anagram bằng tổng mã ký tự làm key: "`"ad"` và `"bc"` có cùng tổng nên bị gom sai. Dùng chuỗi đã sort hoặc mảng đếm 26 ký tự làm key, và thêm test cho trường hợp này."
- Endpoint đồng bộ chờ kết quả Kafka tới 5 phút: "Mỗi request giữ một thread và một connection trong 5 phút, vượt timeout của gateway. Đề xuất trả `202 Accepted` kèm id để client poll hoặc nhận webhook."

**Bug nằm ngoài phạm vi PR**: không bắt tác giả sửa trong PR này. Nếu nghiêm trọng (bảo mật, mất dữ liệu) thì báo ngay cho người phụ trách và tạo ticket ưu tiên cao; nếu không thì tạo ticket và để comment FYI.

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu mẫu: "Mình bắt đầu từ mô tả và test để hiểu ý định, rồi mới đọc implementation."
- Ý ghi điểm Senior: comment nêu vấn đề, tác động và một đề xuất, không chỉ "chỗ này sai".
- **Hiểu lầm thường gặp:** reviewer giỏi là người để nhiều comment. Comment quan trọng bị chìm giữa nhiều nit.
