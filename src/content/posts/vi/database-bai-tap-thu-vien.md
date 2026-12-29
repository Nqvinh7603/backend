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
### Kiểm tra schema thư viện trước khi code
Trước khi code, xem các bảng có đủ cột để trả lời từng câu của đề không.

- Đề thiếu ngày trả, thêm `returned_at` và để NULL khi chưa trả
- Ngày mượn và hạn trả phải `NOT NULL`
- Tiền phạt không được âm, thêm `CHECK (penalty >= 0)`
- Đề không nói "xoá sách" là xoá hẳn hay ẩn đi thì hỏi lại

### Partial unique index cho phiếu đang mở
Mỗi cuốn chỉ được có tối đa một phiếu chưa trả. **Partial unique index** làm được điều này vì chỉ kiểm trùng trên các dòng thoả điều kiện.

| Cách | Kết quả |
| --- | --- |
| `UNIQUE(book_id)` | Sai, vì mỗi cuốn chỉ mượn được một lần |
| MySQL | Generated column thành NULL khi đã trả, kèm `UNIQUE` |
| PostgreSQL | `UNIQUE ... WHERE returned_at IS NULL` |

### Unique index chặn hai người cho mượn cùng lúc
Hai thủ thư cùng bấm "cho mượn" thì kiểm tra bằng Java để lọt cả hai, đây là **race condition**. Unique index trong database chặn được lượt thứ hai.

```mermaid
flowchart TD
  A["Thủ thư 1: cho mượn B0001"] --> C["INSERT loan"]
  B["Thủ thư 2: cho mượn B0001"] --> C
  C --> D{"uq_loan_one_open_per_book"}
  D -->|"lượt đầu"| E["Ghi thành công"]
  D -->|"lượt sau"| F["ERROR 1062 Duplicate entry"]
```

### Lỗi thường gặp khi truy vấn phiếu mượn
Khi viết truy vấn, cần để ý NULL, số đếm bằng 0, index và ngày giờ.

| Lỗi | Cách viết đúng |
| --- | --- |
| Mất người có số lần mượn bằng 0 | `LEFT JOIN` + `COUNT(cột bảng phải)` |
| `JOIN` làm lặp dòng | Lọc "có ít nhất một" bằng `EXISTS` |
| `DATEDIFF(cột)` không dùng được index | So thẳng cột với một giá trị tính sẵn |
| `DATE(date_out) = CURRENT_DATE` | So từ đầu hôm nay tới trước đầu ngày mai, theo giờ Việt Nam |

### Trả sách idempotent bằng UPDATE có điều kiện
Câu UPDATE chỉ ghi khi phiếu còn mở, nên gọi nhiều lần vẫn ra một kết quả. Tính chất này gọi là **idempotent**.

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty = GREATEST(
      DATEDIFF(NOW(), due_date), 0) * 0.500
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

### Ghi nhớ
- Đã kiểm tra ở Java vẫn cần ràng buộc trong database.
- Truy vấn phiếu quá hạn luôn kèm `returned_at IS NULL`.
- `WHERE` lọc dòng trước khi gom nhóm, `HAVING` lọc nhóm sau khi gom.
- Số thẻ có thể đổi, nên khoá chính dùng `BIGINT` và số thẻ để `UNIQUE (card_no)`.
### Điểm phỏng vấn
- Vì sao `UNIQUE(book_id)` sai? → Sách đã trả cũng không cho mượn lại được.
- Đã kiểm tra ở Java, sao còn cần ràng buộc? → Hai request cùng lúc đều qua được bước kiểm tra.
- Làm trả sách idempotent thế nào? → Dùng `UPDATE ... WHERE returned_at IS NULL` rồi kiểm số dòng.
### Lỗi thường gặp
- `DELETE` sách đã có phiếu mượn thì gặp lỗi khoá ngoại, nên dùng soft delete.
- `ORDER BY price LIMIT 1` bỏ sót các sách cùng giá.
- Bọc cột trong hàm ở `WHERE` nên không dùng được index.
::::

> Thư viện cho thành viên mượn sách. Mỗi cuốn chỉ một người mượn. Quá hạn thì phạt theo ngày. In danh sách sách chưa trả.

Đề thực hành nào cũng na ná vậy, kèm một sơ đồ bảng có sẵn. Nhiều người đưa cả đề cho AI, và một phút sau có đủ DDL cùng ba mươi câu truy vấn. Trước khi làm thế, hãy đọc kỹ từng câu của đề và đối chiếu với sơ đồ.

## Schema thiếu ngày trả nên không biết sách nào chưa trả

