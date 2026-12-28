---
title: "Khi nào nên tự động hoá test, khi nào giữ manual? Tính lợi ích của automation thế nào?"
level: senior
access: pro
order: 640
subtopic: strategy
tags: [test-automation, manual-testing, roi, test-strategy]
posts: [lo-trinh-automation-test-java]
related: [rest-assured-api-vs-ui-tests, smoke-sanity-regression-testing, exploratory-testing-sessions]
quiz:
  question: "Ca test nào nên tự động hoá trước?"
  options:
    - "Luồng đặt hàng chạy lại mỗi bản build, giao diện đã ổn định"
    - "Màn hình mới đang đổi thiết kế mỗi tuần"
    - "Kiểm tra cảm nhận màu sắc và bố cục có đẹp không"
    - "Kịch bản chỉ chạy một lần khi chuyển dữ liệu"
  answer: 0
  why: "Tự động hoá có lợi khi ca chạy lặp nhiều lần, ổn định và kết quả rõ ràng đúng sai. Giao diện đang đổi làm test vỡ liên tục; cảm nhận thẩm mỹ cần con người; việc làm một lần thì viết script tốn hơn làm tay."
  wrong:
    - "Thiết kế đổi mỗi tuần thì test vỡ mỗi tuần, công bảo trì nhiều hơn công tiết kiệm được."
    - "Đẹp hay không là đánh giá chủ quan, không có kết quả đúng sai rõ ràng để máy kiểm."
    - "Chỉ chạy một lần thì không có lần lặp nào để thu lại công viết script."
---

## Trả lời ngắn

Tự động hoá ca chạy lặp nhiều lần, ổn định, đúng sai rõ ràng. Giữ manual cho việc cần con người nhìn và phán đoán.

| Tự động | Manual |
|---|---|
| Regression, smoke | Exploratory |
| Nhiều bộ dữ liệu | Trải nghiệm, thẩm mỹ |
| Kiểm qua API | Tính năng đang đổi |
| Chạy mỗi build | Việc chỉ làm một lần |

**3 ý phải nói:**

1. Tự động thứ lặp lại và ổn định.
2. Chi phí gồm cả bảo trì, không chỉ viết.
3. Manual vẫn cần cho khám phá.

## 1. Ca đặt hàng 20 phút, hoà vốn sau 20 lần chạy

Giả sử làm tay ca này mất 20 phút, viết script mất 6 giờ, và bảo trì tính ra 2 phút cho mỗi lần chạy. Mỗi lần chạy máy lãi 18 phút, 360 phút viết script chia cho 18 là 20 lần. Chạy mỗi ngày làm việc thì khoảng một tháng là hoà.

Công thức chung: lợi ích ≈ (thời gian làm tay × số lần chạy) − (thời gian viết + bảo trì). Thay số của đội bạn vào.

## 2. Màn hình đổi thiết kế mỗi tuần thì lỗ

Cũng ca 20 phút, chạy 5 lần một tuần, tiết kiệm 100 phút. Nếu tuần nào cũng mất 2 giờ sửa test vì nút bấm đổi chỗ thì mỗi tuần lỗ 20 phút, chưa tính công viết. Cứ làm tay, chờ giao diện ổn định đã.

## 3. Thứ tự làm khi đội chưa có test tự động nào

1. Smoke, chạy sau mỗi lần deploy.
2. Logic nghiệp vụ, kiểm qua API.
3. Vài luồng UI quan trọng nhất.
4. Phần còn lại làm tay, ổn định rồi mới chuyển.

## Câu hỏi nối tiếp

- **Mục tiêu "tự động 100%"?** Không thực tế; đo bằng thời gian phản hồi và bug lọt, đừng đo bằng phần trăm.
- **Ai bảo trì test tự động?** Cả đội; test đỏ chặn merge thì người đổi code sửa.
- **Bẫy:** Đem nguyên bộ ca manual lộn xộn đi viết script. Ca trùng vẫn còn đó, giờ thêm công bảo trì.
