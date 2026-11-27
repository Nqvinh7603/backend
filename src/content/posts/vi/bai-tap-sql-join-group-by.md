---
title: "Thực hành SQL: JOIN, GROUP BY và chuẩn hoá qua 15 câu trên database thư viện"
description: "Vì sao câu SQL chạy không lỗi mà số vẫn sai: LEFT JOIN thành INNER JOIN, COUNT(*) đếm dòng rỗng, NOT IN gặp NULL, điều kiện không dùng được index. Cách duyệt truy vấn AI viết trên database thư viện, kèm 15 câu luyện tay."
date: 2026-11-17
area: database
level: mid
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
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau khi tổng hợp; alias của SELECT chưa có ở `WHERE`.
- "Chưa từng có": `NOT EXISTS`; `NOT IN` gặp một NULL là trả về rỗng.
- Đừng bọc cột trong hàm (`DATE(col)`, `DATEDIFF`): viết thành khoảng để dùng được index, kiểm bằng `EXPLAIN`.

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

### Chuẩn hoá và phi chuẩn hoá
**Chuẩn hoá** để mỗi sự thật lưu một nơi, tránh dị thường khi cập nhật. Phi chuẩn hoá có chủ đích để đọc nhanh.

| Dạng | Vi phạm ví dụ |
| --- | --- |
| 1NF | `phones = "0901,0902"` |
| 2NF | `course_title` trong bảng đăng ký |
| 3NF | `dept_name` trong bảng `employee` |

### Ghi nhớ
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau.
- Lọc được ở `WHERE` thì lọc ở `WHERE`: ít dòng để nhóm.
- Top N giữ đồng hạng: `DENSE_RANK` hoặc `RANK`.
- Phi chuẩn hoá phải biết ai giữ dữ liệu đồng bộ.
### Điểm phỏng vấn
- WHERE khác HAVING? → Lọc dòng trước nhóm, so với lọc nhóm sau tổng hợp.
- ROW_NUMBER, RANK, DENSE_RANK? → 1-2-3-4, 1-2-2-4, 1-2-2-3 khi đồng điểm.
- `DATE(created_at) = CURDATE()` chậm dần? → Non-sargable; viết lại thành khoảng trên cột.
### Lỗi thường gặp
- `COUNT(*)` sau LEFT JOIN: đếm dòng không khớp thành 1.
- Lọc bảng bên phải trong `WHERE`, kết quả không bao giờ có 0.
- Dùng alias của SELECT trong `WHERE`: alias chưa tồn tại.
::::

## 1. Vấn đề thật

Báo cáo cuối ngày do AI viết cho thư viện: 12 nhân viên đi làm, bảng "số phiếu hôm nay" chỉ có 9 dòng. Ở báo cáo khác, nhà xuất bản vừa ký hợp đồng, chưa có cuốn nào, lại hiện "1 sách". Cả hai câu chạy không lỗi.

## 2. Vì sao số sai mà query vẫn chạy

**Ý chính:** dòng không khớp sau `LEFT JOIN` mang NULL ở bên phải; `WHERE`, `COUNT`, `NOT IN` xử lý NULL theo luật riêng, và câu hỏi bị đổi nghĩa ở đó.

`WHERE` chạy **sau** JOIN, nên nó loại luôn dòng NULL mà LEFT JOIN vừa giữ lại.

```mermaid
flowchart LR
  E["12 nhân viên"] --> J["LEFT JOIN mọi phiếu"]
  J --> W["WHERE date_out = hôm nay: loại người không có phiếu hôm nay"]
  W --> R["còn 9 dòng"]
```

Không riêng MySQL hay PostgreSQL: JPQL `LEFT JOIN ... WHERE` hay pandas `merge(how="left")` rồi lọc cũng mất dòng như vậy.

