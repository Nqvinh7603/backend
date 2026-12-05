---
title: "Database: bài tập thư viện, sửa đề và duyệt schema trước khi truy vấn"
description: "Bài tập thư viện theo thứ tự làm thật: sửa đề, biến quy tắc nghiệp vụ thành constraint, giả lập partial unique index trên MySQL, trả sách idempotent, duyệt schema và SQL do AI viết."
date: 2026-11-17
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [schema-design, partial-unique-index, check-constraint, sargable, semi-join]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · **4. Bài tập thư viện** · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart LR
  R["Đề: một cuốn<br/>một người mượn"] --> W["UNIQUE(book_id)<br/>không mượn lại được"]
  R --> J["kiểm tra ở Java<br/>lọt race 40 ms"]
  R --> P["tối đa một phiếu mở<br/>ràng buộc trong DB"]
```

- Trước khi truy vấn, kiểm tra schema trả lời được câu hỏi nghiệp vụ: đề thiếu `returned_at`.
- "Một cuốn một người mượn" là tối đa **một phiếu đang mở**, không phải `UNIQUE(book_id)`.
- MySQL không có partial index: generated column (NULL khi đã trả) + `UNIQUE`.
- Constraint trong DB chặn race mà check-then-insert ở Java để lọt; trả sách là một compare-and-set.
- AI viết truy vấn trong một phút; bạn sửa đề, duyệt schema, bắt bẫy NULL, số 0 và ngày giờ.

**Đọc tiếp nếu:** bạn sắp biến đề nghiệp vụ thành schema, hoặc duyệt schema và SQL do AI sinh.
:::

::::sheet
### Sửa đề trước khi code
Thư viện có thành viên, nhân viên, NXB, sách và **phiếu mượn**. Trước khi code, kiểm tra mô hình có trả lời được câu hỏi nghiệp vụ không.

- Đề thiếu ngày trả: thêm `returned_at` (NULL là chưa trả)
- Ngày mượn, hạn trả phải `NOT NULL`
- Thiếu `CHECK (penalty >= 0)` dù đề yêu cầu
- Đề mơ hồ ("xoá", "không trễ hạn") thì hỏi lại

### Một cuốn, một phiếu đang mở
"Một cuốn chỉ một người mượn" nghĩa là tối đa **một phiếu đang mở**, không phải mượn cả đời một lần. Cần **partial unique index**: unique chỉ áp lên dòng thoả điều kiện.

| Cách | Kết quả |
| --- | --- |
| `UNIQUE(book_id)` | Sai: mỗi cuốn chỉ mượn được một lần |
| MySQL | Generated column NULL khi đã trả + `UNIQUE` |
| PostgreSQL | `UNIQUE ... WHERE returned_at IS NULL` |

### Constraint chặn race condition
Hai thủ thư cùng bấm "cho mượn": **check-then-insert** trong Java để lọt, còn unique index trong DB thì không, dù dữ liệu ghi từ đâu.

```mermaid
flowchart TD
  A["Thủ thư 1: cho mượn B0001"] --> C["INSERT loan"]
  B["Thủ thư 2: cho mượn B0001"] --> C
  C --> D{"uq_loan_one_open_per_book"}
  D -->|"lượt đầu"| E["Ghi thành công"]
  D -->|"lượt sau"| F["ERROR 1062 Duplicate entry"]
