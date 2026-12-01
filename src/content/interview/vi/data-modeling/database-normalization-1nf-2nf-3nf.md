---
title: "Chuẩn hoá dữ liệu là gì? Phát biểu 1NF, 2NF, 3NF ngắn gọn?"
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
---

## Trả lời ngắn

**Chuẩn hoá** là tổ chức bảng sao cho **mỗi sự thật chỉ lưu một lần**, tránh bất thường khi insert, update, delete.

```mermaid
flowchart TD
  A["Bảng thô"] -->|"ô nguyên tử,<br/>không nhóm lặp"| N1["1NF"]
  N1 -->|"phụ thuộc toàn bộ khoá"| N2["2NF"]
  N2 -->|"bỏ phụ thuộc bắc cầu"| N3["3NF"]
```

**3 ý phải nói:**

1. **1NF**: mỗi ô một **giá trị nguyên tử**, không nhóm lặp.
2. **2NF**: cột không khoá phụ thuộc **toàn bộ khoá ghép**; **3NF**: không phụ thuộc **bắc cầu** qua cột không khoá khác.
3. Dữ liệu lặp giữa các dòng thường là vi phạm **2NF/3NF**, không phải 1NF.

## 1. Câu dễ nhớ là gì?

Mọi cột phụ thuộc vào **"the key, the whole key, and nothing but the key"**:

| Dạng | Phần câu | Ý nghĩa |
|---|---|---|
| 1NF | the key | Có khoá, mỗi ô một giá trị |
| 2NF | the whole key | Phụ thuộc cả khoá ghép, không chỉ một phần |
| 3NF | nothing but the key | Không phụ thuộc qua cột khác |

## 2. Vi phạm 1NF trông thế nào?

Cột `tags = 'java,sql,kafka'` hoặc nhóm cột `phone1, phone2, phone3`.

- Không index được từng tag; `LIKE '%sql%'` khớp nhầm `mysql`.
- Không có FK; thêm số thứ tư phải `ALTER TABLE`.

Sửa: bảng con `user_phone(user_id, phone)` hoặc bảng nối `post_tag`.

## 3. Vi phạm 2NF và 3NF?

- **2NF** chỉ xảy ra với **khoá ghép**. `enrollment(student_id, course_id, course_name, grade)`: `course_name` chỉ phụ thuộc `course_id`, tách sang `course`.
- **3NF**: `employee(id, dept_id, dept_name)`: `dept_name` phụ thuộc `dept_id`. Đổi tên phòng phải sửa hàng nghìn dòng; quên một dòng là **dữ liệu mâu thuẫn** (update anomaly).

Bảng có PK một cột không thể vi phạm 2NF, nhưng vẫn có thể vi phạm 3NF.

## 4. Thuộc tính nên đặt ở đâu?

**Rating của học viên cho một khoá** thuộc quan hệ `user_course`, vì nó phụ thuộc cặp (user, course). Ở `course` chỉ nên có giá trị tổng hợp (điểm trung bình) nếu cần cache.

## Câu hỏi nối tiếp

- **Chuẩn hoá có làm chậm không?** Đọc nhiều join hơn, nhưng ghi gọn và nhất quán; phi chuẩn hoá có chủ đích khi đo được. OLTP thường dừng ở 3NF/BCNF.
- **Trả lời sao cho ghi điểm?** Luôn kèm một ví dụ bất thường cụ thể thay vì chỉ đọc định nghĩa.
- **3NF khác BCNF ở đâu?** BCNF đòi mọi vế trái của phụ thuộc hàm là siêu khoá; 3NF còn cho ngoại lệ khi vế phải là thuộc tính khoá.
- **Bẫy:** "PostgreSQL có kiểu mảng nên lưu list trong một cột là ổn." Được về kỹ thuật, nhưng mất FK và phải dùng GIN; chỉ hợp với tag đơn giản.

::::deep[BCNF, 4NF và 5NF bằng ví dụ]
- **3NF mà chưa BCNF**: `booking(student, subject, tutor)` với `tutor → subject` và `(student, subject) → tutor`. `tutor` không phải siêu khoá nên môn của một tutor lặp ở nhiều dòng. Tách thành `tutor_subject(tutor, subject)` và `student_tutor(student, tutor)` hết lặp, nhưng luật `(student, subject) → tutor` không còn kiểm được bằng một unique đơn giản: BCNF không phải lúc nào cũng giữ được mọi phụ thuộc.
- **4NF**: `employee_skill_language(emp, skill, language)` khi kỹ năng và ngôn ngữ độc lập: 3 kỹ năng × 2 ngôn ngữ = 6 dòng tích Descartes. Tách `emp_skill` và `emp_language`. Hay gặp khi gộp hai quan hệ N–M vào một bảng; kiểm nhanh bằng câu hỏi "hai cột nhiều giá trị này có liên quan nhau không?".
- **5NF**: bảng ba bên `(supplier, part, project)` chỉ tách thành ba bảng hai bên khi có luật "S cung cấp P, P dùng trong J, S phục vụ J thì S cung cấp P cho J". Không có luật đó thì bảng ba bên là đúng.

Phỏng vấn ít khi đi sâu lý thuyết này; luôn kéo về ví dụ schema thật, và nhớ dạng chuẩn càng cao không có nghĩa càng tốt.
::::