| Bẫy | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Điều kiện bảng phải trong `WHERE` | thiếu người, không bao giờ thấy số 0 | `WHERE` chạy sau JOIN, NULL bị loại |
| `COUNT(*)` sau LEFT JOIN | nhóm rỗng hiện 1 | `COUNT(*)` đếm dòng, kể cả dòng toàn NULL |
| `NOT IN (subquery)` có NULL | kết quả rỗng hoàn toàn | `x <> NULL` là UNKNOWN, không phải TRUE |
| `DATEDIFF(NOW(), col) > 7` | chậm dần theo dữ liệu | **non-sargable**: tính hàm trên từng dòng, không tra index |

## 3. Mô hình tư duy

**Ý chính:** trước khi viết, trả lời ba câu: một dòng kết quả là gì, dòng nào **phải** còn kể cả khi không có dữ liệu, và mình đang đếm cái gì.

- "Mỗi nhân viên" thì `FROM employee`, `GROUP BY e.emp_id`.
- Có chữ "kể cả" thì bảng đó đứng bên trái LEFT JOIN, điều kiện bảng phải vào `ON`.
- Đếm cột bên phải (`COUNT(i.invoice_no)`), không đếm dòng.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `INNER JOIN` | chỉ cần dòng có khớp | đề có "kể cả … chưa có" |
| `LEFT JOIN` + điều kiện trong `ON` | giữ mọi dòng bên trái, đếm ra 0 | lọc bảng bên trái (cái đó để `WHERE`) |
| `EXISTS` / `NOT EXISTS` | "đã từng" / "chưa từng" có | cần lấy cột của bảng con |
| `NOT IN (subquery)` | danh sách hằng, hoặc cột con `NOT NULL` | cột con có thể NULL |
| `RANK` / `DENSE_RANK` | top N giữ người đồng hạng | số suất cố định, cần đúng N dòng |

## 4. Trong SQL: MySQL và PostgreSQL

**Ý chính:** ba mẫu dưới đây sửa được phần lớn báo cáo sai trên database thư viện (cú pháp MySQL; PostgreSQL viết `INTERVAL '1 day'`; [lý thuyết ở bài Database](/posts/database)).

```sql
-- Giữ nhóm rỗng: LEFT JOIN, đếm cột bên phải
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;

-- Lọc bảng bên phải trong ON, ngày viết thành khoảng [hôm nay, ngày mai)
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;

-- "Chưa từng mượn": NOT EXISTS an toàn với NULL
SELECT m.card_no, m.name
FROM member m
WHERE NOT EXISTS (SELECT 1 FROM book_invoice i WHERE i.card_no = m.card_no);
```

Đã chạy trên SQLite với dữ liệu mẫu: nhà xuất bản rỗng có `COUNT(*)` = 1, `COUNT(b.book_id)` = 0; `NOT IN` gặp một `card_no` NULL trả 0 dòng.

::::deep[Ôn tập: ERD, các loại JOIN, GROUP BY, thứ tự thực thi và chuẩn hoá]
**Ý chính:** ERD quyết định join qua đâu, loại JOIN quyết định dòng nào giữ, thứ tự logic giải thích vì sao `WHERE` khác `HAVING` ([Database](/posts/database)).

**ERD** (Entity Relationship Diagram) gồm **thực thể** (thành bảng), **thuộc tính** (cột, có khoá chính) và **quan hệ**. Mỗi quan hệ có **cardinality** (một bên ứng với bao nhiêu bên kia):

| Lực lượng | Ví dụ | Cài đặt |
| --- | --- | --- |
| 1–1 | một user có một hồ sơ | khoá ngoại unique (hoặc dùng chung khoá chính) |
| 1–N | một khách hàng có nhiều đơn hàng | khoá ngoại ở phía "nhiều" |
| N–M | sinh viên và khoá học | bảng nối có hai khoá ngoại |

**Các loại JOIN:**

