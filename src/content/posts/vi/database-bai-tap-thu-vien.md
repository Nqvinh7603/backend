---
title: "Database: bài tập thư viện, sửa đề và duyệt schema trước khi truy vấn"
description: "Đề bài thư viện hỏi sách nào chưa trả mà schema lại không có ngày trả. Sửa đề trước khi code, rồi biến câu \"một cuốn chỉ một người mượn\" thành ràng buộc trong database mà tuần sau vẫn cho mượn lại được."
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
Đọc từng câu của đề và hỏi hai điều: cột nào trả lời được nó, và database giữ nó bằng gì. "Một cuốn chỉ một người mượn" nghĩa là mỗi cuốn có tối đa một phiếu đang mở, nên `UNIQUE(book_id)` là sai, còn kiểm tra bằng Java thì lọt khi hai người bấm cùng lúc. MySQL làm được điều này bằng một cột sinh ra kèm `UNIQUE`.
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

> Thư viện cho thành viên mượn sách. Mỗi cuốn chỉ một người mượn. Quá hạn thì phạt theo ngày. In danh sách sách chưa trả.

Đề thực hành nào cũng na ná vậy, kèm một sơ đồ bảng có sẵn. Việc dễ làm nhất là đưa cả cho AI, và một phút sau có đủ DDL cùng ba mươi câu truy vấn. Trước khi làm thế, lấy bút gạch từng câu của đề.

## Câu cuối của đề không trả lời được

"Danh sách sách chưa trả". Bảng phiếu mượn trong sơ đồ có ngày mượn, hạn trả, tiền phạt, và không có ngày trả. Truy vấn viết khéo tới đâu cũng chịu. Thêm `returned_at`, để NULL khi chưa trả.

Đi tiếp thì ra vài chỗ nữa. Hạn trả đang cho phép NULL, mà phiếu không có hạn thì không bao giờ quá hạn, nên cả hai ngày phải `NOT NULL`. Tiền phạt có thể âm, thêm `CHECK (penalty >= 0)`. Sơ đồ vẽ sách và phiếu mượn là 1-1, trong khi một cuốn được mượn nhiều lần qua các năm. Còn "xoá sách" thì xoá hẳn hay chỉ ẩn đi? Sách đã có người mượn mà xoá hẳn là mất lịch sử. Câu này phải hỏi lại người ra đề.

## UNIQUE chạy đúng một tuần

"Mỗi cuốn chỉ một người mượn" nghe như `UNIQUE(book_id)` trên bảng phiếu mượn. Test xanh: người thứ hai mượn cùng cuốn bị từ chối. Sang tuần thứ hai, sách được trả về và không cuốn nào mượn lại được nữa.

Đề nói về một thời điểm, còn `UNIQUE` tính mọi dòng từ trước tới nay. Test thiếu mất một bước: mượn, trả, rồi mượn lại.

Bản sửa bỏ `UNIQUE`, chuyển sang kiểm tra trong Java: tìm xem cuốn này có phiếu nào đang mở không, không có thì thêm phiếu. Một buổi chiều hai thủ thư bấm "cho mượn" cách nhau 40 ms. Cả hai cùng tìm, cùng không thấy, và cuốn B0001 nằm trong hai phiếu đang mở.

```mermaid
flowchart LR
  R["Đề: một cuốn<br/>một người mượn"] --> W["UNIQUE(book_id)<br/>không mượn lại được"]
  R --> J["kiểm tra ở Java<br/>lọt race 40 ms"]
  R --> P["tối đa một phiếu mở<br/>ràng buộc trong DB"]
```

## Chỉ tính những phiếu đang mở

Cần một ràng buộc nằm trong database, nhưng chỉ áp cho phiếu chưa trả. PostgreSQL có sẵn, gọi là partial unique index, viết một dòng. MySQL không có, nên phải đi vòng:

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
```

Phiếu đang mở thì `open_book_id` bằng mã sách, trả rồi thì thành NULL. `UNIQUE` cho phép bao nhiêu NULL cũng được, nên lịch sử cứ dài ra, còn phiếu mở thì chỉ có một.

Hai thủ thư bấm cùng lúc, giờ người sau nhận lỗi 1062. Spring đổi nó thành `DuplicateKeyException`, bắt lấy và trả lời "sách đang được mượn", đừng để thành lỗi 500. Phần kiểm tra trong Java vẫn giữ được, để báo sớm cho người dùng, nhưng nó không còn là chỗ dựa duy nhất.

Bảng thật còn cần khoá ngoại tới sách, thành viên và nhân viên lập phiếu. Mã sách in trên nhãn có ngày sẽ đổi, nên ở hệ thống thật mình dùng id riêng làm khoá chính và để mã sách là một cột `UNIQUE`.

## Tới lúc viết truy vấn

Schema đúng rồi thì truy vấn thường ngắn. Ba chỗ mình luôn xem lại, dù ai viết. Câu nào hỏi quá hạn cũng phải kèm `returned_at IS NULL`, kẻo sách trả từ năm ngoái vẫn bị tính. "Mỗi thành viên kèm số lần mượn" phải ra số 0 cho người chưa mượn, tức là `LEFT JOIN` và đếm cột của bảng phiếu. "Phiếu hôm nay" thì so `date_out` với khoảng từ đầu ngày tới đầu ngày mai, theo giờ Việt Nam. Vì sao thì có ở [bài JOIN và GROUP BY](https://steelreed.com/posts/bai-tap-sql-join-group-by/).

Dữ liệu thử nên có đủ năm người: trả đúng hạn, trả trễ, đang quá hạn, mới mượn hôm nay, và chưa mượn bao giờ.

## Bài tập

### Bài 1: Trả sách hai lần

Thành viên M0002 khiếu nại: phiếu 1003 trả đúng ngày đến hạn, tuần trước, mà giờ bị phạt 3.0 và ngày trả ghi hôm nay. Log có hai lệnh "trả sách" cho phiếu này, lệnh sau tới từ job xử lý lại hàng đợi, 6 ngày sau lệnh đầu. Code đọc phiếu lên Java, đặt `returnedAt` và `penalty` (0.5 mỗi ngày trễ), rồi lưu. Chuyện gì đã xảy ra, bạn làm gì ngay, và sửa code thế nào?

::::deep[Lời giải Bài 1]
Lệnh thứ hai đọc phiếu lên, không hỏi nó đã đóng chưa, rồi ghi đè ngày trả thật bằng hôm nay. Trễ 6 ngày, mỗi ngày 0.5, thành 3.0.

Làm ngay: dừng job xử lý lại, sửa phiếu 1003 theo dòng log đầu, rồi tìm các phiếu khác cũng có hai lệnh trả.

Sửa code bằng một câu chỉ chạm vào phiếu còn mở:

```sql
UPDATE loan SET returned_at = NOW(),
       penalty = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.5
WHERE invoice_no = ? AND returned_at IS NULL;
```

Lần đầu sửa 1 dòng, lần sau 0 dòng và ứng dụng trả lời "phiếu này đã trả rồi". Gọi bao nhiêu lần kết quả cũng như một lần, tính chất này gọi là idempotent. Test cho nó rất ngắn: gọi trả sách hai lần, ngày trả và tiền phạt không đổi sau lần thứ hai.
::::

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