```

### Bẫy khi viết truy vấn
Phần lớn 30 câu chỉ luyện SELECT, JOIN, GROUP BY. Cái đáng nhớ là vài bẫy về **NULL**, đếm số 0, index và ngày giờ.

| Bẫy | Cách đúng |
| --- | --- |
| Đếm mất dòng số 0 | `LEFT JOIN` + `COUNT(cột bảng phải)` |
| `JOIN` nhân dòng | Lọc "có ít nhất một" bằng `EXISTS` |
| `DATEDIFF(cột)` bỏ qua index | So cột trơn với hằng số |
| `DATE(date_out) = CURRENT_DATE` | Khoảng nửa mở, để ý timezone |

### Trả sách bấm hai lần vô hại
Đọc lên Java rồi lưu thì hai lần bấm ghi đè nhau. Một câu **compare-and-set** chỉ ghi khi phiếu còn mở: lần đầu 1 dòng, lần sau 0 dòng.

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty = GREATEST(
      DATEDIFF(NOW(), due_date), 0) * 0.500
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

### Ghi nhớ
- Constraint trong DB vẫn cần dù đã validate ở Java.
- Quá hạn luôn kèm `returned_at IS NULL`.
- Lọc trước khi gom ở `WHERE`, ngưỡng sau khi gom ở `HAVING`.
- Khoá tự nhiên hay đổi: dùng `BIGINT` + `UNIQUE (card_no)`.
### Điểm phỏng vấn
- Vì sao `UNIQUE(book_id)` sai? → Chặn mượn lại sau khi đã trả.
- Validate Java rồi, cần constraint DB? → Có, check-then-insert lọt race condition.
- Làm trả sách idempotent? → `UPDATE ... WHERE returned_at IS NULL`, kiểm tra số dòng.
### Lỗi thường gặp
- `DELETE` sách có lịch sử mượn: lỗi FK, nên soft delete.
- `ORDER BY price LIMIT 1` bỏ sót sách đồng giá.
- Bọc cột trong hàm làm điều kiện không dùng được index.
::::

## 1. Vấn đề

Đề ghi "một cuốn chỉ một người mượn". Schema đầu đặt `UNIQUE(book_id)`: test xanh, nhưng tuần thứ hai không cuốn nào mượn lại được. Bản sửa chuyển sang kiểm tra ở Java; hai thủ thư bấm cách nhau 40 ms, cuốn B0001 nằm trong 2 phiếu đang mở.

## 2. Ý chính

Đề nói theo thời gian ("tại một thời điểm"), còn constraint đơn giản áp lên mọi dòng mãi mãi. Một cuốn có nhiều phiếu theo thời gian (**1-n**), mỗi lúc chỉ một phiếu mở. Dịch từng câu của đề thành một câu hỏi schema phải trả lời và một constraint database giữ; câu nào không dịch được thì hỏi lại.

| Chỗ có vấn đề trong đề | Cách sửa |
| --- | --- |
| Hỏi "sách chưa trả" mà không có cột ngày trả | `returned_at DATETIME NULL` (NULL = chưa trả) |
| `UNIQUE(book_id)` | tối đa một phiếu **đang mở** mỗi cuốn |
| "Book 1-1 Book_Invoice" | Book 1-n Loan |
| Ngày mượn, hạn trả để NULL, tiền phạt không chặn số âm | `NOT NULL`, `CHECK (penalty >= 0)`, `CHECK (date_out < due_date)` |

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `NOT NULL`, `CHECK` | bắt buộc, miền giá trị cố định | danh sách hay đổi: bảng tra cứu + FK |
| `UNIQUE` thường | duy nhất mãi mãi (mã thẻ) | duy nhất "tại một thời điểm" |
| Partial unique | tối đa một phiếu mở mỗi cuốn | quy tắc trải nhiều bảng |
| Kiểm tra ở ứng dụng | báo lỗi sớm, dễ hiểu | là lớp bảo vệ duy nhất |

## 3. Trong SQL

```sql
-- MySQL: cột sinh ra chỉ có giá trị khi phiếu còn mở
CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  book_id      VARCHAR(5) NOT NULL,
  date_out     DATETIME   NOT NULL,
  due_date     DATETIME   NOT NULL,
  returned_at  DATETIME   NULL,
  penalty      DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (penalty >= 0),
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date)
);
-- PostgreSQL: CREATE UNIQUE INDEX ON loan (book_id) WHERE returned_at IS NULL;

-- Trả sách: compare-and-set, chạy lại lần hai sửa 0 dòng
UPDATE loan SET returned_at = NOW(),
       penalty = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.5