Câu cuối của đề yêu cầu in danh sách sách chưa trả. Bảng phiếu mượn trong sơ đồ có ngày mượn, hạn trả, tiền phạt, và không có ngày trả. Với các cột đó, không câu truy vấn nào trả lời được. Thêm `returned_at`, để NULL khi chưa trả.

Đọc tiếp thì thấy thêm vài chỗ cần sửa. Hạn trả đang cho phép NULL, mà phiếu không có hạn thì không bao giờ quá hạn, nên cả hai ngày phải `NOT NULL`. Tiền phạt có thể âm, thêm `CHECK (penalty >= 0)`. Sơ đồ vẽ sách và phiếu mượn là 1-1, trong khi một cuốn được mượn nhiều lần qua các năm. Yêu cầu "xoá sách" cũng chưa rõ là xoá hẳn hay chỉ ẩn đi. Sách đã có người mượn mà xoá hẳn là mất lịch sử. Câu này phải hỏi lại người ra đề.

## UNIQUE(book_id) và kiểm tra bằng Java đều chưa đúng

"Mỗi cuốn chỉ một người mượn" dễ làm người ta đặt `UNIQUE(book_id)` trên bảng phiếu mượn. Test vẫn xanh: người thứ hai mượn cùng cuốn bị từ chối. Sang tuần thứ hai, sách được trả về và không cuốn nào mượn lại được nữa.

Đề nói mỗi cuốn chỉ có một người mượn tại một thời điểm, còn `UNIQUE` tính mọi dòng từ trước tới nay. Test thiếu mất một bước: mượn, trả, rồi mượn lại.

Bản sửa bỏ `UNIQUE`, chuyển sang kiểm tra trong Java: tìm xem cuốn này có phiếu nào đang mở không, không có thì thêm phiếu. Một buổi chiều hai thủ thư bấm "cho mượn" cách nhau 40 ms. Cả hai cùng tìm, cùng không thấy, và cuốn B0001 nằm trong hai phiếu đang mở.

```mermaid
flowchart LR
  R["Đề: một cuốn<br/>một người mượn"] --> W["UNIQUE(book_id)<br/>không mượn lại được"]
  R --> J["kiểm tra ở Java<br/>lọt race 40 ms"]
  R --> P["tối đa một phiếu mở<br/>ràng buộc trong DB"]
```

## Partial unique index chỉ áp cho phiếu mượn đang mở

Cần một ràng buộc nằm trong database, nhưng chỉ áp cho phiếu chưa trả. PostgreSQL có sẵn, gọi là partial unique index, viết một dòng. MySQL không có, nên phải dùng một cột sinh ra (generated column):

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

Phiếu đang mở thì `open_book_id` bằng mã sách, trả rồi thì thành NULL. `UNIQUE` cho phép bao nhiêu NULL cũng được, nên một cuốn có bao nhiêu phiếu đã trả cũng được, còn phiếu đang mở thì chỉ có một.

Hai thủ thư bấm cùng lúc, giờ người sau nhận lỗi 1062. Spring đổi nó thành `DuplicateKeyException`, bạn bắt exception này và trả lời "sách đang được mượn" thay vì để thành lỗi 500. Phần kiểm tra trong Java vẫn giữ được, để báo sớm cho người dùng, còn việc chặn trùng là của ràng buộc trong database.

Bảng thật còn cần khoá ngoại tới sách, thành viên và nhân viên lập phiếu. Mã sách in trên nhãn có ngày sẽ đổi, nên ở hệ thống thật mình dùng id riêng làm khoá chính và để mã sách là một cột `UNIQUE`.

## Ba lỗi cần kiểm khi truy vấn phiếu mượn

Schema đúng rồi thì truy vấn thường ngắn. Có ba chỗ mình luôn xem lại, dù ai viết. Câu nào hỏi quá hạn cũng phải kèm `returned_at IS NULL`, nếu không thì sách trả từ năm ngoái vẫn bị tính. "Mỗi thành viên kèm số lần mượn" phải ra số 0 cho người chưa mượn, tức là `LEFT JOIN` và đếm cột của bảng phiếu. "Phiếu hôm nay" thì so `date_out` với khoảng từ đầu ngày tới đầu ngày mai, theo giờ Việt Nam. Lý do được giải thích ở [bài JOIN và GROUP BY](https://steelreed.com/posts/bai-tap-sql-join-group-by/).

Dữ liệu thử nên có đủ năm người: trả đúng hạn, trả trễ, đang quá hạn, mới mượn hôm nay, và chưa mượn bao giờ.

## Bài tập

### Bài 1: Lệnh trả sách chạy hai lần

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
