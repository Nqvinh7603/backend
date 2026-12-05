---
title: "Thực hành SQL: JOIN, GROUP BY và bẫy NULL trên database thư viện"
description: "Vì sao câu SQL chạy không lỗi mà số vẫn sai: LEFT JOIN thành INNER JOIN, COUNT(*) đếm dòng rỗng, NOT IN gặp NULL, điều kiện không dùng được index. Cách duyệt truy vấn AI viết trên database thư viện."
date: 2026-11-17
area: database
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [left-join, group-by-having, window-functions, normalization, sargable]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · **5. Bài tập SQL** · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart LR
  A["FROM / JOIN"] --> B["WHERE"] --> C["GROUP BY"] --> D["HAVING"] --> E["SELECT"] --> F["ORDER BY / LIMIT"]
```

- SQL trả lời đúng câu bạn viết, không phải câu bạn định hỏi: query sai vẫn chạy, chỉ số là sai.
- "Kể cả … chưa có": `LEFT JOIN`, đếm `COUNT(cột_bên_phải)`, điều kiện bảng bên phải đặt trong `ON`.
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau khi tổng hợp.
- "Chưa từng có": `NOT EXISTS`; `NOT IN` gặp một NULL là trả về rỗng.
- Đừng bọc cột trong hàm (`DATE(col)`, `DATEDIFF`): viết thành khoảng để dùng được index.

**Đọc tiếp nếu:** bạn sắp duyệt câu báo cáo AI viết, hoặc từng thấy báo cáo thiếu người mà không có lỗi nào.
:::

::::sheet
### Thứ tự chạy của SELECT
Câu SELECT chạy theo **thứ tự logic** khác thứ tự viết. Vì vậy alias của SELECT không dùng được trong `WHERE`, nhưng dùng được trong `ORDER BY`.

```mermaid
flowchart TD
  A["FROM / JOIN"] --> B["WHERE: lọc dòng"]
  B --> C["GROUP BY"]
  C --> D["HAVING: lọc nhóm"]
  D --> E["SELECT"]
  E --> F["DISTINCT"]
  F --> G["ORDER BY"]
  G --> H["LIMIT"]
```

### Đếm đúng sau LEFT JOIN
Đề có chữ "**kể cả … chưa có**" thì dùng LEFT JOIN và đếm cột bên phải. Dòng không khớp có bên phải NULL.

| Hàm | Đếm gì | NXB chưa có sách |
| --- | --- | --- |
| `COUNT(*)` | số dòng | 1 (sai) |
| `COUNT(b.book_id)` | dòng có giá trị | 0 |
| `COUNT(DISTINCT col)` | giá trị khác nhau | 0 |

### Lọc bảng phải trong ON
`WHERE` chạy sau JOIN và loại dòng NULL, nên điều kiện trên bảng bên phải đặt trong `WHERE` biến LEFT JOIN thành **INNER JOIN**.

```sql
SELECT e.name, COUNT(i.invoice_no)
FROM employee e
LEFT JOIN book_invoice i
  ON i.emp_id = e.emp_id
 AND i.date_out >= CURDATE()
 AND i.date_out < CURDATE() + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

### Viết điều kiện dùng được index
Bọc cột trong hàm (`DATE(col)`, `DATEDIFF`) làm điều kiện **non-sargable**: DB phải tính hàm trên từng dòng thay vì tra index.

- Sai: `DATEDIFF(NOW(), due_date) > 7`
- Đúng: `due_date < CURDATE() - INTERVAL 7 DAY`
- "Đã từng có": `EXISTS`, không sinh dòng trùng
- Kiểm tra bằng `EXPLAIN`

### Normalization và denormalization
**Normalize** để mỗi sự thật lưu một nơi, tránh dị thường khi cập nhật. Denormalize có chủ đích để đọc nhanh.

| Dạng | Vi phạm ví dụ |
| --- | --- |
| 1NF | `phones = "0901,0902"` |
| 2NF | `course_title` trong bảng đăng ký |
| 3NF | `dept_name` trong bảng `employee` |