WHERE invoice_no = ? AND returned_at IS NULL;
```

Spring báo lỗi 1062 bằng `DuplicateKeyException`; bắt nó để trả "sách đang được mượn" thay vì 500. Lệnh trả sách thì kiểm số dòng `executeUpdate()` trả về. Go, Node.js, C# dùng cùng DDL và cùng kiểu bắt lỗi unique.

::::deep[Bẫy hay gặp khi viết truy vấn thư viện]
- **Quá hạn**: luôn kèm `returned_at IS NULL`, không thì sách đã trả từ lâu vẫn bị tính.
- **"Mỗi thành viên kèm số lần mượn"**: `LEFT JOIN` + `COUNT(l.invoice_no)` để thành viên chưa mượn ra 0.
- **Ngày giờ**: so cột trơn với khoảng nửa mở (`date_out >= CURRENT_DATE AND date_out < CURRENT_DATE + INTERVAL 1 DAY`), mốc "hôm nay" theo timezone nghiệp vụ.
- **Xoá**: foreign key mặc định `RESTRICT` cho sách và thành viên có lịch sử; cần giữ lịch sử thì soft delete.
- **Natural key** (mã sách in trên nhãn) dễ đổi theo nghiệp vụ; dùng surrogate key làm primary key, mã sách là `UNIQUE`.
::::

## 4. Làm việc với AI

**Giao cho AI:** DDL từ ERD đã chốt, bản nháp truy vấn, dữ liệu mẫu theo `NOW()` đủ ca: trả đúng hạn, trả trễ, quá hạn, mượn hôm nay, chưa từng mượn.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi câu hỏi nghiệp vụ trong đề có cột để trả lời.
- [ ] Quy tắc "tại một thời điểm" là partial unique, không phải `UNIQUE` thường.
- [ ] Ngày mượn, hạn trả `NOT NULL`; tiền phạt có `CHECK (penalty >= 0)`.
- [ ] Mọi điều kiện quá hạn kèm `returned_at IS NULL`.
- [ ] Lệnh trả sách có `AND returned_at IS NULL` và kiểm tra số dòng.

## 5. Bài tập

### Bài 1: Duyệt bảng `loan` AI viết

AI ghi "đã chặn hai người mượn cùng một cuốn bằng constraint DB". Tìm lỗi, nêu test chứng minh, sửa.

```sql
CREATE TABLE loan (
  invoice_no  INT AUTO_INCREMENT PRIMARY KEY,
  card_no     VARCHAR(5) NOT NULL,
  book_id     VARCHAR(5) NOT NULL UNIQUE,
  date_out    DATETIME,
  due_date    DATETIME,
  returned_at DATETIME NULL,
  penalty     DECIMAL(10,3) DEFAULT 0
);
```

::::deep[Lời giải Bài 1]
- **`book_id ... UNIQUE`** chặn đúng ca hai người cùng mượn, nhưng chặn luôn mọi lần mượn lại. Test: mượn B0001, trả, mượn lại; lần hai báo lỗi 1062. Sửa: `open_book_id` + `UNIQUE` (MySQL) hoặc partial unique index (PostgreSQL).
- `date_out`, `due_date` cho NULL: phiếu không có hạn trả thì không bao giờ quá hạn. Thêm `NOT NULL` và `CHECK (date_out < due_date)`.
- `penalty` thiếu `NOT NULL` và `CHECK (penalty >= 0)`.
- Thiếu foreign key tới `member`, `book`, và cột nhân viên lập phiếu.
::::

### Bài 2: Đọc sự cố trả sách

M0002 khiếu nại: phiếu 1003 trả đúng hạn tuần trước, giờ bị phạt 3.0 và ngày trả là hôm nay. Log có hai lệnh "trả sách" cho phiếu 1003, lệnh sau do job xử lý lại hàng đợi sau 6 ngày. Code đọc phiếu lên Java, set `returnedAt`, `penalty`, rồi lưu. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** lệnh trả sách không idempotent. Read-modify-write ở Java không kiểm phiếu đã đóng, nên lần xử lý lại ghi đè ngày trả thật và tính phạt 6 ngày × 0.5 = 3.0.
- **15 phút:** sửa tay phiếu 1003 theo log lần đầu, tạm dừng job xử lý lại, tìm các phiếu khác bị ghi đè cùng kiểu.
- **Sửa gốc:** một `UPDATE ... WHERE invoice_no = ? AND returned_at IS NULL` như mục 3; lần sau sửa 0 dòng, ứng dụng báo "phiếu đã được trả".
::::

## Tóm tắt

- Kiểm schema trả lời được mọi câu hỏi nghiệp vụ trước khi viết truy vấn.
- "Một lúc chỉ một" là partial unique, không phải `UNIQUE` thường.
- MySQL giả lập partial unique bằng generated column + `UNIQUE`.
- Constraint trong DB chặn race; kiểm tra ở ứng dụng chỉ để báo lỗi sớm.
- Trả sách là compare-and-set: chạy lại lần hai không đổi gì.

Đọc thêm: [Index và hiệu năng truy vấn](/posts/database-phan-3).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| generated column | /ˈdʒenəreɪtɪd ˈkɒləm/ | cột sinh tự động | "I used a generated column to emulate a partial unique index in MySQL." |
| sargable | /ˈsɑːɡəbl/ | điều kiện dùng được index | "Wrapping the column in DATE() makes the predicate non-sargable." |
| semi-join | /ˈsemi dʒɔɪn/ | phép nửa kết nối (EXISTS) | "EXISTS acts as a semi-join, so it doesn't duplicate rows." |
| ambiguous requirement | /æmˈbɪɡjuəs rɪˈkwaɪəmənt/ | yêu cầu mơ hồ | "The requirement was ambiguous, so I confirmed whether 'delete' meant hard or soft delete." |
| partial index | /ˈpɑːʃl ˈɪndeks/ | index chỉ chứa các dòng thoả một điều kiện | "A partial unique index on open loans enforces one active loan per book." |
| surrogate key | /ˈsʌrəɡət kiː/ | khoá thay thế, không mang nghĩa nghiệp vụ | "I'd use a surrogate key and keep the card number as a unique business key." |
| natural key | /ˈnætʃrəl kiː/ | khoá tự nhiên lấy từ dữ liệu nghiệp vụ | "Natural keys are risky when the business can change them." |
| half-open interval | /hɑːf ˈəʊpən ˈɪntəvl/ | khoảng nửa mở [a, b) | "I filter by a half-open interval so the index on date_out can be used." |
| overdue | /ˌəʊvəˈdjuː/ | quá hạn | "An overdue loan is one that's still open after its due date." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | gọi nhiều lần cho cùng kết quả | "Guarding the update with returned_at IS NULL makes the return idempotent." |
| race condition | /reɪs kənˈdɪʃn/ | lỗi do hai thao tác đồng thời chen nhau | "A check-then-insert in the service layer has a race condition." |
| soft delete | /sɒft dɪˈliːt/ | đánh dấu đã xoá thay vì xoá thật | "For a library I'd soft delete books to keep the loan history." |
