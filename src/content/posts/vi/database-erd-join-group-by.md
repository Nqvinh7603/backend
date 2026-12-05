---
title: "Database: ERD, foreign key, JOIN và GROUP BY"
description: "Vì sao báo cáo SQL ra tổng gấp ba hoặc mất dòng: ERD và foreign key cho quan hệ 1-1, 1-n, n-n, ON DELETE, JOIN, GROUP BY, HAVING, thứ tự logic của SELECT, và cách duyệt câu SQL do AI viết."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [erd, foreign-key, join, group-by, sql-execution-order]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · **2. ERD, JOIN, GROUP BY** · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart LR
  C["1 khách"] --> O["5 đơn"]
  C --> A["3 địa chỉ"]
  O --> J["JOIN cả hai: 15 dòng"]
  A --> J
  J --> S["SUM(total) gấp 3"]
```

- Mỗi quan hệ thành một foreign key: 1-1 thêm `UNIQUE`, 1-n đặt FK ở phía nhiều, n-n dùng bảng trung gian.
- JOIN nhân dòng theo quan hệ; trước khi `SUM`, `COUNT`, hỏi mỗi dòng giờ là cái gì.
- Join hai bảng con 1-n cùng lúc làm tổng bị nhân (**fan-out**): gom từng bảng trước rồi join.
- Sau LEFT JOIN, điều kiện trên bảng phải đặt ở `ON`, đếm bằng `COUNT(cột bảng phải)`.
- `WHERE` lọc dòng, `HAVING` lọc nhóm; thứ tự logic FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

**Đọc tiếp nếu:** bạn viết báo cáo bằng SQL hoặc duyệt câu JOIN, GROUP BY do AI viết.
:::

::::sheet
### Ba loại quan hệ
**ERD** là bản vẽ thực thể, thuộc tính và quan hệ, làm trước `CREATE TABLE`. Mỗi quan hệ thành một **foreign key** (FK) hoặc một bảng trung gian.

| Quan hệ | Ví dụ | Cài đặt |
| --- | --- | --- |
| 1-1 | Sinh viên và thẻ | FK kèm `UNIQUE` |
| 1-n | Khoá học có nhiều chương | FK ở bảng phía nhiều |
| n-n | Sinh viên và môn học | Bảng trung gian, PK ghép |

### Xoá cha thì con ra sao
`ON DELETE` mặc định (`RESTRICT`) **chặn xoá cha còn con**. `CASCADE` xoá lan, `SET NULL` đặt FK con về NULL.

- Dữ liệu quan trọng (đơn hàng): giữ `RESTRICT`
- `CASCADE`: một `DELETE` có thể xoá nghìn dòng
- MySQL tự index cột FK, PostgreSQL thì không

### INNER JOIN và LEFT JOIN
JOIN ghép dòng theo điều kiện `ON`. **INNER** chỉ giữ dòng khớp; **LEFT** giữ mọi dòng bảng trái, không khớp thì cột phải là NULL.

```sql
-- Mọi sinh viên, ai không mượn thì NULL
SELECT s.name, b.title
FROM student s
LEFT JOIN book b
  ON b.borrower_id = s.id
 AND b.year > 2020; -- đặt ở ON, không ở WHERE
```

### GROUP BY và HAVING
`WHERE` lọc **dòng** trước khi gom nhóm, `HAVING` lọc **nhóm** theo kết quả tổng hợp như `SUM`, `COUNT`.

```sql
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

### Thứ tự chạy của SELECT
Ta viết `SELECT` trước, nhưng DBMS xử lý logic `FROM` trước. Vì thế **`WHERE` không thấy alias**, còn `ORDER BY` thấy.

```mermaid
flowchart TD
  A["FROM + JOIN"] --> B["WHERE"]
  B --> C["GROUP BY"]
  C --> D["HAVING"]
  D --> E["SELECT, DISTINCT"]
  E --> F["ORDER BY"]
  F --> G["LIMIT"]
```

### Ghi nhớ
- 1-1 thiếu `UNIQUE` trên FK là thành 1-n.
- Bảng n-n: PK ghép, thêm index cho FK thứ hai.
- Sau LEFT JOIN, đếm bằng `COUNT(cột bảng phải)`.
- Mỗi cột trong SELECT phải được group hoặc tổng hợp.
### Điểm phỏng vấn
- WHERE khác HAVING? → WHERE lọc dòng trước, HAVING lọc nhóm sau.
- Vì sao WHERE không dùng alias? → WHERE chạy trước SELECT nên alias chưa có.
- Cài đặt quan hệ n-n? → Bảng trung gian, PK ghép hai foreign key.
### Lỗi thường gặp
- Điều kiện bảng phải đặt ở `WHERE`: LEFT JOIN thành INNER JOIN.
- Join hai bảng con 1-n cùng lúc: fan-out, `SUM` bị nhân.
- `SELECT * ... GROUP BY age`: MySQL 8 báo lỗi 1055.
::::