### Ghi nhớ
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau.
- Lọc được ở `WHERE` thì lọc ở `WHERE`: ít dòng để nhóm.
- Top N giữ đồng hạng: `DENSE_RANK` hoặc `RANK`.
- Denormalize phải biết ai giữ dữ liệu đồng bộ.
### Điểm phỏng vấn
- WHERE khác HAVING? → Lọc dòng trước nhóm, so với lọc nhóm sau tổng hợp.
- ROW_NUMBER, RANK, DENSE_RANK? → 1-2-3-4, 1-2-2-4, 1-2-2-3 khi đồng điểm.
- `DATE(created_at) = CURDATE()` chậm dần? → Non-sargable; viết lại thành khoảng trên cột.
### Lỗi thường gặp
- `COUNT(*)` sau LEFT JOIN: đếm dòng không khớp thành 1.
- Lọc bảng bên phải trong `WHERE`, kết quả không bao giờ có 0.
- Dùng alias của SELECT trong `WHERE`: alias chưa tồn tại.
::::

## 1. Vấn đề

Báo cáo cuối ngày AI viết cho thư viện: 12 nhân viên đi làm, bảng "số phiếu hôm nay" chỉ có 9 dòng. Ở báo cáo khác, nhà xuất bản chưa có cuốn nào lại hiện "1 sách". Cả hai câu chạy không lỗi.

## 2. Ý chính

Dòng không khớp sau `LEFT JOIN` mang **NULL** ở bên phải. `WHERE`, `COUNT`, `NOT IN` xử lý NULL theo luật riêng, và câu hỏi bị đổi nghĩa ở đó. Trước khi viết, trả lời: một dòng kết quả là gì, dòng nào **phải** còn kể cả khi không có dữ liệu, mình đang đếm cái gì.

| Bẫy | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Điều kiện bảng phải trong `WHERE` | thiếu người, không bao giờ thấy số 0 | `WHERE` chạy sau JOIN, loại dòng NULL |
| `COUNT(*)` sau LEFT JOIN | nhóm rỗng hiện 1 | `COUNT(*)` đếm cả dòng toàn NULL |
| `NOT IN (subquery)` có NULL | kết quả rỗng | `x <> NULL` là UNKNOWN |

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `LEFT JOIN` + điều kiện trong `ON` | giữ mọi dòng bên trái, đếm ra 0 | lọc bảng bên trái (để ở `WHERE`) |
| `NOT EXISTS` | "chưa từng" có | cần lấy cột của bảng con |
| `NOT IN (subquery)` | cột con `NOT NULL` | cột con có thể NULL |
| `DENSE_RANK` | top N giữ người đồng hạng | số suất cố định, cần đúng N dòng |

## 3. Trong SQL

```sql
-- Lọc bảng bên phải trong ON, đếm cột bên phải, ngày viết thành khoảng
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today   -- người không có phiếu: 0
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;                                       -- 12 dòng

-- "Chưa từng mượn": an toàn với NULL
SELECT m.card_no, m.name
FROM member m
WHERE NOT EXISTS (SELECT 1 FROM book_invoice i WHERE i.card_no = m.card_no);
```

Cú pháp MySQL; PostgreSQL viết `INTERVAL '1 day'`. Ngôn ngữ khác: JPQL `LEFT JOIN … WHERE` hay pandas `merge(how="left")` rồi lọc cũng mất dòng y hệt.

## 4. Làm việc với AI

**Giao cho AI:** bản nháp từ đề và DDL, dữ liệu mẫu có ca biên (nhà xuất bản không sách, phiếu có `card_no` NULL), tóm tắt `EXPLAIN`.

**Tự kiểm trong code AI viết:**

- [ ] Đề có "kể cả" thì có `LEFT JOIN`, và không điều kiện nào của bảng bên phải nằm trong `WHERE`.
- [ ] Sau LEFT JOIN, đếm bằng `COUNT(cột_bên_phải)`.
- [ ] Không có `NOT IN (SELECT …)` trên cột cho phép NULL.
- [ ] Không cột nào trong `WHERE` bị bọc trong hàm (**non-sargable**); `EXPLAIN` không quét toàn bảng lớn.

## 5. Bài tập

### Bài 1: Duyệt câu "thành viên chưa từng mượn sách"

AI ghi "chạy trên cả MySQL lẫn PostgreSQL". Trên production nó trả 0 dòng, dù có 300 thẻ chưa mượn. `book_invoice.card_no` cho phép NULL. Tìm lỗi, nêu dữ liệu tối thiểu chứng minh, sửa.

```sql
SELECT m.card_no, m.name
FROM member m
WHERE m.card_no NOT IN (SELECT card_no FROM book_invoice);
```

::::deep[Lời giải Bài 1]
Chỉ cần **một** phiếu có `card_no` NULL. `11 NOT IN (10, NULL)` là `11 <> 10 AND 11 <> NULL`, tức `TRUE AND UNKNOWN` = UNKNOWN, và `WHERE` chỉ giữ TRUE. Mọi thẻ đều rơi.