```mermaid
flowchart LR
  I[INNER JOIN<br/>chỉ dòng khớp ở cả hai bảng]
  L[LEFT JOIN<br/>mọi dòng bảng trái + phần khớp bên phải, không khớp thì NULL]
  R[RIGHT JOIN<br/>ngược lại của LEFT]
  F[FULL OUTER JOIN<br/>tất cả hai bên - MySQL không có, giả lập bằng LEFT UNION RIGHT]
  C[CROSS JOIN<br/>tích Descartes]
  S[SELF JOIN<br/>bảng join với chính nó]
```

**GROUP BY, HAVING, hàm tổng hợp:**

| Thành phần | Làm gì |
| --- | --- |
| `COUNT`, `SUM`, `AVG`, `MIN`, `MAX` | Gộp nhiều dòng thành một giá trị |
| `GROUP BY` | Chia dòng thành nhóm để tổng hợp |
| `WHERE` / `HAVING` | Lọc **dòng trước** khi nhóm / lọc **nhóm sau** khi tổng hợp |
| `COUNT(*)` / `COUNT(col)` | Đếm dòng / bỏ qua NULL: quyết định kết quả LEFT JOIN |

**Thứ tự thực thi logic của một câu SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>tính biểu thức, alias, window function] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Hệ quả:

- Alias của SELECT không dùng được trong WHERE (chưa tồn tại), dùng được trong ORDER BY.
- MySQL cho alias trong HAVING; PostgreSQL và chuẩn SQL thì không.
- Đây là thứ tự *logic*; optimizer có thể chạy khác miễn kết quả giống.

**Chuẩn hoá** (tách bảng để mỗi sự thật chỉ lưu một nơi):

| Dạng | Yêu cầu | Sai | Đúng |
| --- | --- | --- | --- |
| **1NF** | mỗi ô chứa một giá trị nguyên tử, không có nhóm lặp | cột `phones = "0901,0902"` | bảng `user_phone(user_id, phone)` |
| **2NF** | đạt 1NF, mọi cột không khoá phụ thuộc vào **toàn bộ** khoá chính (chỉ có ý nghĩa với khoá ghép) | `enrollment(student_id, course_id, course_title)`: `course_title` chỉ phụ thuộc `course_id` | chuyển `course_title` về bảng `course` |
| **3NF** | đạt 2NF và không có **phụ thuộc bắc cầu** (cột không khoá phụ thuộc vào cột không khoá khác) | `employee(id, dept_id, dept_name)`: `dept_name` phụ thuộc `dept_id` | tách bảng `department` |

:::tradeoff[Chuẩn hoá hay phi chuẩn hoá có chủ đích]{level=senior}
Chuẩn hoá tránh dị thường khi cập nhật. **Phi chuẩn hoá có chủ đích** (lưu sẵn tổng, snapshot giá trong đơn hàng, bảng đọc cho báo cáo) để đọc nhanh, miễn biết ai giữ dữ liệu đồng bộ.
:::
::::

::::deep[MySQL khác PostgreSQL ở những chỗ hay vấp]
| Chủ đề | MySQL 8.4 | PostgreSQL |
| --- | --- | --- |
| Alias của SELECT trong `HAVING` | được (mở rộng của MySQL) | không; viết lại biểu thức |
| Alias trong `WHERE` | không | không |
| Cột không nhóm trong SELECT | `ONLY_FULL_GROUP_BY` bật mặc định, chấp nhận nếu phụ thuộc hàm vào cột nhóm (khoá chính hoặc unique `NOT NULL`) | chấp nhận nếu khoá chính của bảng đó nằm trong `GROUP BY` |
| `FULL OUTER JOIN` | không có; giả lập bằng LEFT `UNION` RIGHT | có |
| Trừ ngày | `CURRENT_DATE - INTERVAL 7 DAY`, `DATEDIFF(a, b)` | `CURRENT_DATE - 7` hoặc `- INTERVAL '7 days'`; không có `DATEDIFF` |
| `int / int` | ra số thập phân (`3/5` = `0.60`) | chia nguyên, cắt phần lẻ (`5/2` = `2`) |

