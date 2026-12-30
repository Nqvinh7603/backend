---
title: Index
goal: Hiểu vì sao có index thì tìm nhanh, đọc được EXPLAIN, và biết index làm chậm việc ghi.
minutes: 17
---

Lan nhắn: "An ơi, khoản chuyển mã CK 77777 là khoản gì vậy?" Với 14 khoản chi, câu `SELECT` nào cũng xong ngay. Nếu sổ có hơn 100.000 dòng, PostgreSQL tìm đúng một dòng bằng cách nào?

## Xem cách PostgreSQL tìm dòng bằng EXPLAIN, rồi tạo index

**Không có index, PostgreSQL đọc cả bảng để tìm một dòng. Có index, PostgreSQL biết ngay dòng đó nằm ở đâu.**

Tạo dữ liệu giả: `generate_series(1, 100000)` sinh ra các số từ 1 tới 100.000, `||` nối chữ như dấu `+` trong Java, và `INSERT` lấy dòng từ câu `SELECT` thay cho `VALUES`:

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

Đặt `EXPLAIN` trước một câu SQL để xem kế hoạch truy vấn (query plan), tức là các bước tìm dữ liệu. `ANALYZE` trong ngoặc là chạy thật và đếm số dòng, bốn mục còn lại ẩn phần chưa cần xem:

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

PostgreSQL bỏ 100.013 dòng để lấy đúng một dòng (`rows=1.00`), vì không biết dòng đó nằm ở đâu. Chữ `::text` chỉ ghi rõ giá trị là kiểu chữ.

Index là cấu trúc lưu riêng ngoài bảng, giữ các giá trị của một cột theo thứ tự, kèm vị trí của từng dòng, giống phần tra từ ở cuối sách. Tạo index cho cột `note` rồi chạy lại:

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

| Trong kế hoạch | Cách đọc | Số trang (page, 8 KB) |
| --- | --- | --- |
| `Seq Scan` | Cả bảng từ đầu tới cuối | 834 |
| `Index Scan` | Tìm trong index rồi đọc đúng dòng được chỉ tới | 4 |

## Index B-tree tìm một dòng qua vài trang

**Index B-tree là một cái cây rất ít tầng, mỗi tầng chỉ phải đọc một trang.**

B-tree là dạng index mặc định. Mỗi nút là một trang chứa nhiều giá trị đã xếp thứ tự:

```mermaid
flowchart TD
    G["Trang gốc: CK 77777 thuộc nhánh nào?"] --> M["Trang giữa: thuộc trang lá nào?"]
    G -.-> X["Nhánh khác: bỏ qua"]
    M --> L["Trang lá: thấy CK 77777 và vị trí của dòng"]
    M -.-> Y["Vài trăm trang lá khác: bỏ qua"]
    L --> T["Mở đúng trang đó của bảng, lấy dòng"]
```

Một trang giữa dẫn tới vài trăm trang con, nên chỉ cần đọc ba trang index và một trang của bảng. Bảng lớn gấp trăm lần thường cũng chỉ thêm nhiều nhất một tầng.

B-tree giữ thứ tự, còn `HashMap` thì không. Vì vậy index tìm được cả một khoảng như `amount >= 100000`, và nhiều khi giúp `ORDER BY` không phải sắp xếp lại.

## Khi PostgreSQL không dùng index, và chi phí của index

**Bảng quá nhỏ hoặc cột bị bọc trong hàm thì index không được dùng, còn mỗi lần ghi vẫn phải cập nhật index.**

`category.id` là khoá chính nên có index sẵn. Nhưng năm nhóm nằm gọn trong một trang, đọc thẳng trang đó ít việc hơn:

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

Index của ta xếp theo `note`, còn câu sau tìm theo `lower(note)`, tức là chữ đã đổi sang chữ thường:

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

Nếu hay tìm kiểu này thì tạo index cho cả biểu thức: `CREATE INDEX ON expense (lower(note))`. `LIKE '%777'` cũng không tìm nhanh bằng index `note` được, vì index xếp theo các ký tự đầu mà điều kiện chỉ cho ký tự cuối.

Bảng có năm index thì thêm một khoản chi là ghi sáu nơi. Riêng index `note` chiếm 376 trang, gần nửa bảng. Vì vậy chỉ tạo index cho cột lọc của câu đang chậm, sau khi xem `EXPLAIN`.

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
