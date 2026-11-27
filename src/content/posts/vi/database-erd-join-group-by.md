---
title: "Database: ERD, khoá ngoại, JOIN và GROUP BY"
description: "Vì sao báo cáo SQL ra tổng gấp ba hoặc mất dòng: ERD và khoá ngoại cho quan hệ 1-1, 1-n, n-n, ON DELETE, JOIN, GROUP BY, HAVING, thứ tự logic của SELECT, và cách duyệt câu SQL do AI viết."
date: 2026-11-17
area: database
level: junior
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

- Mỗi quan hệ thành một khoá ngoại: 1-1 thêm `UNIQUE`, 1-n đặt FK ở phía nhiều, n-n dùng bảng trung gian.
- JOIN nhân dòng theo quan hệ; trước khi `SUM`, `COUNT`, hỏi mỗi dòng giờ là cái gì.
- Join hai bảng con 1-n cùng lúc làm tổng bị nhân (fan-out): gom từng bảng trước rồi join.
- Sau LEFT JOIN, điều kiện trên bảng phải đặt ở `ON`, đếm bằng `COUNT(cột bảng phải)`.
- `WHERE` lọc dòng, `HAVING` lọc nhóm; thứ tự logic FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

**Đọc tiếp nếu:** bạn viết báo cáo bằng SQL hoặc duyệt câu JOIN, GROUP BY do AI viết.
:::

::::sheet
### Ba loại quan hệ
**ERD** là bản vẽ thực thể, thuộc tính và quan hệ, làm trước `CREATE TABLE`. Mỗi quan hệ thành một **khoá ngoại** (FK) hoặc một bảng trung gian.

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
- Cài đặt quan hệ n-n? → Bảng trung gian, PK ghép hai khoá ngoại.
### Lỗi thường gặp
- Điều kiện bảng phải đặt ở `WHERE`: LEFT JOIN thành INNER JOIN.
- Join hai bảng con 1-n cùng lúc: fan-out, `SUM` bị nhân.
- `SELECT * ... GROUP BY age`: MySQL 8 báo lỗi 1055.
::::

## 1. Vấn đề thật

Dashboard báo khách VIP Lan chi **45 triệu** tháng này, kế toán chỉ ra **15 triệu**. SQL chạy 20 ms, không lỗi, test xanh vì mỗi khách mẫu chỉ có một địa chỉ. Lan có 5 đơn và 3 địa chỉ giao hàng.

## 2. Vì sao JOIN làm sai con số

**Ý chính:** JOIN không "tra thêm thông tin" cho từng dòng; nó tạo bảng mới, mỗi dòng là một cặp khớp, nên số dòng nhân theo quan hệ.

```mermaid
flowchart LR
  O["orders của Lan<br/>5 dòng"] --> J{"JOIN theo customer_id"}
  A["address của Lan<br/>3 dòng"] --> J
  J --> R["15 dòng<br/>mỗi đơn lặp 3 lần"]
  R --> S["SUM = 3 × doanh thu thật"]
```

Thứ đổi theo là **độ hạt** (grain): trước JOIN mỗi dòng là một đơn, sau JOIN là một cặp (đơn, địa chỉ). Hàm tổng hợp chạy trên độ hạt mới, không ai để ý. Bốn lỗi im lặng hay gặp:

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| **Fan-out** (nhân dòng) | tổng gấp 2, gấp 3 | join hai bảng con 1-n cùng tầng |
| LEFT JOIN thành INNER | khách chưa mua biến mất | điều kiện bảng phải đặt ở `WHERE` |
| `COUNT(*)` sau LEFT JOIN | khách 0 đơn hiện số 1 | đếm cả dòng NULL |
| Cột ngoài `GROUP BY` | tên lấy từ một dòng bất kỳ | MySQL 5.6 trở về trước, hoặc tắt `ONLY_FULL_GROUP_BY` |

Lỗi này không riêng MySQL: PostgreSQL, `merge` của pandas, fetch join của ORM đều nhân dòng y hệt, vì join được định nghĩa như vậy.

## 3. Mô hình tư duy

**Ý chính:** khi thiết kế, mỗi quan hệ thành đúng một ràng buộc; khi truy vấn, nói được độ hạt trước khi tổng hợp.

Ràng buộc nằm trong database thì code nào ghi vào cũng phải theo. Khi truy vấn, viết ra câu "mỗi dòng kết quả là một ___"; sau một JOIN mà câu đó đổi thì mọi `SUM`, `COUNT` phía sau phải xem lại.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| INNER JOIN | chỉ cần dòng có cặp ở cả hai bên | cần giữ khách chưa mua |
| LEFT JOIN | giữ mọi dòng bên trái, kể cả số 0 | điều kiện bảng phải nằm ở `WHERE` |
| Gom trong subquery rồi join | tổng hợp từ hai bảng con 1-n trở lên | chỉ có một bảng con |
| `EXISTS` / `NOT EXISTS` | chỉ cần biết "có hay không" | cần lấy cột bảng kia |
| `ON DELETE CASCADE` | con vô nghĩa khi cha mất, ít dòng | đơn hàng, thanh toán, đăng ký học |
| `RESTRICT` (mặc định) | dữ liệu quan trọng, xoá có chủ đích | |

Thứ tự logic FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT quyết định alias dùng được ở đâu.

## 4. Trong SQL và Java

**Ý chính:** sửa fan-out bằng cách gom mỗi bảng con về một dòng mỗi khách rồi mới join; Java chỉ gửi câu SQL đi nên lỗi giữ nguyên.

```sql
-- Sai: 5 đơn × 3 địa chỉ = 15 dòng, SUM gấp ba
SELECT c.id, SUM(o.total) AS spent, COUNT(a.id) AS addresses
FROM customer c
JOIN orders o  ON o.customer_id = c.id
JOIN address a ON a.customer_id = c.id
GROUP BY c.id;

-- Đúng: mỗi bảng con gom về một dòng mỗi khách rồi mới join
SELECT c.id,
       COALESCE(o.spent, 0)     AS spent,
       COALESCE(a.addresses, 0) AS addresses
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS spent
           FROM orders WHERE status = 'PAID'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS addresses
           FROM address GROUP BY customer_id) a ON a.customer_id = c.id;
```