Window function (`RANK`, `DENSE_RANK`, `ROW_NUMBER`) có từ MySQL 8.0; PostgreSQL có từ lâu.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết SQL đúng cú pháp rất nhanh; nó hay sai ở nghĩa: dòng nào phải còn, NULL đi đâu, và cột có index không.

**Giao cho AI:** bản nháp từ đề và DDL, dữ liệu mẫu có ca biên (nhà xuất bản không sách, phiếu có `card_no` NULL), tóm tắt `EXPLAIN` dài.

**Tự kiểm trong code AI viết:**

- [ ] Đề có "kể cả" thì có `LEFT JOIN`, và không có điều kiện nào của bảng bên phải nằm trong `WHERE`.
- [ ] Sau LEFT JOIN, đếm bằng `COUNT(cột_bên_phải)`, không phải `COUNT(*)`.
- [ ] Không có `NOT IN (SELECT …)` trên cột cho phép NULL; dùng `NOT EXISTS`.
- [ ] Không có cột nào trong `WHERE` bị bọc trong hàm (`DATE()`, `DATEDIFF`, `LOWER`); `EXPLAIN` không báo quét toàn bảng ở bảng lớn.
- [ ] `GROUP BY` có khoá chính, không chỉ tên (hai người trùng tên).
- [ ] Top N có quy tắc đồng hạng: cột phụ trong `ORDER BY` hoặc `DENSE_RANK`.

**Prompt mẫu:**

```text
Đây là DDL của database thư viện (MySQL 8.4) và đề báo cáo.
Viết câu SQL, rồi trước khi đưa kết quả:
1. Nói rõ một dòng kết quả là gì và dòng nào phải xuất hiện kể cả khi không có dữ liệu.
2. Với mỗi LEFT JOIN, liệt kê điều kiện nằm ở ON và ở WHERE, giải thích vì sao.
3. Chỉ ra mọi chỗ NULL có thể làm đổi kết quả (COUNT, NOT IN, AVG).
4. Sinh 10 dòng dữ liệu mẫu có ca biên và kết quả mong đợi tính tay.
5. Cho EXPLAIN dự kiến; nếu có quét toàn bảng trên book_invoice, đề xuất index.
```

## 6. Bài tập thời AI

**Ý chính:** đọc SQL AI viết để tìm câu hỏi thật mà nó trả lời.

### Bài 1: Duyệt câu "thành viên chưa từng mượn sách"

AI viết câu dưới, mô tả "chạy trên cả MySQL lẫn PostgreSQL". Trên production nó trả 0 dòng, dù có 300 thẻ chưa mượn. `book_invoice.card_no` cho phép NULL (đọc tại chỗ không cần thẻ). Tìm lỗi, nêu dữ liệu tối thiểu chứng minh, sửa.

```sql
SELECT m.card_no, m.name
FROM member m
WHERE m.card_no NOT IN (SELECT card_no FROM book_invoice);
```

::::deep[Lời giải Bài 1]
Chỉ cần **một** phiếu có `card_no` NULL. Với thẻ 11 chưa mượn, `11 NOT IN (10, NULL)` là `11 <> 10 AND 11 <> NULL`, tức `TRUE AND UNKNOWN` = UNKNOWN, và `WHERE` chỉ giữ dòng TRUE. Mọi thẻ đều rơi.

Dữ liệu chứng minh: hai thành viên (10, 11), một phiếu của 10 và một phiếu có `card_no` NULL. Kết quả mong đợi: thẻ 11; kết quả thật: rỗng.

Sửa: dùng `NOT EXISTS` (mẫu ở mục 4), hoặc thêm `WHERE card_no IS NOT NULL` vào subquery. `NOT EXISTS` còn cho optimizer chọn anti-join. Thêm ràng buộc `NOT NULL` khi nghiệp vụ cho phép thì cả lớp lỗi này biến mất.
::::

### Bài 2: Chọn giữa hai câu "top 3 người mượn nhiều nhất"

