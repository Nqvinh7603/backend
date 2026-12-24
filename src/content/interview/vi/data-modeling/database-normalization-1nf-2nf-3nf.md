---
title: "Normalization là gì? Phát biểu 1NF, 2NF, 3NF ngắn gọn?"
level: junior
access: free
order: 110
subtopic: schema-basics
tags: [normalization, schema-design]
posts: [database-phan-2, bai-tap-sql-e-learning]
related: [when-to-denormalize-sql-schema, foreign-keys-and-relationship-tables]
quiz:
  question: "Bảng `order_items(order_id, product_id, product_name, qty)`, khoá `(order_id, product_id)`. `product_name` lặp ở nhiều dòng. Vi phạm dạng chuẩn nào?"
  options:
    - "2NF: `product_name` chỉ phụ thuộc `product_id`, một phần của khoá ghép"
    - "1NF: dữ liệu lặp giữa các dòng chính là nhóm lặp"
    - "3NF: `product_name` phụ thuộc bắc cầu qua cột `qty`"
    - "Không vi phạm gì vì mỗi ô chứa một giá trị nguyên tử"
  answer: 0
  why: "Cột phụ thuộc vào một phần khoá ghép là vi phạm 2NF. Dữ liệu lặp giữa các dòng không phải vi phạm 1NF; 1NF chỉ nói mỗi ô một giá trị nguyên tử."
  wrong:
    - "1NF chỉ đòi mỗi ô một giá trị nguyên tử. Giá trị lặp giữa các dòng không phải nhóm lặp."
    - "`product_name` không phụ thuộc `qty`. Nó phụ thuộc `product_id`, một phần của khoá, nên là phụ thuộc bộ phận chứ không bắc cầu."
    - "Ô nguyên tử mới chỉ đạt 1NF. Bảng vẫn hỏng ở 2NF vì có cột phụ thuộc một phần khoá."
---

## Trả lời ngắn

**Normalization** là chia bảng sao cho **mỗi sự thật chỉ lưu một lần**, để thêm, sửa, xoá không làm dữ liệu mâu thuẫn.

```mermaid
flowchart TD
  A["Bảng thô"] -->|"ô nguyên tử,<br/>không nhóm lặp"| N1["1NF"]
  N1 -->|"phụ thuộc toàn bộ khoá"| N2["2NF"]
  N2 -->|"bỏ phụ thuộc bắc cầu"| N3["3NF"]
```

**3 ý phải nói:**

1. 1NF: mỗi ô một giá trị.
2. 2NF: phụ thuộc cả khoá ghép.
3. 3NF: không phụ thuộc qua cột khác.

## 1. Câu dễ nhớ là gì?

Giống danh bạ: tên công ty ghi ở từng người thì công ty đổi tên phải sửa trăm chỗ; ghi một lần ở bảng công ty thì sửa một chỗ.

Mọi cột phụ thuộc vào **"the key, the whole key, and nothing but the key"**: có khoá, phụ thuộc cả khoá, và chỉ khoá thôi.

## 2. Vi phạm 1NF trông thế nào?

Cột `tags = 'java,sql,kafka'` hoặc nhóm cột `phone1, phone2, phone3`.
`LIKE '%sql%'` khớp nhầm `mysql`; thêm số thứ tư phải `ALTER TABLE`. Sửa: bảng con `user_phone(user_id, phone)` hoặc bảng nối `post_tag`.

## 3. Vi phạm 2NF và 3NF?

- **2NF** chỉ xảy ra với **khoá ghép**. `order_items(order_id, product_id, product_name, qty)`: `product_name` chỉ phụ thuộc `product_id`, một phần của khoá; tách sang `product`.
- **3NF**: `employee(id, dept_id, dept_name)`: `dept_name` phụ thuộc `dept_id`, không phụ thuộc thẳng `id`. Đổi tên phòng phải sửa hàng nghìn dòng; quên một dòng là dữ liệu mâu thuẫn.

Dữ liệu lặp giữa các dòng là dấu hiệu vi phạm 2NF/3NF, **không phải 1NF**.

## Câu hỏi nối tiếp

- **Normalization có làm chậm không?** Đọc cần nhiều JOIN hơn, nhưng ghi gọn và nhất quán. OLTP thường dừng ở 3NF.
- **Rating học viên cho khoá học đặt ở đâu?** Ở bảng nối `user_course`, vì nó phụ thuộc cả cặp (user, course).
- **Bẫy:** "PostgreSQL có kiểu mảng nên lưu list trong một cột là ổn." Được về kỹ thuật, nhưng mất FK; chỉ hợp với tag đơn giản.