Điều kiện `status = 'PAID'` nằm trong subquery nên khách chưa mua vẫn còn, với `spent = 0`. JDBC, jOOQ hay JPA đều gửi nguyên câu này xuống database (Hibernate và fetch join: mục gập «JOIN»).

Ngôn ngữ khác: Go (`database/sql`, sqlc), Node.js (Knex, Prisma), C# (EF Core) gặp cùng lỗi. Ví dụ chạy trên MySQL 8.4 LTS (InnoDB); bảng, khoá chính, NULL ở [bài 1](/posts/database).

::::deep[Mô hình hoá: ERD]
**Ý chính:** vẽ ERD *trước khi* viết `CREATE TABLE`; mỗi quan hệ trên đó thành một khoá ngoại hoặc một bảng trung gian.

**ERD** (Entity-Relationship Diagram) gồm **thực thể** (entity: Student, Course, Teacher...), **thuộc tính** (attribute: id, tên, ngày sinh...) và **quan hệ** (relationship: 1-1, 1-n, n-n).

Ví dụ xuyên suốt là hệ thống khoá học online, vẽ đầy đủ ở luyện thêm 1 (mục 6).

**1.1. Ba loại quan hệ**

| Quan hệ | Ví dụ | Cách cài đặt |
| --- | --- | --- |
| **1-1** | Một sinh viên có đúng một thẻ sinh viên | FK ở một bên **kèm `UNIQUE`** |
| **1-n** | Một khoá học có nhiều chương | FK đặt ở bảng phía **nhiều** (`chapter.course_id`) |
| **n-n** | Sinh viên học nhiều môn, môn có nhiều sinh viên | **Bảng trung gian** chứa hai FK |

```mermaid
erDiagram
  STUDENT ||--|| STUDENT_CARD : "has"
  COURSE  ||--o{ CHAPTER      : "contains"
  STUDENT ||--o{ STUDENT_SUBJECT : "enrolls"
  SUBJECT ||--o{ STUDENT_SUBJECT : "is taken in"
```

**1.2. Relational database, khoá chính và khoá ngoại**

**Khoá ngoại (FK)** là cột trỏ tới PK (hoặc cột UNIQUE) của bảng khác. DBMS chặn FK trỏ tới dòng không tồn tại: **referential integrity** (toàn vẹn tham chiếu).

```sql
CREATE TABLE student (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

-- 1-1: UNIQUE trên student_id là thứ biến 1-n thành 1-1
CREATE TABLE student_card (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL UNIQUE,
  issued_on  DATE   NOT NULL,
  CONSTRAINT fk_card_student FOREIGN KEY (student_id) REFERENCES student(id)
);

-- 1-n: FK ở phía "nhiều"
CREATE TABLE book (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  borrower_id BIGINT NULL,
  CONSTRAINT fk_book_student FOREIGN KEY (borrower_id) REFERENCES student(id)
);

-- n-n: bảng trung gian, PK ghép để không đăng ký trùng
CREATE TABLE subject (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE student_subject (
  student_id  BIGINT   NOT NULL,
  subject_id  BIGINT   NOT NULL,
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, subject_id),
  KEY idx_ss_subject (subject_id),
  CONSTRAINT fk_ss_student FOREIGN KEY (student_id) REFERENCES student(id),
  CONSTRAINT fk_ss_subject FOREIGN KEY (subject_id) REFERENCES subject(id)
);
```

:::pitfall[Quan hệ 1-1 cần `UNIQUE` trên khoá ngoại, thiếu nó là thành 1-n]{level=junior}
Thiếu **`UNIQUE`** thì một sinh viên vẫn có nhiều thẻ. Đặt FK ở bảng *phụ thuộc* (thẻ), luôn kèm `UNIQUE`.
:::

| Bẫy ở bảng trung gian | Cách sửa |
| --- | --- |
| PK là `ID` tự tăng, **thiếu `UNIQUE(student_id, subject_id)`**: đăng ký trùng môn | PK ghép như trên, hoặc surrogate id + unique constraint |
| PK ghép `(student_id, subject_id)` không giúp tra "sinh viên của môn Y" | Thêm index `(subject_id)` như `idx_ss_subject`; **PostgreSQL không tự index FK** |
::::

::::deep[Chi tiết khoá ngoại và lỗi DDL hay gặp]
- Thực thể của ví dụ: Teacher, Student, Course, Chapter, Lesson, Admin.
- Relational database chia dữ liệu thành nhiều bảng (mỗi bảng một thực thể) nối nhau bằng khoá. **Khoá chính (PK)** định danh duy nhất mỗi dòng.
- Chỉ thêm `student_id` làm FK vào bảng thẻ mà không có `UNIQUE` là thành 1-n.
- FK là "điểm chung" để nối hai bảng. Về kỹ thuật FK 1-1 đặt bên nào cũng được; nên đặt ở bảng phụ thuộc vì thẻ không tồn tại nếu không có sinh viên.
- Surrogate id là id tự sinh, không mang nghĩa nghiệp vụ.
- Thứ tự cột trong PK ghép quan trọng: `(student_id, subject_id)` phục vụ tốt "môn của sinh viên X". MySQL tự tạo index cho FK nếu chưa có, **PostgreSQL thì không**.
- DDL viết tay hay có lỗi gõ (`create table chaper`, dấu phẩy thừa trước `)`, bảng Course đặt tên cột `SUBJECT_ID`, Chapter đặt `BOOK_ID`). Chạy y nguyên sẽ báo lỗi cú pháp.
- Một cách cài hay gặp cho 1-1 Student → Address là đặt `address_id` trong bảng student, cũng **không có `UNIQUE`**, nên thực chất là n-1. Dữ liệu mẫu cũng cần đúng: ghi quận Hà Đông thuộc HCM là lỗi nhỏ, nhưng dữ liệu mẫu sai dễ làm test "đúng" trên dữ liệu vô nghĩa.
::::

