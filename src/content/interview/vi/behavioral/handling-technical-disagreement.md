---
title: "Bạn xử lý bất đồng về thiết kế với đồng nghiệp thế nào? Disagree and commit nghĩa là gì?"
level: senior
access: pro
order: 40
tags: [disagreement, communication, trade-off]
posts: [code-review-bat-dong-va-review-mau, mentoring-cho-senior-engineer]
related: [code-review-what-to-look-for, giving-critical-feedback-engineer, deadline-pressure-estimate-communication]
---

## Trả lời ngắn

Mình hỏi lý do của người kia trước, rồi tách "khẩu vị" khỏi "nguyên tắc". Nếu là khẩu vị thì để tác giả quyết. Nếu chạm nguyên tắc (đúng đắn, bảo mật, chi phí vận hành) thì đưa cuộc trao đổi về tiêu chí và dữ liệu: viết hai phương án kèm trade-off, chuyển từ comment sang nói chuyện trực tiếp, và nếu vẫn không thống nhất thì nhờ người có quyền quyết định. Khi đã chốt, mình disagree and commit: làm hết sức theo quyết định dù mình đã phản đối.

## Giải thích sâu

### Khung trả lời STAR
- **Situation**: "Trong một PR, đồng nghiệp gọi đồng bộ sang service thanh toán; mình muốn dùng event qua Kafka."
- **Task**: "Chọn được cách đúng mà không làm chậm release và không làm căng thẳng."
- **Action**: "Mình hỏi vì sao bạn ấy chọn đồng bộ: hoá ra cần trả kết quả ngay cho người dùng. Mình viết một trang so sánh: độ trễ, xử lý khi thanh toán chậm, độ phức tạp vận hành. Sau 15 phút gọi nhanh, cả hai đồng ý gọi đồng bộ có timeout và circuit breaker, còn phần gửi thông báo thì đi qua event."
- **Result**: "Release đúng hẹn; ba tháng sau có sự cố thanh toán chậm, circuit breaker giữ cho checkout không sập."

### Nguyên tắc
- Sau 2–3 lượt comment qua lại thì gọi điện hoặc gặp trực tiếp.
- Nói về hệ quả đo được, không nói "cách của tôi đẹp hơn".
- Với junior: nếu chỉ là khẩu vị, để họ làm theo cách của họ; họ học được nhiều hơn và có trách nhiệm hơn.
- Quyết định quan trọng nên ghi thành ADR để không tranh luận lại sau.

**Disagree and commit**: nêu phản đối rõ ràng, có lý lẽ trước khi chốt; sau khi chốt thì không làm chậm hay "đợi nó thất bại". Nếu dữ liệu mới xuất hiện thì mở lại có căn cứ.

### Câu mẫu
"Mình nghĩ cách này có rủi ro X khi tải cao. Mình có thể sai, bạn đã cân nhắc trường hợp đó chưa? Nếu chưa chắc, mình thử đo nhanh trong nửa ngày rồi quyết?"

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Nếu bạn sai thì sao?" → kể một lần mình đổi ý vì lý lẽ của người khác; người phỏng vấn muốn thấy bạn không bảo thủ.
- Ý ghi điểm: cho thấy bạn tách người khỏi vấn đề và biết khi nào nên leo thang.
- **Hiểu lầm thường gặp:** disagree and commit là im lặng cho qua. Nó yêu cầu phản đối công khai trước khi quyết định.
