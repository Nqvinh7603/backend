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

Nói bằng tiền và việc khách thấy được: tiền tăng ở đâu, vì sao, rồi đưa 2–3 lựa chọn kèm giá.

| Khách hỏi | Bạn trả lời bằng |
|---|---|
| Tiền đi đâu? | 3 khoản lớn nhất, theo tháng |
| Vì sao tăng? | Việc khách biết: thêm người dùng, tính năng |
| Làm gì được? | Lựa chọn, giá, rủi ro |

**3 ý phải nói:**

1. Số từ Cost Explorer, không đoán.
2. Nối chi phí với nhu cầu kinh doanh.
3. Đưa lựa chọn, để khách quyết.

## 1. Tìm khoản tăng bằng Cost Explorer

Hoá đơn từ 500 lên 700 USD, khách nhắn: "Sao tăng 40%?" Bạn mở Cost Explorer, nhóm theo dịch vụ, đặt hai tháng cạnh nhau. Giả sử 160 trong 200 USD tăng thêm nằm ở EC2, trả lời luôn:

> Phần lớn nằm ở máy chủ. Tháng này người dùng đông hơn nên mình đã đổi máy lớn hơn.

Nói "máy chủ" thay cho EC2, "kho file" thay cho S3, và gửi biểu đồ theo tháng, đừng gửi CSV thô.

## 2. Chứng minh cỡ máy bằng CloudWatch và k6

CloudWatch cho biết CPU thực tế, tức máy cũ thừa hay thiếu. Load test k6 cho biết mỗi cỡ máy chịu bao nhiêu người.

Có số rồi thì đưa vài phương án kèm giá mỗi tháng và rủi ro, để khách chọn.

## 3. Câu trả lời mẫu về hoá đơn AWS

Thay bằng việc thật của bạn:

> Khách hỏi vì sao cần máy lớn hơn. Tôi chạy k6 với 1.000 người dùng ảo, cho thấy CPU chạm trần ở cỡ máy cũ, rồi dùng Cost Explorer so chi phí từng phương án. Khách chọn phương án hợp ngân sách và hiểu tiền đi đâu.

## Câu hỏi nối tiếp

- **Khách muốn giảm ngay?** Tắt dev ngoài giờ, xoá snapshot thừa, đặt AWS Budgets cảnh báo.
- **Bị hỏi khoản bạn chưa rõ?** Nói sẽ kiểm tra, hẹn giờ trả lời.
- **Bẫy:** Giảng cách AWS tính giá EC2 theo giây thì đúng hết mà khách vẫn chưa biết 200 USD kia đi đâu.