Thư viện tặng quà 3 thành viên mượn nhiều nhất tháng. AI đưa `ORDER BY total DESC LIMIT 3` và `DENSE_RANK() OVER (ORDER BY total DESC) <= 3`. Số lượt tháng này: 41, 38, 38, 38, 30. Chọn một, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
- `LIMIT 3` trả đúng 3 người, nhưng chọn ngẫu nhiên 2 trong 3 người cùng 38. Chạy hai lần có thể ra hai danh sách khác nhau.
- `DENSE_RANK() <= 3` trả cả 5 người (hạng 1, 2, 2, 2, 3). `RANK() <= 3` trả 4 người (hạng 1, 2, 2, 2).
- Có đúng 3 suất quà: giữ `LIMIT 3` nhưng thêm quy tắc phân hạng do nghiệp vụ chốt, ví dụ `ORDER BY total DESC, first_borrow_at ASC, card_no`. Không có quy tắc thì phải hỏi lại, không để database chọn hộ.
- Đổi lựa chọn khi đề là "mọi người trong top 3 mức điểm", ví dụ bảng vinh danh: dùng `DENSE_RANK`.
::::

### Bài 3: Đọc một sự cố

Báo cáo "quá hạn hơn 7 ngày" chạy 40 ms lúc ra mắt. Một năm sau `book_invoice` có 8 triệu dòng, báo cáo mất 9 giây, màn hình mượn sách chậm theo. `EXPLAIN` cho `type: ALL`, `rows: 8100000`. Điều kiện là `WHERE i.return_date IS NULL AND DATEDIFF(NOW(), i.due_date) > 7`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** `DATEDIFF(NOW(), due_date)` bọc cột trong hàm, nên điều kiện non-sargable; dù có index trên `due_date`, MySQL vẫn tính hàm trên 8 triệu dòng.
- **15 phút:** chuyển báo cáo sang read replica hoặc tạm cache kết quả theo giờ để giải phóng database chính.
- **Sửa gốc:** viết lại thành `i.return_date IS NULL AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY`, thêm index ghép `(return_date, due_date)`, kiểm `EXPLAIN` ra `type: range` với số `rows` nhỏ. Thêm bước `EXPLAIN` cho query mới vào checklist review (mục 5).
::::

### Luyện tay: 15 câu trên database thư viện

Bộ 15 câu luyện cú pháp: tự viết hoặc nhờ AI viết, rồi duyệt theo checklist mục 5.

::::deep[Database thư viện và câu 1–5]
Database thư viện: sách, nhà xuất bản, thành viên (thẻ thư viện), nhân viên, phiếu mượn. Tên đặt lại theo snake_case và **thêm cột `return_date`**, vì đề hỏi "chưa trả" và "trả không trễ hạn".

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)

employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- mỗi phiếu là một cuốn sách
```

**Câu 1. Sách đã được mượn ít nhất một lần, kèm tên nhà xuất bản.**

*Lời giải câu 1: EXISTS thay vì JOIN + DISTINCT*
```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` dừng ngay khi tìm thấy một phiếu và không tạo dòng trùng. Cách `JOIN ... DISTINCT title` sẽ gộp nhầm hai cuốn khác nhau nhưng trùng tên.

**Câu 2. Số sách mỗi nhà xuất bản đã xuất bản** (kể cả nhà xuất bản chưa có sách nào).

*Lời giải câu 2: LEFT JOIN và COUNT(b.book_id)*
```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

:::pitfall[COUNT(*) sau LEFT JOIN đếm cả dòng không khớp thành 1]{level=mid}
Đếm qua `LEFT JOIN` thì dùng `COUNT(b.book_id)`, không phải `COUNT(*)`. Nhà xuất bản không có sách vẫn có một dòng (bên phải NULL), nên `COUNT(*)` ra 1.
:::

**Câu 3. Sách có giá cao hơn giá trung bình, kèm nhà xuất bản.**

