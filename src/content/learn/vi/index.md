---
title: Index
goal: Hiểu vì sao có index thì tìm nhanh, đọc được EXPLAIN, và biết index lấy đi của bạn cái gì.
minutes: 17
---

Lan nhắn: "An ơi, khoản chuyển mã CK 77777 là khoản gì vậy?" Với 14 khoản chi, câu `SELECT` nào cũng xong ngay. Nhưng giả sử sổ dùng chung đã có hơn 100.000 dòng, PostgreSQL tìm đúng một dòng trong đó bằng cách nào?

## Xem cách PostgreSQL tìm dòng bằng EXPLAIN, rồi tạo index

Tạo dữ liệu giả để thử. `generate_series(1, 100000)` sinh ra các số từ 1 tới 100.000, `||` nối chữ như dấu `+` trong Java, và `INSERT` lần này lấy dòng từ một câu `SELECT` thay cho `VALUES`:

```sql run
INSERT INTO expense (category_id, spent_on, note, amount)
SELECT 1, '2026-12-23', 'CK ' || n, 10000 + n
FROM generate_series(1, 100000) AS n;

ANALYZE expense;
```

```output
INSERT 0 100000
ANALYZE
```

`ANALYZE` cập nhật số liệu về bảng, như số dòng. Bình thường PostgreSQL tự làm việc này.

Đặt `EXPLAIN` trước một câu SQL để xem kế hoạch truy vấn (query plan), tức là các bước PostgreSQL dùng để tìm dữ liệu. `ANALYZE` trong ngoặc bảo nó chạy thật và đếm số dòng, bốn mục còn lại ẩn phần chưa cần xem:

```sql run
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT note, amount FROM expense WHERE note = 'CK 77777';
```

```output
                   QUERY PLAN
------------------------------------------------
 Seq Scan on expense (actual rows=1.00 loops=1)
   Filter: (note = 'CK 77777'::text)
   Rows Removed by Filter: 100013
```

`Seq Scan` là đọc cả bảng từ đầu tới cuối. PostgreSQL đọc rồi bỏ 100.013 dòng để lấy đúng một dòng (`rows=1.00`). Chữ `::text` chỉ ghi rõ giá trị đó là kiểu chữ.

PostgreSQL phải đọc hết vì không biết dòng đó nằm ở đâu. Index giải quyết việc này: nó là cấu trúc lưu riêng ngoài bảng, giữ các giá trị của một cột theo thứ tự, kèm vị trí của từng dòng. Nó giống phần tra từ ở cuối sách: từ xếp theo bảng chữ cái, bên cạnh là số trang. Tạo index cho cột `note` rồi chạy lại đúng câu cũ:

```sql run
CREATE INDEX expense_note_idx ON expense (note);

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT note, amount FROM expense WHERE note = 'CK 77777';
```

```output
CREATE INDEX
                               QUERY PLAN
-------------------------------------------------------------------------
 Index Scan using expense_note_idx on expense (actual rows=1.00 loops=1)
   Index Cond: (note = 'CK 77777'::text)
   Index Searches: 1
```

`Index Scan` tìm giá trị trong index rồi đọc đúng dòng mà index chỉ tới. PostgreSQL lưu và đọc dữ liệu theo từng trang (page) 8 KB. Với hai câu trên, `Seq Scan` đọc 834 trang, `Index Scan` đọc 4 trang.

## Index B-tree tìm một dòng qua vài trang

Index mặc định của PostgreSQL có dạng cây, tên là B-tree. Mỗi nút là một trang chứa nhiều giá trị đã xếp thứ tự, trên cùng là trang gốc, dưới cùng là các trang lá:

```mermaid
flowchart TD
    G["Trang gốc: CK 77777 thuộc nhánh nào?"] --> M["Trang giữa: thuộc trang lá nào?"]
    G -.-> X["Nhánh khác: bỏ qua"]
    M --> L["Trang lá: thấy CK 77777 và vị trí của dòng"]
    M -.-> Y["Vài trăm trang lá khác: bỏ qua"]
    L --> T["Mở đúng trang đó của bảng, lấy dòng"]
```

PostgreSQL mở trang gốc, so sánh vài lần là biết đi xuống nhánh nào, bỏ qua các nhánh khác. Một trang giữa dẫn tới vài trăm trang con nên cây có rất ít tầng. Ở đây nó đọc ba trang index rồi một trang của bảng, tổng cộng 4 trang. Bảng lớn gấp trăm lần thường cũng chỉ thêm nhiều nhất một tầng.

