---
title: Index
goal: Hiểu vì sao có index thì tìm nhanh, đọc được EXPLAIN, và biết index lấy đi của bạn cái gì.
minutes: 17
---

Với 14 khoản chi, câu `SELECT` nào cũng xong ngay. Khi bảng có 100.000 dòng, tìm một mã chuyển khoản nghĩa là đọc hết 100.000 dòng. Câu SQL không sai, chỉ là máy không biết dòng đó nằm ở đâu.

## Nói dễ hiểu

**Index** là một cấu trúc riêng, đứng cạnh bảng, giữ giá trị của một cột **đã xếp thứ tự** kèm vị trí của dòng tương ứng.

Nó giống phần tra từ ở cuối sách. Từ được xếp theo bảng chữ cái, bên cạnh là số trang, nên bạn không phải đọc cả cuốn. Giống cả ở cái giá: thêm nội dung vào sách thì phải sửa phần tra từ.

## Viết thử

Thêm 100.000 khoản chuyển khoản giả. `generate_series(1, 100000)` sinh ra các số từ 1 tới 100.000, `||` nối chữ như dấu `+` trong Java. `INSERT` ở đây lấy dòng từ một câu `SELECT` thay cho `VALUES`:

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

`ANALYZE` cho PostgreSQL đếm lại xem bảng lớn cỡ nào. Bình thường nó tự làm sau một lúc.

`EXPLAIN` đứng trước một câu để hỏi máy **đi đường nào**. Thêm `ANALYZE` trong ngoặc là chạy thật và đếm. Bốn mục còn lại giấu bớt những phần chưa cần:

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

`Seq Scan` là đọc cả bảng từ đầu tới cuối. Máy đã xem rồi bỏ 100.013 dòng để lấy một dòng (`rows=1.00`). `::text` chỉ ghi rõ giá trị đó là kiểu chữ. Giờ tạo index và hỏi lại:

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

`Index Scan`: tra index rồi tới thẳng dòng cần tìm. Câu `SELECT` không đổi chữ nào. Khi chạy thử hai câu này, cách đầu đọc 834 trang 8 KB, cách sau đọc 4 trang.

## Bên trong máy

Index mặc định của PostgreSQL là **B-tree**, một cái cây gồm các trang 8 KB, mỗi trang giữ nhiều giá trị đã xếp:

```mermaid
flowchart TD
    G["Trang gốc: CK 77777 thuộc nhánh nào?"] --> M["Trang giữa: thuộc trang lá nào?"]
    G -.-> X["Nhánh khác: bỏ qua"]
    M --> L["Trang lá: thấy CK 77777 và vị trí của dòng"]
    M -.-> Y["Vài trăm trang lá khác: bỏ qua"]
    L --> T["Mở đúng trang đó của bảng, lấy dòng"]
```

Vì giá trị đã xếp thứ tự, so vài lần trong một trang là biết đi xuống nhánh nào, phần còn lại khỏi đọc. Một trang giữa dẫn tới vài trăm trang con, nên cây rất thấp. Với 100.000 dòng ở trên, máy qua 3 trang index rồi 1 trang của bảng. Bảng lớn gấp trăm lần thường cũng chỉ thêm nhiều nhất một tầng.

Khác với `HashMap`, B-tree giữ thứ tự nên tìm được cả khoảng, như `amount >= 100000`, và giúp `ORDER BY` khỏi phải xếp lại.

Có index không có nghĩa là máy sẽ dùng. `category.id` là khoá chính nên đã có index sẵn:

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

Máy vẫn đọc cả bảng, và nó chọn đúng. Năm nhóm nằm gọn trong một trang. Qua index thì phải mở ít nhất một trang index, rồi vẫn phải mở trang đó của bảng.

## Chỗ hay sai

**Bọc cột trong một hàm.**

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

Index xếp theo `note`, không xếp theo `lower(note)` (chữ đã đổi sang chữ thường), nên không tra được. Cần tìm kiểu này thì tạo index cho cả biểu thức: `CREATE INDEX ON expense (lower(note))`. `LIKE '%777'` cũng vậy: không biết chữ đầu thì không biết bắt đầu từ đâu.

**Đánh index cho mọi cột.** Mỗi index là một bản chép có thứ tự phải giữ cho đúng. Thêm một khoản chi vào bảng có năm index là ghi sáu nơi. Index `note` ở trên cũng chiếm 376 trang, gần một nửa bảng. Hãy bắt đầu từ câu đang chậm, xem `EXPLAIN`, rồi mới tạo index cho cột nó lọc.

`PRIMARY KEY` và `UNIQUE` tự có index. Khoá ngoại thì **không**: cột như `category_id` thường phải tự thêm.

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