*Lời giải câu 3: subquery tính AVG*
```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

**Câu 4. Mọi thành viên và số sách họ đã mượn** (kể cả người chưa mượn).

*Lời giải câu 4: LEFT JOIN và COUNT(i.invoice_no)*
```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```

**Câu 5. Sách đắt nhất và rẻ nhất, kèm nhà xuất bản** (lấy hết nếu có nhiều cuốn đồng giá).

*Lời giải câu 5: RANK() hai chiều*
```sql
SELECT title, publisher, price
FROM (
  SELECT b.title, p.name AS publisher, b.price,
         RANK() OVER (ORDER BY b.price DESC) AS r_desc,
         RANK() OVER (ORDER BY b.price ASC)  AS r_asc
  FROM book b JOIN publisher p ON p.pub_id = b.pub_id
) t
WHERE r_desc = 1 OR r_asc = 1;
```

`RANK()` là window function — hàm tính trên một "cửa sổ" các dòng liên quan mà không gộp chúng lại như `GROUP BY`.

:::tradeoff[Lấy giá trị lớn nhất và nhỏ nhất: window function hay hai subquery]{level=mid}
Lấy các dòng có giá lớn nhất và nhỏ nhất (giữ cả các dòng đồng giá): hai subquery `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))` cũng đúng. Window function `RANK() OVER (ORDER BY price ...)` (MySQL 8+) chỉ quét bảng một lần.
:::
::::

::::deep[Câu 6–10]
**Câu 6. Tổng số sách mà tất cả các nhà xuất bản đã xuất bản.**

*Lời giải câu 6: một con số tổng*
Đề câu này gần như trùng câu 2; mình hiểu là *một con số tổng*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```

**Câu 7. Sách có ít nhất một lần mượn được trả đúng hạn, kèm nhà xuất bản.**

*Lời giải câu 7: so return_date với due_date*
```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM book_invoice i
  WHERE i.book_id = b.book_id
    AND i.return_date IS NOT NULL
    AND i.return_date <= i.due_date
);
```

Bẫy hay gặp: so `due_date >= date_out`. Điều kiện này gần như luôn đúng (hạn trả luôn sau ngày mượn) nên không nói gì về việc trễ hạn. "Không trễ" phải so **ngày trả thực tế** với hạn trả.

**Câu 8. Thành viên đã mượn sách và số sách đã mượn, giảm dần.**

*Lời giải câu 8: INNER JOIN và ORDER BY*
```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Bẫy hay gặp: dùng `LEFT JOIN` (lấy cả người chưa mượn, trái với đề) và quên `ORDER BY`.

`SELECT m.*` với `GROUP BY m.card_no` hợp lệ trong MySQL vì các cột phụ thuộc hàm vào khoá chính (biết khoá chính là biết đúng một giá trị của mỗi cột).

**Câu 9. Nhà xuất bản có từ hai sách trở lên.**

*Lời giải câu 9: HAVING COUNT(*) >= 2*
```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**Câu 10. Thành viên đã mượn sách thể loại "crime story" ít nhất hai lần.**

*Lời giải câu 10: INNER JOIN, WHERE rồi HAVING*
```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

Lời giải hay gặp viết `LEFT JOIN` rồi lọc `WHERE b.type = ...`. Điều kiện trên bảng bên phải biến LEFT JOIN thành INNER JOIN, nên viết thẳng INNER JOIN cho rõ ý.

`HAVING alias >= 2` chỉ chạy trên MySQL; viết `HAVING COUNT(*) >= 2` thì chạy mọi nơi.
::::

::::deep[Câu 11–15: quá hạn, non-sargable, LEFT JOIN theo ngày, đề mơ hồ]
**Câu 11. Sách đang được mượn chưa trả, ngày mượn và số ngày quá hạn.**

*Lời giải câu 11: return_date IS NULL và GREATEST*
```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Bẫy hay gặp: chỉ lọc `due_date < NOW()` mà không kiểm tra **chưa trả**, nên sách đã trả từ lâu vẫn hiện là "quá hạn". `GREATEST(..., 0)` để sách chưa đến hạn có số ngày quá hạn bằng 0 thay vì số âm.