## 1. Vấn đề

Dashboard báo khách VIP Lan chi **45 triệu** tháng này, kế toán chỉ ra **15 triệu**. SQL chạy 20 ms, không lỗi, test xanh vì mỗi khách mẫu chỉ có một địa chỉ. Lan có 5 đơn và 3 địa chỉ giao hàng.

## 2. Ý chính

JOIN không "tra thêm thông tin" cho từng dòng. Nó tạo bảng mới, mỗi dòng là một cặp khớp, nên **độ hạt** (grain) đổi: trước JOIN mỗi dòng là một đơn, sau JOIN là một cặp (đơn, địa chỉ). Viết ra câu "mỗi dòng kết quả là một ___"; sau một JOIN mà câu đó đổi thì mọi `SUM`, `COUNT` phía sau phải xem lại.

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| **Fan-out** | tổng gấp 2, gấp 3 | join hai bảng con 1-n cùng tầng |
| LEFT JOIN thành INNER | khách chưa mua biến mất | điều kiện bảng phải đặt ở `WHERE` |
| `COUNT(*)` sau LEFT JOIN | khách 0 đơn hiện số 1 | đếm cả dòng NULL |

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| INNER JOIN | chỉ cần dòng có cặp ở cả hai bên | cần giữ khách chưa mua |
| LEFT JOIN | giữ mọi dòng bên trái, kể cả số 0 | điều kiện bảng phải nằm ở `WHERE` |
| Gom trong subquery rồi join | tổng hợp từ hai bảng con 1-n trở lên | chỉ có một bảng con |
| `ON DELETE CASCADE` | con vô nghĩa khi cha mất, ít dòng | đơn hàng, thanh toán, đăng ký học |

## 3. Trong SQL

```sql
-- Sai: 5 đơn × 3 địa chỉ = 15 dòng, SUM gấp ba
SELECT c.id, SUM(o.total) AS spent, COUNT(a.id) AS addresses
FROM customer c
JOIN orders o  ON o.customer_id = c.id
JOIN address a ON a.customer_id = c.id
GROUP BY c.id;

-- Đúng: mỗi bảng con gom về một dòng mỗi khách rồi mới join
SELECT c.id, COALESCE(o.spent, 0) AS spent, COALESCE(a.addresses, 0) AS addresses
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS spent
           FROM orders WHERE status = 'PAID'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS addresses
           FROM address GROUP BY customer_id) a ON a.customer_id = c.id;
```

Điều kiện `status = 'PAID'` nằm trong subquery nên khách chưa mua vẫn còn, với `spent = 0`. JDBC, jOOQ hay JPA đều gửi nguyên câu xuống database, nên lỗi giữ nguyên; fetch join hai collection trong Hibernate cũng nhân dòng y hệt.

::::deep[ERD, foreign key và GROUP BY]
- **1-1**: FK có `UNIQUE` (hồ sơ của một user). **1-n**: FK ở phía nhiều (`orders.customer_id`). **n-n**: bảng trung gian có hai FK và composite primary key (`enrollment(student_id, course_id)`).
- Ký hiệu crow's foot: vạch là "một", chân chim là "nhiều", vòng tròn là "có thể không có".
- Mặc định `RESTRICT`: không xoá được cha khi còn con. `SET NULL` khi con vẫn có nghĩa không có cha (khoá học chưa có giáo viên).
- PostgreSQL không tự tạo index cho cột FK; MySQL InnoDB có.
- Mỗi cột trong `SELECT` phải nằm trong `GROUP BY`, trong hàm tổng hợp, hoặc phụ thuộc primary key đã group (`ONLY_FULL_GROUP_BY` bật mặc định từ MySQL 5.7).
- Alias của `SELECT` không dùng được trong `WHERE` vì `WHERE` chạy trước; MySQL cho dùng trong `HAVING`, PostgreSQL thì không.
::::

## 4. Làm việc với AI

**Giao cho AI:** DDL từ ERD đã chốt, dữ liệu có ca biên (khách 0 đơn, khách 3 địa chỉ), nháp câu báo cáo, giải thích `EXPLAIN`.

**Tự kiểm trong code AI viết:**

- [ ] Câu "mỗi dòng kết quả là một ___" có trong comment hoặc mô tả PR.
- [ ] Không join hai bảng con 1-n rồi `SUM`, `COUNT` cùng một tầng.
- [ ] Sau `LEFT JOIN`, điều kiện bảng phải nằm trong `ON`, đếm bằng `COUNT(cột bảng phải)`.
- [ ] Bảng quan trọng không `ON DELETE CASCADE`; mọi `CASCADE` có lý do ghi rõ.

## 5. Bài tập

### Bài 1: Duyệt câu báo cáo AI viết