::::deep[Mô hình hoá: ERD (tiếp)]
**1.3. `ON DELETE` và `ON UPDATE`**

| Tuỳ chọn | Hành vi |
| --- | --- |
| `RESTRICT` / `NO ACTION` (mặc định) | Chặn xoá cha nếu còn con |
| `CASCADE` | Xoá luôn con |
| `SET NULL` | Đặt FK của con về NULL |

:::tradeoff[`ON DELETE CASCADE` hay `RESTRICT` cho khoá ngoại]{level=mid}
Với `CASCADE`, một `DELETE` có thể âm thầm xoá hàng nghìn dòng ở ba bảng khác. Đơn hàng, thanh toán: để `RESTRICT`, xoá có chủ đích trong code hoặc soft delete ([bài 5 của cụm](/posts/database-phan-3)).
:::

**1.4. Hai cách vẽ ERD: Chen và crow's foot**

Phỏng vấn và thiết kế schema dùng **crow's foot** (chân chim, như mermaid trong blog); **Chen** (chữ nhật, elip, hình thoi) chỉ cần đọc được.
::::

::::deep[Ký hiệu Chen và crow's foot: đối chiếu và ví dụ]
Cùng mô hình, khác cách vẽ. Chen hợp phân tích khái niệm; crow's foot gọn, gần bảng thật, là mặc định của MySQL Workbench và dbdiagram.io.

| Ý nghĩa | Chen | Crow's foot (mermaid trong blog) |
| --- | --- | --- |
| Thực thể | Hình chữ nhật | Hộp có tên bảng |
| Thuộc tính | Hình elip nối vào thực thể; thuộc tính khoá được gạch chân | Một dòng trong hộp, đánh dấu `PK`/`FK` |
| Quan hệ | Hình thoi ghi động từ: *study*, *teach*, *have*, *borrow* | Đường nối, động từ là nhãn trên đường |
| Bản số | Ghi `1`, `N`, `M` cạnh đường nối | Ký hiệu ở đầu đường: `\|\|` đúng một, `\|o` không hoặc một, `}\|` một hoặc nhiều, `}o` không hoặc nhiều |

Ví dụ thư viện (sinh viên có một thẻ, mượn nhiều sách, học nhiều môn), vẽ lại kiểu Chen:

```mermaid
flowchart LR
  SUB[Subject] ---|N| STUDY{study}
  STUDY ---|N| STU[Student]
  STU ---|1| BORROW{borrow}
  BORROW ---|N| BOOK[Book]
  STU ---|1| HAVE{have}
  HAVE ---|1| CARD[Card]
  STU --- SID([student_id - khoá])
  BOOK --- BID([book_id - khoá])
```

Và theo crow's foot, rõ hơn phần bắt buộc/tuỳ chọn: sách có thể chưa ai mượn (`|o`), sinh viên có thể chưa có thẻ (`o|`):

```mermaid
erDiagram
  SUBJECT }o--o{ STUDENT : study
  STUDENT |o--o{ BOOK : borrows
  STUDENT ||--o| CARD : has
```

:::tradeoff[Vẽ ERD theo ký hiệu Chen hay crow's foot]{level=junior}
Chen hợp cho **phân tích khái niệm**: thấy rõ quan hệ là một "động từ" có thể mang thuộc tính, nhưng sơ đồ phình nhanh vì mỗi thuộc tính là một elip. Crow's foot gọn, gần với **bảng thật** (cột, PK/FK) và thể hiện cả bắt buộc/tuỳ chọn, nên là mặc định khi thiết kế schema. Phỏng vấn thường dùng crow's foot; đọc được Chen là đủ.
:::
::::

::::deep[JOIN: lấy dữ liệu từ nhiều bảng]
**Ý chính:** chọn loại JOIN theo câu hỏi "dòng không khớp có cần giữ lại không".

```mermaid
flowchart LR
  subgraph INNER["INNER JOIN"]
    i1["Chỉ dòng khớp ở cả hai bảng"]
  end
  subgraph LEFT["LEFT JOIN"]
    l1["Mọi dòng bảng trái + dòng khớp bên phải (không khớp thì NULL)"]
  end
  subgraph RIGHT["RIGHT JOIN"]
    r1["Mọi dòng bảng phải + dòng khớp bên trái (không khớp thì NULL)"]
  end
```

```sql
-- INNER JOIN: sinh viên và sách họ đang mượn (chỉ ai có mượn)
SELECT s.name, b.title
FROM student s
INNER JOIN book b ON b.borrower_id = s.id;

-- LEFT JOIN: mọi sinh viên, ai không mượn thì title = NULL
SELECT s.name, b.title
FROM student s
LEFT JOIN book b ON b.borrower_id = s.id;

-- Mọi cuốn sách, sách chưa ai mượn thì name = NULL.
-- Có thể viết RIGHT JOIN, nhưng đảo bảng rồi dùng LEFT JOIN thì dễ đọc hơn.
SELECT b.title, s.name
FROM book b
LEFT JOIN student s ON s.id = b.borrower_id;
```

Dữ liệu mẫu: An mượn 2 cuốn, Binh và Chi không mượn, cuốn SICP chưa ai mượn.

| Câu | Kết quả |
| --- | --- |
| INNER | (An, Clean Code), (An, DDIA) |
| LEFT từ student | (An, Clean Code), (An, DDIA), (Binh, NULL), (Chi, NULL) |
| LEFT từ book | (Clean Code, An), (DDIA, An), (SICP, NULL) |

:::pitfall[Điều kiện bảng phải đặt ở `WHERE` biến LEFT JOIN thành INNER JOIN]{level=mid}
`LEFT JOIN book b ON b.borrower_id = s.id AND b.year > 2020` giữ mọi sinh viên. Còn `... WHERE b.year > 2020` loại sinh viên không mượn (vì `NULL > 2020` là UNKNOWN), LEFT JOIN âm thầm thành INNER JOIN.
:::

:::pitfall[JOIN hai quan hệ 1-n cùng lúc làm nhân kết quả tổng hợp (fan-out)]{level=mid}
Khách có 5 đơn và 3 địa chỉ, join cả hai ra 15 dòng: `SUM(order.total)` bị nhân ba. Sửa: tổng hợp trong subquery trước rồi join.
:::

Cột FK gần như luôn cần index, vì MySQL join chủ yếu bằng **nested loop join**.

Trong Java, Hibernate chặn ca fan-out hay gặp nhất: fetch join hai collection kiểu `List` trong một query ném `MultipleBagFetchException`; cách sửa là mỗi query fetch một collection. Các ví dụ chạy trên MySQL; chỗ PostgreSQL khác có ghi trong từng mục gập.
::::

::::deep[RIGHT, FULL, CROSS, self join và thuật toán JOIN]
RIGHT JOIN giữ **mọi dòng bảng phải**; định nghĩa hay gặp "trả về các hàng từ bảng bên trái và các hàng khớp từ bảng phải" là sai.

| Loại | Ghi chú |
| --- | --- |
| **`FULL OUTER JOIN`** | PostgreSQL có, MySQL không; giả lập bằng `LEFT JOIN ... UNION ... RIGHT JOIN` |
| **`CROSS JOIN`** | Tích Descartes (mọi cặp dòng), N × M dòng; quên điều kiện join là ra cái này |
| **Self join** | Bảng join với chính nó: `employee e JOIN employee m ON e.manager_id = m.id` |

Nested loop join: với mỗi dòng bảng ngoài, tra bảng trong; có index trên cột join thì mỗi lần tra là một lần đi B+tree. Từ 8.0.18 MySQL có thêm **hash join** cho join không có index, PostgreSQL có thêm **merge join**.

Ba thuật toán chạy ra sao, cần index hay bộ nhớ thế nào, planner chọn cái nào khi nào (plan thật trên PostgreSQL, mô phỏng bằng Java): [JOIN chạy thế nào: nested loop, hash join, merge join](/posts/join-algorithm-va-partition).
::::

::::deep[GROUP BY và HAVING]
**Ý chính:** `WHERE` lọc **dòng** trước khi gom, `HAVING` lọc **nhóm** theo kết quả tổng hợp.

`GROUP BY` gom dòng cùng giá trị rồi tính `COUNT`, `SUM`, `AVG`, `MAX`, `MIN` cho từng nhóm.

```sql
-- Đếm số sách theo nơi xuất bản
SELECT publisher_city, COUNT(*) AS book_count
FROM book
GROUP BY publisher_city;

-- Môn học mà mọi bài thi đều trên 7 điểm, kèm số lượt thi
SELECT subject_name, COUNT(*) AS attempts
FROM exam_result
GROUP BY subject_name
HAVING MIN(score) > 7;

-- WHERE và HAVING cùng lúc: chỉ tính đơn đã thanh toán,
-- rồi chỉ giữ khách có tổng chi tiêu trên 10 triệu
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

Mẹo: `HAVING MIN(score) > 7` nghĩa là "**mọi** dòng trong nhóm đều thoả", còn `HAVING MAX(score) > 7` là "**ít nhất một** dòng thoả".

**Quy tắc vàng:** mỗi cột trong `SELECT` phải nằm trong `GROUP BY`, trong hàm tổng hợp, hoặc **phụ thuộc hàm** vào cột đã group (group theo PK `teacher.id` thì select được `teacher.name`). MySQL 8 bật `ONLY_FULL_GROUP_BY` mặc định để ép quy tắc này.

:::pitfall[`SELECT * ... GROUP BY age` bị MySQL 8 từ chối]{level=junior}
MySQL 8 báo lỗi 1055: `id`, `name`... không thuộc `GROUP BY`, không phụ thuộc hàm vào `age`. Viết đúng: `SELECT age, COUNT(*) FROM student GROUP BY age`.
:::
::::

::::deep[Phụ thuộc hàm và GROUP BY ở bản MySQL cũ]
- Phụ thuộc hàm: giá trị được xác định duy nhất bởi cột đã group. PostgreSQL cũng chấp nhận trường hợp phụ thuộc vào PK.
- Hay gặp hình minh hoạ GROUP BY bằng `select * from student` rồi `group by age`, như thể mỗi tuổi ra một dòng đầy đủ thông tin. Đó là lỗi với `ONLY_FULL_GROUP_BY`.
- MySQL 5.6 trở về trước chạy được câu đó nhưng trả giá trị của một dòng bất kỳ trong nhóm, một nguồn bug kinh điển.
- Muốn thấy tên từng người: `SELECT age, GROUP_CONCAT(name ORDER BY name) FROM student GROUP BY age` (PostgreSQL: `string_agg`).
- Cố ý lấy một giá trị bất kỳ trong nhóm (biết chắc mọi dòng giống nhau): MySQL có `ANY_VALUE(address)`, viết rõ ý định thay vì tắt `ONLY_FULL_GROUP_BY`.
- MySQL coi cột là phụ thuộc hàm khi đã group theo PK hoặc cột `UNIQUE NOT NULL`; PostgreSQL chỉ nhận trường hợp PK.
::::

::::deep[Thứ tự thực thi logic của một câu SELECT]
**Ý chính:** ta *viết* `SELECT` trước nhưng DBMS *xử lý logic* `FROM` trước, nên mệnh đề chạy trước `SELECT` không thấy alias.

```mermaid
flowchart LR
  A["1. FROM + JOIN"] --> B["2. WHERE"] --> C["3. GROUP BY"] --> D["4. HAVING"] --> E["5. SELECT<br/>(tính biểu thức, alias, window function)"] --> F["6. DISTINCT"] --> G["7. ORDER BY"] --> H["8. LIMIT / OFFSET"]
```

| Mệnh đề | Dùng được | Vì sao |
| --- | --- | --- |
| `WHERE` | **Không** alias, không hàm tổng hợp | SELECT chưa chạy, chưa có nhóm; lọc tổng hợp dùng `HAVING` |
| `ORDER BY` | Alias | Chạy sau `SELECT` |
| `LIMIT` | — | Chạy cuối: thiếu index phù hợp thì `LIMIT 10` không làm group/sort bớt nặng |

Đây là thứ tự **logic**; optimizer được đổi thứ tự **vật lý** miễn kết quả không đổi.
::::

::::deep[Alias theo dialect và thứ tự vật lý]
- MySQL cho dùng alias trong `GROUP BY` và `HAVING`. PostgreSQL cho trong `GROUP BY`/`ORDER BY` nhưng **không** cho trong `HAVING`/`WHERE`. Lặp lại biểu thức trong `HAVING` để chạy được trên cả hai.
- Đổi thứ tự vật lý nghĩa là đẩy điều kiện xuống sớm, dùng index để khỏi sort.
::::

::::deep[Tham khảo]
- MySQL 8.4: [FOREIGN KEY constraints](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html): InnoDB tự tạo index cho cột FK nếu chưa có; không ghi `ON DELETE` thì mặc định `NO ACTION`, với InnoDB tương đương `RESTRICT`.
- MySQL 9.7: [GROUP BY handling](https://dev.mysql.com/doc/refman/9.7/en/group-by-handling.html): `ONLY_FULL_GROUP_BY` bật mặc định, nhận diện phụ thuộc hàm qua PK hoặc `UNIQUE NOT NULL`, `ANY_VALUE()`, alias trong `GROUP BY`/`HAVING`.
- MySQL 9.7: [JOIN clause](https://dev.mysql.com/doc/refman/9.7/en/join.html): cú pháp không có `FULL OUTER JOIN`.
- PostgreSQL (bản 19 hiện hành): [SELECT](https://www.postgresql.org/docs/current/sql-select.html): alias dùng được trong `ORDER BY`, `GROUP BY`, không dùng được trong `WHERE`, `HAVING`; phụ thuộc hàm chỉ nhận khi group theo PK; có `FULL OUTER JOIN`.
- Hibernate: [`MultipleBagFetchException`](https://docs.hibernate.org/orm/7.4/javadocs/org/hibernate/loader/MultipleBagFetchException.html).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết SQL đúng cú pháp rất nhanh; nó hay sai độ hạt và dòng không khớp, vì dữ liệu mẫu nó tự sinh quá "đẹp".

**Giao cho AI:** viết DDL từ ERD đã chốt, sinh dữ liệu có ca biên (khách 0 đơn, khách 3 địa chỉ, khoá chưa có giáo viên), nháp câu báo cáo, giải thích `EXPLAIN`.

**Tự kiểm trong code AI viết:**

- [ ] Câu "mỗi dòng kết quả là một ___" có trong comment hoặc mô tả PR.
- [ ] Không join hai bảng con 1-n rồi `SUM`, `COUNT` cùng một tầng.
- [ ] Sau `LEFT JOIN`, điều kiện bảng phải nằm trong `ON`, đếm bằng `COUNT(cột bảng phải)`.
- [ ] Mỗi cột trong `SELECT` nằm trong `GROUP BY`, trong hàm tổng hợp, hoặc phụ thuộc PK đã group.
- [ ] Mọi `LIMIT`/`OFFSET` đi kèm `ORDER BY` trên cột duy nhất.
- [ ] Bảng quan trọng không `ON DELETE CASCADE`; trên PostgreSQL cột FK có index riêng.
- [ ] Đã chạy với dữ liệu có ca biên, so một con số với nguồn khác.

**Prompt mẫu:**

```text
Đây là schema (DDL) và câu báo cáo doanh thu theo khách.
1. Với mỗi JOIN, cho biết sau bước đó mỗi dòng đại diện cho cái gì.
2. Chỉ ra chỗ fan-out, chỗ LEFT JOIN bị biến thành INNER JOIN, chỗ COUNT(*) đếm dòng NULL.
3. Sinh dữ liệu mẫu gồm: khách 0 đơn, khách 2 đơn và 3 địa chỉ; ghi kết quả đúng mong đợi.
4. Viết lại câu SQL chạy được trên cả MySQL 8.4 và PostgreSQL.
Chưa tối ưu hiệu năng cho tới khi kết quả khớp với dữ liệu mẫu.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán trên SQL người khác viết: tìm độ hạt sai, chọn câu đúng, đọc sự cố xoá dữ liệu.

### Bài 1: Duyệt câu báo cáo AI viết

Yêu cầu: "mọi khách, kèm doanh thu đơn đã thanh toán từ đầu năm 2026 và số phiếu hỗ trợ". AI trả câu dưới đây, kèm lời "dùng LEFT JOIN nên không sót khách nào". Tìm lỗi, nêu dữ liệu test, rồi sửa.

```sql
SELECT c.name, SUM(o.total) AS revenue, COUNT(t.id) AS tickets
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN ticket t ON t.customer_id = c.id
WHERE o.status = 'PAID' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name;
```

::::deep[Lời giải Bài 1]
Ba lỗi chồng nhau:

- `WHERE o.status = ...` loại mọi khách không có đơn (cột `o.*` là NULL), nên LEFT JOIN đầu tiên thành INNER JOIN. Lời "không sót khách nào" sai.
- Đơn và phiếu là hai bảng con 1-n cùng tầng: khách 2 đơn, 3 phiếu ra 6 dòng; `revenue` gấp 3, `tickets` gấp 2.
- `COUNT(t.id)` đúng kiểu, nhưng vẫn bị nhân vì fan-out.

Dữ liệu test: khách A có 2 đơn PAID (100 + 200) và 3 phiếu; khách B không có gì. Mong đợi: A = (300, 3), B = (0, 0). Câu của AI ra A = (900, 6) và không có B.

```sql
SELECT c.name,
       COALESCE(o.revenue, 0) AS revenue,
       COALESCE(t.tickets, 0) AS tickets
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS revenue
           FROM orders
           WHERE status = 'PAID' AND created_at >= '2026-01-01'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS tickets
           FROM ticket GROUP BY customer_id) t ON t.customer_id = c.id;
```
::::

### Bài 2: Chọn trong ba câu SQL AI đề xuất

Yêu cầu: "mọi giáo viên kèm số khoá đang dạy", và Quang chưa dạy khoá nào. Chọn một câu, loại hai câu kia có lý do, rồi sửa để chỉ đếm khoá đã xuất bản (`published = 1`).

```sql
-- A
SELECT t.id, t.name, COUNT(*) FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id GROUP BY t.id, t.name;
-- B
SELECT t.id, t.name, COUNT(c.id) FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id GROUP BY t.id, t.name;
-- C
SELECT t.id, t.name, COUNT(c.id) FROM teacher t
JOIN course c ON c.teacher_id = t.id GROUP BY t.id, t.name;
```

::::deep[Lời giải Bài 2]
- **Chọn B.** LEFT JOIN giữ Quang, `COUNT(c.id)` bỏ qua NULL nên Quang = 0.
- **A** cho Quang = 1: `COUNT(*)` đếm cả dòng NULL do LEFT JOIN tạo ra.
- **C** làm Quang biến mất: INNER JOIN chỉ giữ giáo viên có khoá.
- Chỉ đếm khoá đã xuất bản: thêm `AND c.published = 1` vào **`ON`** của B. Đặt ở `WHERE` thì Quang lại biến mất, và cả giáo viên chỉ có khoá nháp cũng mất.
::::

### Bài 3: Đọc một sự cố xoá dữ liệu

Quản trị viên chạy `DELETE FROM teacher WHERE id = 17` cho giáo viên nghỉ việc, không lỗi. Một giờ sau: 6 khoá, 3.200 dòng `enrollment` và 41.000 dòng `lesson_progress` biến mất. Migration tuần trước do AI viết đặt `ON DELETE CASCADE` trên mọi FK "cho sạch". Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** chuỗi cascade teacher → course → chapter → lesson → lesson_progress, cộng course → enrollment. Một `DELETE` hợp lệ xoá lan năm bảng, database làm đúng điều được khai báo.
- **15 phút:** tắt chức năng xoá giáo viên; khôi phục các bảng bị ảnh hưởng từ backup cộng binlog tới ngay trước câu `DELETE` (point-in-time recovery) vào một instance riêng, rồi chép lại các dòng mất.
- **Sửa gốc:** `course.teacher_id` dùng `ON DELETE SET NULL` (khoá có thể chưa có giáo viên) hoặc `RESTRICT`; mọi FK tới `enrollment`, `lesson_progress` để mặc định `RESTRICT`. Giáo viên nghỉ việc nên là soft delete (`status = 'INACTIVE'`). Thêm vào checklist duyệt migration: mọi `CASCADE` phải có lý do ghi rõ.
::::

::::deep[Luyện thêm 1: ERD hệ thống khoá học online]
Lời giải đã chạy thử trên MySQL 8.4.

**Luyện thêm 1: ERD hệ thống khoá học online**

**Đề:** học viên đăng ký khoá học, đánh giá và chấm sao; hệ thống quản lý giáo viên và khoá học. Bốn bước: thực thể, thuộc tính, quan hệ, tạo bảng.

**Bước 1, thực thể:** Teacher, Learner (học viên), Course, Chapter, Lesson, Admin, cộng Enrollment (đăng ký, kèm rating/review) và LessonProgress (tiến độ từng bài) sinh ra từ quan hệ.

**Bước 2 và 3, thuộc tính và quan hệ:**

```mermaid
erDiagram
  TEACHER ||--o{ COURSE : teaches
  COURSE  ||--o{ CHAPTER : has
  CHAPTER ||--o{ LESSON : has
  LEARNER ||--o{ ENROLLMENT : makes
  COURSE  ||--o{ ENROLLMENT : receives
  LEARNER ||--o{ LESSON_PROGRESS : tracks
  LESSON  ||--o{ LESSON_PROGRESS : "is tracked in"
  TEACHER {
    int id PK
    string name
  }
  COURSE {
    int id PK
    string title
    int teacher_id FK
  }
  CHAPTER {
    int id PK
    int course_id FK
    string title
    int position
  }
  LESSON {
    int id PK
    int chapter_id FK
    string title
    int position
  }
  LEARNER {
    int id PK
    string name
    string status
  }
  ENROLLMENT {
    int learner_id PK
    int course_id PK
    int rating
    datetime enrolled_at
  }
  LESSON_PROGRESS {
    int learner_id PK
    int lesson_id PK
    string status
    datetime updated_at
  }
```

Admin để ngoài sơ đồ vì không có quan hệ dữ liệu với khoá học. **Teacher–Course** là 1-n (`course.teacher_id`): mỗi khoá có **một** giảng viên phụ trách.
::::

::::deep[Admin và lựa chọn 1-n hay n-n cho Teacher–Course]
Admin là vai trò quản trị; thực tế thường gộp Admin/Teacher/Learner vào một bảng `user` + bảng `role`.

Ở bước 3 có thể vẽ Teacher n-n Course, nhưng các bài luyện bên dưới và thiết kế E-Learning ở phần ORM dùng `course.teacher_id` (1-n).

:::tradeoff[Teacher–Course: cột `teacher_id` (1-n) hay bảng `course_teacher` (n-n)]{level=mid}
Cột `course.teacher_id NOT NULL` (1-n) đơn giản, JOIN một bước, và DB đảm bảo mỗi khoá có đúng một giảng viên. Cần **đồng giảng dạy** (nhiều giảng viên, vai trò chính/phụ, chia doanh thu) thì chuyển sang `course_teacher(course_id, teacher_id, role, revenue_share, PRIMARY KEY (course_id, teacher_id))`. Cái giá: mọi truy vấn "giảng viên của khoá" phải JOIN thêm, và "có đúng một giảng viên chính" không còn là ràng buộc đơn giản (cần unique index có điều kiện hoặc kiểm tra ở ứng dụng). Hỏi rõ nghiệp vụ trước, vì đổi 1-n sang n-n sau này là một migration dữ liệu.
:::
::::

::::deep[Lời giải luyện thêm 1, bước 4: DDL đầy đủ và các quyết định thiết kế]
```sql
CREATE TABLE teacher (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

CREATE TABLE learner (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(100) NOT NULL,
  status VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE course (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  teacher_id INT NULL,                         -- khoá học có thể chưa được phân công
  FOREIGN KEY (teacher_id) REFERENCES teacher(id)
);

CREATE TABLE enrollment (
  learner_id  INT      NOT NULL,
  course_id   INT      NOT NULL,
  rating      TINYINT  NULL CHECK (rating BETWEEN 1 AND 5),
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, course_id),
  KEY idx_enroll_course (course_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (course_id)  REFERENCES course(id)
);

CREATE TABLE chapter (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  title     VARCHAR(200) NOT NULL,
  position  INT NOT NULL,
  FOREIGN KEY (course_id) REFERENCES course(id)
);

CREATE TABLE lesson (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  chapter_id INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  position   INT NOT NULL,
  FOREIGN KEY (chapter_id) REFERENCES chapter(id)
);

CREATE TABLE lesson_progress (
  learner_id INT NOT NULL,
  lesson_id  INT NOT NULL,
  status     ENUM('IN_PROGRESS', 'COMPLETED') NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, lesson_id),
  KEY idx_progress_lesson (lesson_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (lesson_id)  REFERENCES lesson(id)
);
```

Quyết định thiết kế đáng nói:

- "Chưa bắt đầu" **không lưu thành dòng**. Không có dòng trong `lesson_progress` nghĩa là chưa học, nên không phải insert hàng nghìn dòng mỗi khi học viên đăng ký một khoá.
- Cột `position` để sắp thứ tự chương/bài. Đừng dựa vào `id` vì giáo viên sẽ muốn đổi thứ tự.
- Hai câu truy vấn mẫu cho bước này. "Danh sách tên học viên đang hoạt động": `SELECT name FROM learner WHERE status = 'ACTIVE';`. "Khoá học của học viên id = 1": `SELECT c.* FROM enrollment e JOIN course c ON c.id = e.course_id WHERE e.learner_id = 1;`.
::::

::::deep[Luyện thêm 2: ba câu truy vấn trên mô hình sinh viên, thẻ, môn học]
**Luyện thêm 2: Ba câu truy vấn trên mô hình sinh viên, thẻ, môn học**

Dùng các bảng `student`, `student_card`, `subject`, `student_subject` ở mục gập «Mô hình hoá: ERD» (mục 4).

- **(a)** Thông tin sinh viên và số môn mỗi người đã học.
- **(b)** Sinh viên và thông tin thẻ tương ứng.
- **(c)** Môn học và số sinh viên đã học môn đó.
::::

::::deep[Lời giải luyện thêm 2]
**(a)**

```sql
SELECT s.id, s.name, COUNT(ss.subject_id) AS subject_count
FROM student s
LEFT JOIN student_subject ss ON ss.student_id = s.id
GROUP BY s.id, s.name;
```

Phải dùng `LEFT JOIN` và `COUNT(ss.subject_id)` (không phải `COUNT(*)`), để sinh viên chưa học môn nào vẫn xuất hiện với số 0. `COUNT(*)` đếm cả dòng NULL do LEFT JOIN tạo ra và trả về 1, sai.

**(b)**

```sql
SELECT s.id, s.name, c.id AS card_id, c.issued_on
FROM student s
LEFT JOIN student_card c ON c.student_id = s.id;
```

Nhờ `UNIQUE(student_id)`, mỗi sinh viên ra tối đa một dòng. Dùng `INNER JOIN` nếu chỉ muốn sinh viên đã có thẻ.

**(c)**

```sql
SELECT sub.id, sub.name, COUNT(ss.student_id) AS student_count
FROM subject sub
LEFT JOIN student_subject ss ON ss.subject_id = sub.id
GROUP BY sub.id, sub.name
ORDER BY student_count DESC;
```

Index `idx_ss_subject (subject_id)` giúp câu này không phải quét toàn bảng trung gian.
::::

::::deep[Luyện thêm 3: chín bài GROUP BY/HAVING trên hệ thống khoá học]
**Luyện thêm 3: Chín bài luyện GROUP BY/HAVING trên hệ thống khoá học**

Dùng schema ở luyện thêm 1. Dữ liệu mẫu: 4 giáo viên (Quang chưa dạy khoá nào), 6 khoá (Kafka chưa có giáo viên), 3 học viên.

1. Số khoá học mỗi giáo viên được phân công.
2. Như trên, kèm id, tên giáo viên; chỉ giáo viên có từ 1 khoá.
3. Như 3.2, phân trang tối đa 2 dòng, lấy trang 2.
4. Như 3.2, gồm cả giáo viên chưa dạy khoá nào.
5. Học viên và mọi khoá học họ đã đăng ký.
6. Điểm đánh giá trung bình mỗi khoá, chỉ lấy khoá có trung bình ≥ 4.0.
7. Học viên, khoá đã đăng ký và giáo viên của khoá đó.
8. Học viên, khoá đã đăng ký, chương/bài của khoá và trạng thái từng bài.
9. Mỗi bài học: khoá/chương/bài, số người đã hoàn thành, đang học, chưa bắt đầu.
::::

::::deep[Lời giải luyện thêm 3.1–3.5: đếm, phân trang, LEFT JOIN]
**3.1.**

```sql
SELECT teacher_id, COUNT(*) AS course_count
FROM course
WHERE teacher_id IS NOT NULL
GROUP BY teacher_id;
```

Thiếu `WHERE teacher_id IS NOT NULL` thì sẽ có một nhóm `NULL` chứa các khoá chưa phân công.

**3.2.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

`INNER JOIN` đã loại giáo viên không có khoá nào, nên điều kiện "≥ 1" thoả sẵn. Nếu ngưỡng là 2 thì thêm `HAVING COUNT(c.id) >= 2`.

**3.3.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name
ORDER BY t.id
LIMIT 2 OFFSET 2;            -- OFFSET = (page - 1) * size
```

Đừng bỏ `ORDER BY`. Không có nó, "trang 2" không ổn định giữa các lần gọi. Với bảng lớn, OFFSET còn chậm dần theo số trang. Cách thay thế (keyset pagination) ở [bài index và hiệu năng truy vấn](/posts/database-phan-3).

**3.4.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

Quang xuất hiện với `course_count = 0`. Đảo bảng gốc thành `teacher` rồi `LEFT JOIN` là mấu chốt.

**3.5.**

```sql
SELECT l.id, l.name, c.title
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
ORDER BY l.id, c.id;
```
::::

::::deep[Lời giải luyện thêm 3.6–3.9: rating, JOIN nhiều tầng, conditional aggregation]
**3.6.**

```sql
SELECT c.id, c.title,
       ROUND(AVG(e.rating), 2) AS avg_rating,
       COUNT(e.rating)         AS rating_count
FROM course c
JOIN enrollment e ON e.course_id = c.id
GROUP BY c.id, c.title
HAVING AVG(e.rating) >= 4.0;
```

Mình thêm `rating_count`: trung bình 5.0 từ 1 lượt đánh giá không đáng tin bằng 4.6 từ 2.000 lượt. Hệ thống thật thường cần ngưỡng tối thiểu (`HAVING COUNT(e.rating) >= 10`) hoặc trung bình có trọng số (Bayesian average).

**3.7.**

```sql
SELECT l.name AS learner, c.title AS course, t.name AS teacher
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
LEFT JOIN teacher t ON t.id = c.teacher_id
ORDER BY l.id, c.id;
```

`LEFT JOIN teacher` để khoá chưa có giáo viên không làm mất dòng đăng ký.

**3.8.**

```sql
SELECT l.name  AS learner,
       c.title AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COALESCE(p.status, 'NOT_STARTED') AS status
FROM enrollment e
JOIN learner l  ON l.id = e.learner_id
JOIN course c   ON c.id = e.course_id
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN lesson_progress p
       ON p.lesson_id = ls.id
      AND p.learner_id = e.learner_id
ORDER BY l.id, c.id, ch.position, ls.position;
```

Một lời giải hay gặp có hai vấn đề đáng học:

1. Sau `LEFT JOIN` bảng tiến độ lại `INNER JOIN` bảng học viên theo cột của bảng tiến độ, nên mọi bài "chưa học" (cột NULL) bị loại, LEFT JOIN mất tác dụng.
2. Có `GROUP BY` mà không có hàm tổng hợp nào, thực chất chỉ là `DISTINCT` trá hình.

Cách đúng: bắt đầu từ `enrollment` (ai học khoá nào) để sinh ra mọi cặp (học viên, bài), rồi LEFT JOIN tiến độ với **cả hai** điều kiện `lesson_id` và `learner_id` trong `ON`.

**3.9.**

```sql
SELECT c.title  AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COUNT(e.learner_id)                                AS enrolled,
       COUNT(CASE WHEN p.status = 'COMPLETED'   THEN 1 END) AS completed,
       COUNT(CASE WHEN p.status = 'IN_PROGRESS' THEN 1 END) AS in_progress,
       COUNT(e.learner_id) - COUNT(p.learner_id)          AS not_started
FROM course c
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN enrollment e      ON e.course_id = c.id
LEFT JOIN lesson_progress p ON p.lesson_id = ls.id AND p.learner_id = e.learner_id
GROUP BY c.id, c.title, ch.id, ch.title, ch.position, ls.id, ls.title, ls.position
ORDER BY c.id, ch.position, ls.position;
```

Kỹ thuật ở đây là **conditional aggregation**: `COUNT(CASE WHEN ... THEN 1 END)` đếm có điều kiện trong một lần quét, thay vì ba subquery. "Chưa bắt đầu" = số người đăng ký trừ số người có dòng tiến độ. Kết quả mẫu:

| course | chapter | lesson | enrolled | completed | in_progress | not_started |
| --- | --- | --- | --- | --- | --- | --- |
| Java Core | Basics | Variables | 2 | 2 | 0 | 0 |
| Java Core | Basics | Loops | 2 | 0 | 1 | 1 |
| Java Core | OOP | Classes | 2 | 0 | 0 | 2 |
| SQL | Select | WHERE | 2 | 1 | 0 | 1 |

MySQL cho viết gọn `SUM(p.status = 'COMPLETED')`, nhưng hàm này trả `NULL` (không phải 0) khi mọi dòng là NULL, và không chạy trên PostgreSQL (Postgres có cú pháp riêng `COUNT(*) FILTER (WHERE ...)`). Dạng `COUNT(CASE ...)` chạy được ở cả hai.
::::

## Ghi nhớ

- [ ] 1-1 cần `UNIQUE` trên FK; bảng n-n có PK ghép và index cho FK thứ hai.
- [ ] Dữ liệu quan trọng dùng `RESTRICT`, không `ON DELETE CASCADE`.
- [ ] Nói được độ hạt sau mỗi JOIN; fan-out thì gom từng bảng con trước.
- [ ] LEFT JOIN + `COUNT(cột bảng phải)` giữ dòng số 0; điều kiện bảng phải đặt ở `ON`.
- [ ] Thứ tự logic của SELECT quyết định alias dùng được ở đâu.
- [ ] Duyệt SQL AI viết bằng dữ liệu có ca biên, không chỉ vì câu lệnh chạy được.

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