B-tree giữ các giá trị theo thứ tự, còn `HashMap` thì không. Vì vậy index B-tree tìm được cả một khoảng như `amount >= 100000`, và nhiều khi giúp `ORDER BY` không phải sắp xếp lại.

## Khi PostgreSQL không dùng index, và chi phí của index

Có lúc bạn tạo index xong mà `EXPLAIN` vẫn ra `Seq Scan`. Lý do thứ nhất là bảng quá nhỏ. `category.id` là khoá chính nên có index sẵn:

```sql run
ANALYZE category;

EXPLAIN (COSTS OFF)
SELECT name FROM category WHERE id = 3;
```

```output
ANALYZE
      QUERY PLAN
----------------------
 Seq Scan on category
   Filter: (id = 3)
```

Năm nhóm nằm gọn trong một trang. Dùng index thì phải đọc thêm trang của index rồi vẫn đọc trang đó, nên đọc thẳng cả bảng là hợp lý.

Lý do thứ hai là cách viết điều kiện `WHERE`:

```sql run
EXPLAIN (COSTS OFF)
SELECT note, amount FROM expense WHERE lower(note) = 'ck 77777';
```

```output
                 QUERY PLAN
--------------------------------------------
 Seq Scan on expense
   Filter: (lower(note) = 'ck 77777'::text)
```

`lower(note)` là chữ đã đổi sang chữ thường, còn index lại xếp theo `note`, nên không dùng để tìm được. `LIKE '%777'` cũng không tìm nhanh bằng index này được: giá trị trong index xếp theo các ký tự đầu, mà điều kiện chỉ cho biết các ký tự cuối. Nếu hay tìm theo chữ thường thì tạo index cho cả biểu thức: `CREATE INDEX ON expense (lower(note))`.

Không nên tạo index cho mọi cột, vì index phải được cập nhật khi bảng thay đổi: bảng có năm index thì thêm một khoản chi là ghi sáu nơi. Index cũng tốn chỗ, riêng index `note` đã chiếm 376 trang, gần nửa bảng. Hãy bắt đầu từ câu truy vấn đang chậm, xem `EXPLAIN` của nó, rồi tạo index cho cột nằm trong điều kiện lọc.

`PRIMARY KEY` và `UNIQUE` tự có index. Khoá ngoại như `category_id` thì không, bạn thường phải tự thêm.

## Tự làm

1. Mở một bài bất kỳ ở [Luyện SQL](https://steelreed.com/practice/sql/). Mỗi lần chạy là một database mới, nên viết bước 2 và 3 trong cùng một đoạn rồi mới bấm Chạy.
2. Tạo bảng `transfer` có `id` tự phát và cột `code` kiểu `text`, rồi thêm 20.000 dòng bằng `generate_series`.
3. Viết tiếp `ANALYZE transfer;` và `EXPLAIN (COSTS OFF)` cho một câu tìm theo `code`.
4. Thêm `CREATE INDEX` vào trước câu `EXPLAIN`, rồi chạy lại cả đoạn.

Bạn đã đúng khi lần đầu thấy `Seq Scan`, lần sau thấy tên index của bạn.

## Tự kiểm tra

::::deep[Vì sao index làm `INSERT` chậm đi?]
Ngoài việc ghi dòng vào bảng, PostgreSQL còn phải chèn giá trị vào đúng chỗ trong từng index. Càng nhiều index, mỗi lần ghi càng nhiều việc.
::::

::::deep[Bạn vừa tạo index mà `EXPLAIN` vẫn ra `Seq Scan`. Có phải index hỏng không?]
Chưa chắc. Bảng có thể quá nhỏ, câu lấy quá nhiều dòng, hoặc cột bị bọc trong hàm.
::::

::::deep[Index trên cột đúng/sai `active`, trong đó 95% dòng là đúng, có giúp tìm các dòng đúng không?]
Gần như không. Câu đó lấy gần hết bảng, nên đọc thẳng cả bảng nhanh hơn đọc qua lại giữa index và bảng. Index có ích khi điều kiện loại được phần lớn dòng.
::::

## Khi phỏng vấn hỏi

:::interview[Index giúp truy vấn nhanh hơn bằng cách nào?]{level=junior}
**Index giữ giá trị của cột theo thứ tự trong một cây B-tree, nên database chỉ đọc vài trang là tới dòng cần tìm, không phải đọc cả bảng.**

Đổi lại, mỗi lần ghi phải cập nhật thêm index và tốn chỗ trên đĩa. Database chỉ dùng index khi ước tính rằng cách đó tốn ít công hơn đọc cả bảng, nên hãy kiểm tra bằng `EXPLAIN`.
:::