**Câu 12. Sách chưa trả và quá hạn hơn 7 ngày, kèm nhà xuất bản.**

*Lời giải câu 12: so due_date với một hằng số*
```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Bọc cột trong hàm khiến điều kiện non-sargable, không dùng được index]{level=mid}
Viết `due_date < (hằng số)` thay vì `DATEDIFF(NOW(), due_date) > 7` để MySQL dùng được index trên `due_date`. Bọc cột trong hàm là *non-sargable*: DB phải tính hàm trên từng dòng.
:::

**Câu 13. Hôm nay mỗi nhân viên lập bao nhiêu phiếu** (kể cả nhân viên chưa lập phiếu nào).

*Lời giải câu 13: điều kiện ngày nằm trong ON*
```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

:::pitfall[Điều kiện trên bảng bên phải đặt trong WHERE biến LEFT JOIN thành INNER JOIN]{level=mid}
Lọc bảng bên phải (ví dụ ngày lập phiếu) trong `WHERE` loại mất dòng bên trái không khớp (bên phải NULL), nên kết quả không bao giờ có số 0. Điều kiện đó phải nằm trong `ON`.

Dùng khoảng `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURDATE()` để dùng được index (và đúng cả khi `date_out` là DATETIME).
:::

**Câu 14. Sách của nhà xuất bản ở Hà Nội đã được mượn, kèm số lần mượn.**

*Lời giải câu 14: join ba bảng rồi GROUP BY*
```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**Câu 15. Sách của nhà xuất bản ở Hà Nội có giá thấp hơn giá trung bình.**

*Lời giải câu 15: đề mơ hồ về "giá trung bình"*
```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

Đề mơ hồ: "trung bình của tất cả sách" hay "trung bình của sách Hà Nội"? Mình theo nghĩa đen (tất cả sách). Nếu là trung bình của sách Hà Nội, subquery phải lọc thêm `city = 'Hanoi'`. Gặp chỗ mơ hồ như vậy trong công việc thì hỏi lại, đừng đoán.
::::

## Ghi nhớ

- [ ] Thứ tự logic: FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY; alias chưa có ở `WHERE`.
- [ ] Giữ dòng không khớp: điều kiện bảng bên phải nằm trong `ON`.
- [ ] `COUNT(*)` đếm dòng, `COUNT(col)` bỏ NULL, `COUNT(DISTINCT col)` đếm giá trị khác nhau.
- [ ] Không bọc cột trong hàm; viết thành khoảng và kiểm tra bằng `EXPLAIN`.
- [ ] "Đã từng có": `EXISTS` thay cho `JOIN ... DISTINCT`; "chưa từng": `NOT EXISTS` thay cho `NOT IN`.
- [ ] Top N và lớn nhất/nhỏ nhất: biết khi nào giữ đồng hạng (`RANK`), khi nào cần quy tắc phân hạng.
- [ ] Duyệt SQL do AI viết theo checklist mục 5, đòi dữ liệu mẫu có ca biên làm bằng chứng.

Tham khảo (kiểm tháng 11/2026): [MySQL 8.4: GROUP BY và ONLY_FULL_GROUP_BY](https://dev.mysql.com/doc/refman/8.4/en/group-by-handling.html), [MySQL 8.4: toán tử số học](https://dev.mysql.com/doc/refman/8.4/en/arithmetic-functions.html), [PostgreSQL: SELECT (GROUP BY, alias)](https://www.postgresql.org/docs/current/sql-select.html), [PostgreSQL: NOT IN và NULL](https://www.postgresql.org/docs/current/functions-subquery.html), [PostgreSQL: toán tử số học](https://www.postgresql.org/docs/current/functions-math.html).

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