Yêu cầu: "mọi khách, kèm doanh thu đơn đã thanh toán từ đầu năm 2026 và số phiếu hỗ trợ". AI ghi "dùng LEFT JOIN nên không sót khách nào". Tìm lỗi, nêu dữ liệu test, sửa.

```sql
SELECT c.name, SUM(o.total) AS revenue, COUNT(t.id) AS tickets
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN ticket t ON t.customer_id = c.id
WHERE o.status = 'PAID' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name;
```

::::deep[Lời giải Bài 1]
- `WHERE o.status = ...` loại mọi khách không có đơn, nên LEFT JOIN đầu thành INNER JOIN.
- Đơn và phiếu là hai bảng con 1-n cùng tầng: khách 2 đơn, 3 phiếu ra 6 dòng; `revenue` gấp 3, `tickets` gấp 2.
- Dữ liệu test: khách A có 2 đơn PAID (100 + 200) và 3 phiếu; khách B không có gì. Mong đợi A = (300, 3), B = (0, 0). Câu của AI ra A = (900, 6) và không có B.
- Sửa như mục 3: gom `orders` (với điều kiện `PAID` và ngày trong subquery) và `ticket` thành hai subquery, LEFT JOIN vào `customer`, `COALESCE` về 0.
::::

### Bài 2: Đọc một sự cố xoá dữ liệu

Quản trị viên chạy `DELETE FROM teacher WHERE id = 17` cho giáo viên nghỉ việc, không lỗi. Một giờ sau: 6 khoá, 3.200 dòng `enrollment` và 41.000 dòng `lesson_progress` biến mất. Migration tuần trước do AI viết đặt `ON DELETE CASCADE` trên mọi FK "cho sạch". Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** chuỗi cascade teacher → course → chapter → lesson → lesson_progress, cộng course → enrollment. Database làm đúng điều được khai báo.
- **15 phút:** tắt chức năng xoá giáo viên; khôi phục từ backup cộng binlog tới ngay trước câu `DELETE` (point-in-time recovery) vào instance riêng, chép lại các dòng mất.
- **Sửa gốc:** `course.teacher_id` dùng `SET NULL` hoặc `RESTRICT`; FK tới `enrollment`, `lesson_progress` để mặc định `RESTRICT`. Giáo viên nghỉ việc là soft delete (`status = 'INACTIVE'`).
::::

## Tóm tắt

- Mỗi quan hệ thành một foreign key; n-n dùng bảng trung gian.
- JOIN đổi độ hạt; nói được mỗi dòng là gì trước khi tổng hợp.
- Hai bảng con 1-n: gom từng bảng trước rồi join.
- LEFT JOIN: điều kiện bảng phải ở `ON`, đếm `COUNT(cột bảng phải)`.
- `CASCADE` chỉ cho dữ liệu con vô nghĩa khi cha mất.

Đọc thêm: [Chuẩn hoá](/posts/database-phan-2).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| entity | /ˈentɪti/ | thực thể | "I started by listing the core entities: user, course, and enrollment." |
| attribute | /ˈætrɪbjuːt/ | thuộc tính | "Each attribute becomes a column with a concrete data type." |
| relationship | /rɪˈleɪʃnʃɪp/ | quan hệ | "It's a many-to-many relationship, so I added a junction table." |
| foreign key | /ˈfɒrən kiː/ | khoá ngoại | "The foreign key lives on the 'many' side of a one-to-many relationship." |
| junction table | /ˈdʒʌŋkʃn ˈteɪbl/ | bảng trung gian | "The junction table has a composite primary key on both foreign keys." |
| referential integrity | /ˌrefəˈrenʃl ɪnˈteɡrəti/ | toàn vẹn tham chiếu | "Referential integrity guarantees that every order points to a real customer." |
| aggregate function | /ˈæɡrɪɡət ˈfʌŋkʃn/ | hàm tổng hợp | "Aggregate functions like COUNT and AVG ignore NULL values." |
| clause | /klɔːz/ | mệnh đề | "The HAVING clause filters groups, while WHERE filters rows." |
| cardinality | /ˌkɑːdɪˈnæləti/ | lực lượng quan hệ / số giá trị khác nhau | "The cardinality between student and card is one-to-one." |
| fan-out | /ˈfæn aʊt/ | nhân dòng khi join | "Joining two child tables caused a fan-out, so the totals were doubled." |
| anti-join | /ˈænti dʒɔɪn/ | lấy dòng bên trái **không** có dòng khớp bên phải | "I'd write it as an anti-join with NOT EXISTS instead of NOT IN." |
| conditional aggregation | /kənˈdɪʃənl ˌæɡrɪˈɡeɪʃn/ | tổng hợp có điều kiện trong một lần quét | "With conditional aggregation I get all three counts in a single pass." |
| grain | /ɡreɪn/ | độ hạt: mỗi dòng kết quả đại diện cho cái gì | "After the join the grain changed from one order to one order-address pair." |
