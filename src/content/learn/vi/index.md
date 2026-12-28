---
title: Index
goal: Hiểu vì sao có index thì tìm nhanh, đọc được EXPLAIN, và biết index lấy đi của bạn cái gì.
minutes: 17
---

Lan nhắn: "An ơi, khoản chuyển mã CK 77777 là khoản gì vậy?" Với 14 khoản chi, câu `SELECT` nào cũng xong ngay. Nhưng giả sử sổ dùng chung đã có hơn 100.000 dòng, máy tìm đúng một dòng trong đó bằng cách nào?

## Xem máy đi đường nào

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

`ANALYZE` cho PostgreSQL xem lại bảng giờ lớn cỡ nào, bình thường nó tự làm.

Đặt `EXPLAIN` trước một câu là hỏi máy đi đường nào. Chữ `ANALYZE` trong ngoặc bảo nó chạy thật và đếm, bốn mục còn lại giấu bớt phần chưa cần xem:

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

`Seq Scan` là đọc cả bảng từ đầu tới cuối. Máy xem rồi bỏ 100.013 dòng để lấy đúng một dòng (`rows=1.00`). Chữ `::text` chỉ ghi rõ giá trị đó là kiểu chữ.

Máy không biết dòng đó nằm đâu nên đành vậy. Sách dày thường có phần tra từ ở cuối: từ xếp theo bảng chữ cái, bên cạnh là số trang. Index là phần tra từ của một cột. Nó đứng riêng cạnh bảng, giữ các giá trị đã xếp thứ tự kèm vị trí của từng dòng. Tạo một cái cho cột `note` rồi hỏi lại y câu cũ:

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

`Index Scan`: tra index, rồi tới thẳng dòng cần tìm. Khi chạy thử hai câu này, cách đầu đọc 834 trang 8 KB, cách sau đọc 4 trang.

## Bốn trang đó là những trang nào

Index mặc định của PostgreSQL là một cái cây tên là B-tree. Mỗi nút là một trang 8 KB chứa nhiều giá trị đã xếp:

```mermaid
flowchart TD
    G["Trang gốc: CK 77777 thuộc nhánh nào?"] --> M["Trang giữa: thuộc trang lá nào?"]
    G -.-> X["Nhánh khác: bỏ qua"]
    M --> L["Trang lá: thấy CK 77777 và vị trí của dòng"]
    M -.-> Y["Vài trăm trang lá khác: bỏ qua"]
    L --> T["Mở đúng trang đó của bảng, lấy dòng"]
```

Máy mở trang gốc, so vài lần là biết đi xuống nhánh nào, các nhánh khác khỏi đọc. Một trang giữa dẫn tới vài trăm trang con nên cây rất thấp: ba trang index là tới lá, thêm một trang của bảng là có dòng cần tìm. Bảng lớn gấp trăm lần thường cũng chỉ thêm nhiều nhất một tầng.

Cây này giữ thứ tự, điều mà `HashMap` không làm. Vì vậy nó tìm được cả một khoảng như `amount >= 100000`, và nhiều khi giúp `ORDER BY` khỏi phải xếp lại.

## Có index mà máy không dùng

Bạn sẽ có lúc tạo index xong, xem `EXPLAIN` vẫn thấy `Seq Scan`. Có khi vì bảng quá nhỏ. `category.id` là khoá chính nên có index sẵn:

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

Năm nhóm nằm gọn trong một trang. Qua index thì phải mở thêm trang của index rồi vẫn mở đúng trang đó, nên máy đọc thẳng là phải.

Có khi do cách viết câu:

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

`lower(note)` là chữ đã đổi sang chữ thường, còn index lại xếp theo `note`, nên máy không tra được. `LIKE '%777'` cũng kẹt: phần tra từ xếp theo chữ đầu, mà bạn chỉ biết chữ cuối. Nếu hay tìm theo chữ thường thì tạo index cho cả biểu thức: `CREATE INDEX ON expense (lower(note))`.

Nhanh như vậy sao không đánh index cho mọi cột? Vì mỗi index là một bản chép phải giữ cho đúng: bảng có năm index thì thêm một khoản chi là ghi sáu nơi. Riêng index `note` ở trên đã chiếm 376 trang, gần nửa bảng. Hãy đi từ câu đang chậm, xem `EXPLAIN`, rồi tạo index cho cột mà nó lọc.

`PRIMARY KEY` và `UNIQUE` tự có index. Khoá ngoại như `category_id` thì không, bạn thường phải tự thêm.

## Tự làm

1. Mở một bài bất kỳ ở [Luyện SQL](https://steelreed.com/practice/sql/). Mỗi lần chạy là một database mới, nên viết bước 2 và 3 trong cùng một đoạn rồi mới bấm Chạy.
2. Tạo bảng `transfer` có `id` tự phát và cột `code` kiểu `text`, rồi thêm 20.000 dòng bằng `generate_series`.
3. Viết tiếp `ANALYZE transfer;` và `EXPLAIN (COSTS OFF)` cho một câu tìm theo `code`.
4. Thêm `CREATE INDEX` vào trước câu `EXPLAIN`, rồi chạy lại cả đoạn.

Bạn đã đúng khi lần đầu thấy `Seq Scan`, lần sau thấy tên index của bạn.

## Tự kiểm tra

::::deep[Vì sao index làm `INSERT` chậm đi?]
Ngoài việc ghi dòng vào bảng, máy còn phải chèn giá trị vào đúng chỗ trong từng index. Càng nhiều index, mỗi lần ghi càng nhiều việc.
::::

::::deep[Bạn vừa tạo index mà `EXPLAIN` vẫn ra `Seq Scan`. Có phải index hỏng không?]
Chưa chắc. Bảng có thể quá nhỏ, câu lấy quá nhiều dòng, hoặc cột bị bọc trong hàm.
::::

::::deep[Index trên cột đúng/sai `active`, trong đó 95% dòng là đúng, có giúp tìm các dòng đúng không?]
Gần như không. Câu đó lấy gần hết bảng, nên đọc thẳng từ đầu tới cuối nhanh hơn là nhảy qua lại. Index đáng giá khi nó loại được phần lớn dòng.
::::

## Khi phỏng vấn hỏi

:::interview[Index giúp truy vấn nhanh hơn bằng cách nào?]{level=junior}
**Index giữ giá trị của cột theo thứ tự trong một cây B-tree, nên máy đi qua vài trang là tới dòng cần tìm, không phải đọc cả bảng.**

Đổi lại, mỗi lần ghi phải cập nhật thêm index và tốn chỗ trên đĩa. Database chỉ dùng index khi thấy nó rẻ hơn đọc thẳng, nên hãy kiểm tra bằng `EXPLAIN`.
:::
