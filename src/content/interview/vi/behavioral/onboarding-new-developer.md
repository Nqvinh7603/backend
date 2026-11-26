---
title: "Bạn onboard một dev mới vào team như thế nào?"
level: mid
access: pro
order: 60
tags: [onboarding, mentoring]
posts: [mentoring-cho-senior-engineer]
related: [mentoring-story-star, giving-critical-feedback-engineer]
---

## Trả lời ngắn

Mục tiêu là đưa người mới tới chỗ tự giao giá trị càng sớm càng tốt: môi trường chạy được trong ngày đầu, một PR nhỏ lên production trong tuần đầu, một buddy cố định để hỏi, và kế hoạch 30-60-90 ngày với tín hiệu rõ ràng. Mình đo onboarding bằng thời gian tới PR đầu tiên và mức độ tự chủ, không bằng số tài liệu đã đọc.

## Giải thích sâu

### Kế hoạch
- **Ngày 1**: máy, quyền truy cập, chạy app local bằng một lệnh (Docker Compose / Testcontainers). Nếu mất quá một ngày, đó là bug của team cần sửa.
- **Tuần 1**: một ticket nhỏ đã chọn sẵn (sửa bug, thêm field), đi qua đủ quy trình review, CI, deploy. Giới thiệu kiến trúc tổng quan 1 giờ.
- **30 ngày**: tự làm ticket cỡ vừa trong một module; tham gia on-call shadow.
- **60 ngày**: làm một tính năng xuyên vài service; bắt đầu review PR của người khác.
- **90 ngày**: tự chủ trong một vùng, on-call chính thức.

### Hỗ trợ
- Buddy khác với manager; 1:1 ngắn mỗi ngày tuần đầu, sau đó giãn ra.
- Người mới cập nhật tài liệu onboarding khi thấy sai: vừa học vừa làm tài liệu tốt hơn cho người sau.
- Pairing cho những phần khó (deploy, debug production).

### Câu mẫu (STAR rút gọn)
"Khi team nhận hai bạn mới, setup mất ba ngày. Mình viết lại script khởi tạo bằng Docker Compose và chọn sẵn năm ticket 'good first issue'. Hai bạn có PR lên production ngày thứ ba, và onboarding sau đó chỉ còn nửa ngày setup."

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Làm sao biết người mới đang gặp khó?" → họ ít hỏi, PR đầu kéo dài, im lặng trong stand-up; chủ động hỏi thay vì chờ.
- Ý ghi điểm: điều chỉnh theo kinh nghiệm của người mới (junior cần cấu trúc, senior cần bối cảnh và quyền quyết định).
- **Hiểu lầm thường gặp:** cho người mới đọc tài liệu hai tuần đầu. Học qua việc thật nhanh hơn và giữ động lực tốt hơn.
