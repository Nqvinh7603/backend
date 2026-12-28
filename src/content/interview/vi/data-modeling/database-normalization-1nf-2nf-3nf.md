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

Normalization là chia bảng để mỗi sự thật chỉ lưu một lần. Nhờ vậy thêm, sửa, xoá không làm dữ liệu mâu thuẫn nhau.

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

## 1. Tìm bài `sql`, ra cả bài `mysql`

Cột `tags` đang chứa `'java,sql,kafka'`, nên phải tìm bằng `LIKE '%sql%'` và nó khớp luôn `mysql`. Nhóm cột `phone1, phone2, phone3` cũng kẹt tương tự: ai có số thứ tư thì phải `ALTER TABLE`.

1NF đòi mỗi ô một giá trị. Tách tag sang bảng nối `post_tag`, số điện thoại sang bảng con `user_phone(user_id, phone)`.

## 2. Tên sản phẩm nằm trong từng dòng đơn hàng

Bảng `order_items(order_id, product_id, product_name, qty)` có khoá ghép `(order_id, product_id)`. `qty` cần cả hai cột khoá mới xác định được, còn `product_name` chỉ cần `product_id`.

Một cột phụ thuộc vào nửa khoá như vậy là vi phạm 2NF. Chuyển `product_name` sang bảng `product`. Khoá chỉ có một cột thì không gặp lỗi này.

## 3. Đổi tên phòng ban, sót một nhân viên

Trong `employee(id, dept_id, dept_name)`, `dept_name` đi theo `dept_id` chứ không đi thẳng theo `id`. Phòng có 200 người thì đổi tên phải sửa 200 dòng, sót một dòng là phòng đó có hai tên. 3NF bỏ kiểu phụ thuộc bắc cầu này: để tên phòng trong bảng `department`.

Muốn nhớ cả ba thì có câu tiếng Anh: "the key, the whole key, and nothing but the key".

## Câu hỏi nối tiếp

- **Normalization có làm chậm không?** Đọc cần nhiều JOIN hơn, ghi thì gọn và nhất quán. OLTP thường dừng ở 3NF.
- **Rating học viên cho khoá học đặt ở đâu?** Ở bảng nối `user_course`, vì nó phụ thuộc cả cặp user và course.
- **Bẫy:** Thấy tên sản phẩm lặp ở nhiều dòng rồi kết luận hỏng 1NF là sai. Mỗi ô vẫn chỉ có một giá trị, chỗ hỏng là 2NF hoặc 3NF.