Dữ liệu: hai thành viên (10, 11), một phiếu của 10, một phiếu `card_no` NULL. Mong đợi thẻ 11; thực tế rỗng.

Sửa: `NOT EXISTS` (mục 3), hoặc thêm `WHERE card_no IS NOT NULL` vào subquery. Nghiệp vụ cho phép thì thêm `NOT NULL` vào cột.
::::

### Bài 2: Chọn câu "top 3 người mượn nhiều nhất"

Thư viện tặng quà 3 thành viên mượn nhiều nhất tháng. AI đưa `ORDER BY total DESC LIMIT 3` và `DENSE_RANK() OVER (ORDER BY total DESC) <= 3`. Số lượt: 41, 38, 38, 38, 30. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
- `LIMIT 3` trả 3 người nhưng chọn ngẫu nhiên 2 trong 3 người cùng 38; hai lần chạy có thể khác nhau.
- `DENSE_RANK() <= 3` trả cả 5 người (hạng 1, 2, 2, 2, 3).
- Đúng 3 suất quà: giữ `LIMIT 3` kèm quy tắc phân hạng do nghiệp vụ chốt, ví dụ `ORDER BY total DESC, first_borrow_at, card_no`. Không có quy tắc thì hỏi lại.
- Bảng vinh danh "top 3 mức điểm" thì dùng `DENSE_RANK`.
::::

### Bài 3: Đọc một sự cố

Báo cáo "quá hạn hơn 7 ngày" chạy 40 ms lúc ra mắt. Một năm sau `book_invoice` có 8 triệu dòng, báo cáo mất 9 giây. `EXPLAIN`: `type: ALL`, `rows: 8100000`. Điều kiện: `WHERE i.return_date IS NULL AND DATEDIFF(NOW(), i.due_date) > 7`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** `DATEDIFF` bọc cột nên non-sargable; có index trên `due_date` cũng không dùng được.
- **15 phút:** chuyển báo cáo sang read replica hoặc cache kết quả theo giờ.
- **Sửa gốc:** `i.return_date IS NULL AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY`, index ghép `(return_date, due_date)`, kiểm `EXPLAIN` ra `type: range`.
::::

## Tóm tắt

- Điều kiện của bảng bên phải LEFT JOIN đặt trong `ON`, không trong `WHERE`.
- Sau LEFT JOIN đếm `COUNT(cột_bên_phải)`.
- "Chưa từng": `NOT EXISTS`, không `NOT IN` trên cột có NULL.
- Không bọc cột trong hàm ở `WHERE`; viết thành khoảng, kiểm `EXPLAIN`.
- Top N cần quy tắc đồng hạng rõ ràng.

Đọc thêm: [Database: bảng và SQL cơ bản](/posts/database).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| aggregate function | /ˈæɡrɪɡət ˈfʌŋkʃn/ | hàm tổng hợp | "COUNT and AVG are aggregate functions, so I filter on them in HAVING." |
| correlated subquery | /ˈkɔːrəleɪtɪd ˈsʌbkwɪri/ | truy vấn con tương quan | "An EXISTS correlated subquery avoids duplicate rows from the join." |
| fan-out | /ˈfæn aʊt/ | nhân bản dòng khi join | "Joining down to lessons fans out the chapters, so I count distinct ids." |
| sargable | /ˈsɑːrɡəbl/ | dùng được index khi lọc | "Wrapping the column in DATE() makes the predicate non-sargable." |
| window function | /ˈwɪndoʊ ˈfʌŋkʃn/ | hàm cửa sổ | "I used DENSE_RANK as a window function to keep ties in the top five." |
| normalization | /ˌnɔːrmələˈzeɪʃn/ | chuẩn hoá dữ liệu | "Normalization removes update anomalies; denormalization trades them for read speed." |
| transitive dependency | /ˈtrænsətɪv dɪˈpendənsi/ | phụ thuộc bắc cầu | "Department name depends on department id, which is a transitive dependency." |
| cardinality | /ˌkɑːr.dəˈnæl.ə.ti/ | lực lượng quan hệ (1–1, 1–N, N–M) | "The cardinality between students and courses is many-to-many." |
| functional dependency | /ˈfʌŋk.ʃən.əl dɪˈpen.dən.si/ | phụ thuộc hàm | "Every column has a functional dependency on the primary key, so MySQL accepts the GROUP BY." |
