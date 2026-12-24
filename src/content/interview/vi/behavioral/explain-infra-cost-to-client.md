---
status: hidden
title: "Khách hàng không rành kỹ thuật hỏi vì sao hoá đơn AWS tăng: bạn giải thích chi phí hạ tầng thế nào?"
level: mid
access: pro
order: 720
subtopic: ops-stories
tags: [aws, cost, communication, stakeholder]
posts: []
related: [architecture-tradeoffs-with-business, deadline-pressure-estimate-communication]
quiz:
  question: "Khách hỏi vì sao hoá đơn AWS tháng này tăng 40%. Câu trả lời tốt nhất bắt đầu từ đâu?"
  options:
    - "Chỉ ra khoản tăng trên Cost Explorer, nối với việc khách thấy được, rồi đưa lựa chọn kèm giá"
    - "Gửi nguyên file CSV hoá đơn chi tiết để khách tự đọc và tự hỏi lại"
    - "Giải thích cách AWS tính giá EC2 theo giây và các dòng instance"
    - "Hứa giảm chi phí về như cũ trước khi xem nguyên nhân tăng"
  answer: 0
  why: "Khách cần biết tiền đi đâu, vì sao, và họ chọn được gì. File thô hay bài giảng về giá AWS không trả lời câu đó; hứa giảm khi chưa biết nguyên nhân là hứa suông."
  wrong:
    - "Khách không rành kỹ thuật không đọc nổi hàng nghìn dòng. Bạn đang đẩy việc phân tích của mình sang họ."
    - "Đúng về cách tính giá, nhưng đó là bài giảng, không trả lời tiền tháng này tăng ở đâu và vì sao."
    - "Chưa biết nguyên nhân thì chưa biết có giảm được không. Có thể khoản tăng đến từ chính lượng người dùng tăng."
---

## Trả lời ngắn

Nói bằng **tiền và việc khách thấy được**, không bằng tên dịch vụ: tiền tăng ở đâu (**Cost Explorer**), vì sao, rồi đưa **2–3 lựa chọn kèm giá** để khách quyết.

| Khách hỏi | Bạn trả lời bằng |
|---|---|
| Tiền đi đâu? | 3 khoản lớn nhất, theo tháng |
| Vì sao tăng? | Việc khách biết: thêm người dùng, tính năng |
| Làm gì được? | Lựa chọn, giá, rủi ro |

**3 ý phải nói:**

1. Số từ Cost Explorer, không đoán.
2. Nối chi phí với nhu cầu kinh doanh.
3. Đưa lựa chọn, để khách quyết.

## 1. Nói thế nào cho người không rành kỹ thuật?

Giống hoá đơn tiền điện: không ai cần hiểu công tơ, chỉ cần biết máy lạnh tốn nhất và tắt lúc nào thì đỡ.

Nói "máy chủ" thay cho EC2, "kho file" thay cho S3; gửi biểu đồ theo tháng, không gửi CSV thô.

## 2. Lấy số ở đâu?

- **Cost Explorer**: nhóm theo dịch vụ, theo tháng.
- **CloudWatch**: CPU thực tế, máy thừa hay thiếu.
- Load test (k6): cỡ máy nào cho bao nhiêu người.

## 3. Câu trả lời mẫu?

> **S**: khách hỏi vì sao cần máy lớn hơn, hoá đơn tăng. **T**: giải thích bằng số. **A**: tôi chạy k6 với 1.000 người dùng ảo, chỉ CPU trên CloudWatch chạm trần ở cỡ máy cũ, rồi dùng Cost Explorer so chi phí từng phương án. **R**: khách chọn phương án hợp ngân sách và hiểu tiền đi đâu.

## Câu hỏi nối tiếp

- **Khách muốn giảm ngay?** Tắt dev ngoài giờ, xoá snapshot thừa, đặt AWS Budgets cảnh báo.
- **Bị hỏi khoản bạn chưa rõ?** Nói sẽ kiểm tra, hẹn giờ trả lời.
- **Bẫy:** giảng về cách AWS tính giá thay vì trả lời "tiền đi đâu, vì sao, tôi chọn được gì".
