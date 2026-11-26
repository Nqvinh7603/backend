---
title: "Code review nhằm mục đích gì, và bạn chuẩn bị một PR thế nào trước khi gửi review?"
level: junior
access: free
order: 10
tags: [code-review, pull-request]
posts: [code-review-hieu-qua]
related: [code-review-what-to-look-for, code-review-bottleneck-automation]
---

## Trả lời ngắn

Code review không chỉ để bắt bug: nó giữ chất lượng và tính nhất quán của codebase, chia sẻ kiến thức để không ai là người duy nhất hiểu một module, và là nơi team thống nhất chuẩn. Trước khi gửi, mình tự review diff của chính mình, giữ PR nhỏ (vài trăm dòng trở xuống, một mục đích), viết mô tả nói rõ vì sao, cách test và rủi ro, và để CI xanh.

## Giải thích sâu

### Checklist trước khi gửi PR
- Tự đọc lại diff trên giao diện review như một reviewer; xoá log debug, code chết.
- Một PR một mục đích. Refactor tách riêng khỏi thay đổi hành vi.
- Kích thước: khoảng 100–400 dòng. Các nghiên cứu về review cho thấy khả năng phát hiện lỗi giảm rõ khi PR vượt vài trăm dòng hoặc review quá 60 phút liền. PR lớn thì chia theo lát dọc hoặc dùng feature flag để merge từng phần.
- Mô tả: bối cảnh (ticket), vì sao chọn cách này, cách đã test, phần reviewer cần chú ý, rủi ro khi deploy (migration, config).
- Test và CI xanh trước khi nhờ người.

### Nhãn comment
Thống nhất nhãn giúp tác giả biết cái nào chặn merge:
- **TODO / phải sửa**: lỗi đúng đắn, bảo mật, vi phạm chuẩn; chặn merge.
- **NIT**: chi tiết nhỏ, không chặn.
- **OPTIONAL**: gợi ý, tác giả tự quyết.
- **FYI**: thông tin để biết, không cần làm gì.

### Câu mẫu
"PR này thêm retry cho lời gọi thanh toán. Mình chọn retry ở client thay vì ở consumer vì… Đã test bằng WireMock với 3 kịch bản timeout. Nhờ anh xem kỹ phần idempotency key ở `PaymentClient`."

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "PR bao nhiêu dòng là vừa?" → nói con số kèm lý do (tải nhận thức của reviewer), không chỉ "càng nhỏ càng tốt".
- Ý ghi điểm: coi review là hoạt động học hỏi hai chiều, junior review code senior cũng có giá trị.
- **Hiểu lầm thường gặp:** review là để người giỏi hơn "duyệt" code. Mục tiêu chính là chia sẻ hiểu biết và giữ codebase dễ bảo trì.
