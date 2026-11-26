---
title: "Bạn góp ý tiêu cực cho đồng nghiệp thế nào, kể cả khi lỗi nghiêm trọng?"
level: mid
access: pro
order: 50
tags: [feedback, communication, mentoring]
posts: [mentoring-cho-senior-engineer, code-review-bat-dong-va-review-mau]
related: [handling-technical-disagreement, mentoring-story-star, code-review-what-to-look-for]
---

## Trả lời ngắn

Góp ý riêng tư, sớm và cụ thể theo SBI: tình huống, hành vi quan sát được, ảnh hưởng; rồi hỏi góc nhìn của họ và thống nhất bước tiếp theo. Mình nói về hành vi và hệ quả, không nói về con người. Với lỗi nghiêm trọng trong review, comment nêu rõ vấn đề, vì sao nghiêm trọng và một hướng sửa, và với người mới thì nói chuyện trực tiếp thay vì để một chuỗi comment dài.

## Giải thích sâu

### SBI
- **Situation**: "Trong buổi demo thứ Ba…"
- **Behavior**: "…bạn đã merge PR khi CI còn đỏ…"
- **Impact**: "…staging hỏng hai giờ, team QA không test được."
- Sau đó: "Bạn thấy chuyện gì đã xảy ra?" và cùng thống nhất cách tránh lần sau.

### Comment cho lỗi nghiêm trọng của người mới
Kém: "Sai rồi, SQL injection."
Tốt: "Chỗ này nối chuỗi trực tiếp từ request vào câu SQL, nên người dùng có thể chèn `' OR 1=1 --` và đọc dữ liệu của người khác. Dùng `PreparedStatement` hoặc tham số của JPA là hết. Nếu cần, mình pair 15 phút với bạn." Gắn nhãn chặn merge, và nhắn riêng để họ không bị bất ngờ.

### PR do AI viết mà tác giả không giải thích được
Mình không merge, và biến nó thành buổi học: nhờ họ giải thích từng phần, cùng chạy test và thử edge case. Thống nhất quy tắc của team: dùng AI thoải mái, nhưng tác giả phải giải thích được từng dòng mình gửi lên, vì người chịu trách nhiệm là tác giả.

### Câu mẫu (STAR rút gọn)
"Một bạn mid thường xuyên gửi PR thiếu test. Mình hẹn 1:1, đưa ba ví dụ cụ thể và hai sự cố liên quan. Bạn ấy nói không biết cách test phần gọi Kafka. Mình pair một buổi về Testcontainers; hai sprint sau các PR của bạn ấy đều có integration test."

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Nếu họ phản ứng tiêu cực?" → lắng nghe, xác nhận cảm xúc, quay lại dữ kiện; không cần chốt ngay trong buổi đó.
- Khen công khai, góp ý riêng tư.
- **Hiểu lầm thường gặp:** "kẹp" góp ý giữa hai lời khen. Người nghe dễ bỏ lỡ thông điệp chính; nói thẳng và tử tế hiệu quả hơn.
