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

Phân vùng tương đương chia đầu vào thành nhóm được xử lý giống nhau, mỗi nhóm thử một giá trị. Giá trị biên thử ngay tại biên và sát ngoài biên.

| Vùng (tuổi 18–60) | Đại diện | Biên |
|---|---|---|
| Dưới 18: không hợp lệ | 10 | 17 |
| 18–60: hợp lệ | 35 | 18, 60 |
| Trên 60: không hợp lệ | 75 | 61 |

**3 ý phải nói:**

1. Mỗi vùng một giá trị là đủ.
2. Lỗi hay nằm ở biên (`>` thay vì `>=`).
3. Nhớ vùng sai kiểu: rỗng, chữ, số âm.

## 1. Giá trị biên bắt lỗi thiếu dấu `=`

Đặc tả nhận từ 18 tới 60, còn code viết thiếu một dấu `=`:

```java
boolean valid = age > 18 && age <= 60;
```

Thử 10, 35 và 75, mỗi vùng một giá trị, thì cả ba đều ra kết quả đúng. Chỉ khi nhập đúng 18 lỗi mới lộ. Vì vậy sau ba giá trị đại diện, thử thêm 17, 18, 60 và 61.

Giả sử code viết `age <= 61` thì 60 vẫn đúng, chỉ có 61 cho thấy form nhận nhầm.

## 2. Phân vùng tương đương giúp giảm số ca test

Tuổi từ 0 tới 100 có 101 số. Code xử lý 25 và 40 theo cùng một đường, nên thử cả hai không cho biết thêm gì. Ba giá trị đại diện cộng bốn giá trị biên là 7 ca, đủ bắt lỗi so sánh ở cả hai đầu.

## 3. Thêm vùng cho dữ liệu nhập sai kiểu

Mỗi kiểu nhập sai là thêm một vùng:

- Để trống hoặc chỉ có khoảng trắng.
- Chữ `abc`, số âm, số thập phân `18.5`.
- Số rất lớn, vượt cả `int`.

Xem thông báo có nói đúng lỗi không, các ô khác có còn nguyên không.

## Câu hỏi nối tiếp

- **Biên của một chuỗi là gì?** Là độ dài: 0, 1, tối đa và tối đa cộng 1 ký tự.
- **Ngày tháng thì thử gì?** Ngày cuối tháng, 29/02, lúc sang năm và lúc đổi múi giờ.
- **Bẫy:** Chỉ thử giá trị hợp lệ thì form có nhận cả tuổi `-5` bạn cũng không biết.
