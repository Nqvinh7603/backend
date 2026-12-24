---
title: "Phân vùng tương đương và phân tích giá trị biên là gì? Áp dụng cho ô nhập tuổi thế nào?"
level: junior
access: pro
order: 210
subtopic: test-design
tags: [equivalence-partitioning, boundary-value-analysis, test-design, manual-testing]
related: [decision-table-state-transition-testing, black-white-grey-box-testing]
quiz:
  question: "Ô tuổi chấp nhận 18 đến 60 (số nguyên). Bộ giá trị biên nào đủ nhất?"
  options:
    - "18 và 60"
    - "25, 40, 55"
    - "0, 100, -1"
    - "17, 18, 60, 61"
  answer: 3
  why: "Lỗi hay nằm ở biên, ví dụ viết > thay vì >=. Giá trị biên kiểm ngay tại biên và ngay ngoài biên: 17, 18, 60, 61. Giá trị ở giữa đã được phân vùng tương đương lo."
  wrong:
    - "Mới kiểm hai giá trị hợp lệ tại biên. Thiếu 17 và 61 thì không biết giá trị ngay ngoài biên có bị nhận nhầm không."
    - "Cả ba đều nằm giữa vùng hợp lệ, là giá trị của phân vùng tương đương, không chạm biên nào."
    - "Cả ba đều không hợp lệ và nằm xa biên, nên không bắt được lỗi ở 17, 18, 60 hay 61."
---

## Trả lời ngắn

**Phân vùng tương đương**: chia đầu vào thành nhóm xử lý giống nhau, mỗi nhóm thử **một giá trị**. **Giá trị biên**: thử **tại và sát biên**.

| Vùng (tuổi 18–60) | Đại diện | Biên |
|---|---|---|
| Dưới 18: không hợp lệ | 10 | 17 |
| 18–60: hợp lệ | 35 | 18, 60 |
| Trên 60: không hợp lệ | 75 | 61 |

**3 ý phải nói:**

1. Mỗi vùng một giá trị là đủ.
2. Lỗi hay nằm ở biên (`>` thay vì `>=`).
3. Nhớ vùng sai kiểu: rỗng, chữ, số âm.

## 1. Vì sao hiệu quả?

Như thử nước tắm: không cần thử từng độ, chỉ thử lạnh, vừa, nóng và đúng chỗ chuyển từ vừa sang nóng.

100 giá trị tuổi rút còn khoảng 7 ca mà vẫn bắt được lỗi phổ biến.

## 2. Đừng quên vùng không hợp lệ

- Rỗng, khoảng trắng, chữ `abc`, số thập phân `18.5`, số rất lớn.
- Thông báo lỗi có đúng, có giữ dữ liệu đã nhập không.

## Câu hỏi nối tiếp

- **Biên của chuỗi?** Độ dài: 0, 1, max, max+1 ký tự.
- **Ngày tháng?** Cuối tháng, 29/02, đổi năm, múi giờ.
- **Bẫy:** chỉ thử giá trị hợp lệ. Lỗi thật thường ở đầu vào sai mà hệ thống vẫn nhận.
