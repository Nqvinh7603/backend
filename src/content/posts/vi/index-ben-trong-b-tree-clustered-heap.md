---
title: "Index bên trong: B-tree, B+tree, clustered, heap và chọn primary key"
description: "Bảng 1 triệu đơn dùng UUIDv4 làm khoá chính, index to gần gấp đôi và mỗi lần thêm dòng ghi log gấp đôi. Nhìn vào bên trong B+tree để hiểu vì sao, chọn khoá chính cho bảng mới, và chăm index khi bảng đang chạy."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [b-plus-tree, clustered-index, heap-table, primary-key-design, index-bloat, unique-index]
---

:::summary
Index là một cây đã xếp thứ tự, nên khoá tăng dần được ghi nối vào cuối còn khoá ngẫu nhiên chen vào giữa và làm vỡ page. Vì vậy khoá chính nên là `bigint` hoặc UUIDv7. MySQL chép khoá chính vào mọi index khác, PostgreSQL thì có thể phải sửa mọi index chỉ vì bạn update một cột, nên mỗi bên có một chỗ cần giữ gìn riêng.
:::

::::sheet
### Key, index và cấu trúc B+tree
Key là ràng buộc trên dữ liệu, còn index là cấu trúc giúp tìm nhanh. Trong **B+tree**, dữ liệu nằm ở các lá nối nhau, và 20 triệu dòng thường chỉ cao 3 tầng.

```mermaid
flowchart TD
  R["Gốc: khoá phân cách"] --> A["Node trong"]
  R --> B["Node trong"]
  A --> L1["Lá: dữ liệu"]
  A --> L2["Lá: dữ liệu"]
  B --> L3["Lá: dữ liệu"]
  L1 -->|range scan đi ngang| L2
  L2 --> L3
```

### Clustered index của InnoDB và heap của PostgreSQL
InnoDB lưu cả dòng trong cây khoá chính (**clustered index**), secondary index chỉ lưu PK nên phải tìm qua hai cây. PostgreSQL lưu dòng trong heap, mọi index trỏ tới vị trí vật lý (TID).

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Dòng nằm ở | Lá cây PK | Heap |
| Secondary index lưu | PK | TID |
| Cần chú ý | PK ngắn, tăng dần | Ít index trên bảng update nhiều |

### Ràng buộc UNIQUE với giá trị NULL
NULL không được coi là bằng NULL, nên cột UNIQUE thường cho phép nhiều NULL.

- MySQL InnoDB: nhiều NULL vẫn insert được
- PostgreSQL: được, trừ khi `NULLS NOT DISTINCT` (15+)
- SQL Server: chỉ một NULL
- PostgreSQL còn có unique partial index

### Primary key kiểu bigint, UUIDv4 và UUIDv7
Khoá tăng dần chèn vào cuối cây nên lá đầy khoảng 90%. UUIDv4 chèn vào giữa và gây **page split**. UUIDv7 gần như tăng dần nên tốn WAL gần bằng `bigint`.

| PostgreSQL | Kích thước PK | WAL 200K insert |
| --- | --- | --- |
| `bigint` | 21 MB | 27 MB |
| UUIDv4 | 38 MB | 60 MB |
| UUIDv7 | 30 MB | 30 MB |

### Composite index và index bloat
Query thiếu cột `a` thường không dùng được index `(a, b)`, trừ khi có skip scan. Xoá nhiều dòng để lại chỗ trống trong index, gọi là **bloat**.

- Điều kiện khoảng trên `a` làm `b` không thu hẹp được vùng quét
- Xoá 90% số dòng rồi VACUUM: index vẫn 21 MB
- Chạy `REINDEX INDEX CONCURRENTLY`: còn 2,2 MB
- Tạo index trên production: `CONCURRENTLY` (PostgreSQL), `LOCK=NONE` (MySQL)

### Ghi nhớ
- B+tree chứa dữ liệu ở lá, các lá nối nhau, cây rất thấp.
- InnoDB đọc qua secondary index phải tìm trong hai cây.
- PostgreSQL thêm entry vào mọi index khi update không phải HOT.
- Khoá chính nên là `bigint` hoặc UUIDv7, tránh UUIDv4.
### Điểm phỏng vấn
- Vì sao index dùng B+tree? → Cây thấp, range scan chỉ đọc tiếp các lá kề nhau.
- Vì sao UUIDv4 làm PK chậm? → Chèn giữa cây gây page split, index to ra.
- Có nên rebuild index định kỳ không? → Không, chỉ rebuild khi đo thấy bloat kéo dài.
### Lỗi thường gặp
- Tưởng cột UNIQUE cho phép NULL chặn được trùng lặp.
- Không xoá index INVALID còn lại khi `CREATE INDEX CONCURRENTLY` thất bại.
- Quên rằng ALTER online của MySQL có thể treo vì metadata lock.
::::

Hai bảng đơn hàng giống hệt nhau trên PostgreSQL, mỗi bảng 1 triệu dòng, chỉ khác kiểu khoá chính. Index khoá chính `bigint` là 21 MB, UUIDv4 là 38 MB. Thêm 200.000 dòng, bảng đầu ghi 27 MB vào WAL (log phải ghi trước khi báo commit xong), bảng sau 60 MB. UUIDv7 dài bằng UUIDv4 mà chỉ mất 30 MB cho mỗi thứ. Chênh lệch giữa hai loại UUID đến từ thứ tự chèn khoá.

## Page split khi dùng UUIDv4 làm khoá chính

**Khoá tăng dần được ghi nối vào cuối cây, còn khoá ngẫu nhiên chen vào giữa và làm page bị tách đôi.**

Index thường dùng là B+tree. Mỗi nút là một page, 8 KB ở PostgreSQL, 16 KB ở MySQL. Dữ liệu nằm ở tầng dưới cùng, gọi là lá, xếp thứ tự và nối nhau. 20 triệu dòng thường chỉ cao 3 tầng.

| Khoá | Rơi vào đâu | Lá đầy |
| --- | --- | --- |
| `bigint` tăng dần | Lá ngoài cùng bên phải, đầy thì mở lá mới | Khoảng 90% |
| UUIDv4 | Lá bất kỳ, đầy thì tách làm hai | Khoảng 71% |
| UUIDv7 | Gần như luôn ở cuối, vì phần thời gian đứng đầu | Giống `bigint` |

Việc tách đôi gọi là page split. Mỗi lần thêm dòng lại đụng một page khác nên tốn nhiều WAL hơn.

## Khoá chính bigint và UUIDv7 cho bảng đơn hàng

**Một database sinh id thì dùng `bigint` tự tăng, kèm cột UUIDv7 để đưa ra URL mà không lộ số lượng đơn.**

```sql
CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id  uuid   NOT NULL UNIQUE DEFAULT uuidv7(),     -- PostgreSQL 18; bản cũ sinh ở app
  user_id    bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 90);                                  -- chừa chỗ cho HOT update

CREATE INDEX CONCURRENTLY orders_user_created ON orders (user_id, created_at);

CREATE EXTENSION IF NOT EXISTS pgstattuple;
SELECT avg_leaf_density, leaf_fragmentation FROM pgstatindex('orders_pkey');
-- bigint: ~90 / 0     UUIDv4: ~71 / 50
```

| Tình huống | Khoá chính |
| --- | --- |
| Một database sinh id | `bigint`, nhỏ và dễ đọc trong log. Cột UUIDv7 tốn thêm một index |
| Id sinh ở nhiều nơi, hoặc ở client khi chưa có mạng | UUIDv7 |

Khách thấy đơn 10452 hôm nay và 10890 ngày mai thì đoán được bạn bán bao nhiêu. UUIDv7 lại để lộ thời điểm tạo, chỗ nào phải giấu điều đó thì đừng đưa nó ra ngoài.

## Clustered index trong MySQL và heap trong PostgreSQL

**MySQL chép khoá chính vào mọi index khác. PostgreSQL có thể phải ghi vào mọi index khi bạn update một cột.**

```mermaid
flowchart LR
  Q["WHERE email = ?"] --> S["Secondary index: email + PK"]
  S -->|"PK = 4791"| C["Clustered index theo PK:<br/>lá chứa cả dòng (InnoDB)"]
  Q -.-> H["PostgreSQL: index trỏ TID<br/>nhảy thẳng vào heap"]
```

| | MySQL (InnoDB) | PostgreSQL |
| --- | --- | --- |
| Dòng nằm ở | Lá của cây khoá chính (clustered index) | Vùng riêng, gọi là heap |
| Index khác chứa | Giá trị khoá chính | Vị trí trong heap |
| Tìm theo email | Qua hai cây | Qua một cây |
| Cái giá | Khoá chính to thì mọi index to theo | Update tạo bản mới, mọi index thêm một mục |

PostgreSQL giữ nguyên các index bằng HOT update, khi không cột nào có index bị đổi và page còn chỗ. `fillfactor = 90` để dành 10% cho việc này. Bảng update nhiều thì xem `pg_stat_user_indexes`, bỏ index có `idx_scan = 0`.

## Index bloat và REINDEX CONCURRENTLY

**Xoá nhiều dòng thì index vẫn to như cũ. Đừng rebuild theo lịch, hãy đo rồi mới làm.**

| Sau khi xoá 90% số dòng | Index khoá chính |
| --- | --- |
| Chạy `VACUUM` | Vẫn 21 MB, lá đầy 9% |
| Chạy `REINDEX INDEX CONCURRENTLY` | 2,2 MB |

Chỗ trống này gọi là bloat, dòng mới sẽ lấp phần lớn. Đo bằng `pgstatindex`, mật độ lá thấp kéo dài thì mới rebuild.

Tạo index trên bảng đang chạy:

1. Dùng `CONCURRENTLY`, ngoài transaction, để không chặn lệnh ghi.
2. Kiểm `pg_index.indisvalid`. Lệnh hỏng giữa chừng để lại index `INVALID`, không query nào dùng mà vẫn có thể làm chậm việc ghi.
3. Hỏng thì `DROP INDEX CONCURRENTLY` rồi làm lại.

MySQL có `LOCK=NONE`, nhưng vẫn có thể làm treo bảng như trong Bài 2.

## Bài tập

### Bài 1: Chọn khoá chính cho đơn tạo khi mất mạng

PostgreSQL, 5 triệu đơn mỗi tháng. App điện thoại tạo đơn cả khi mất mạng rồi đồng bộ sau, nên id phải sinh ở máy khách. Id cũng hiện trên URL. AI đề xuất UUIDv4 "cho chuẩn". Bạn chọn gì?

::::deep[Lời giải Bài 1]
`bigint` tự tăng không dùng một mình được, vì máy khách không xin được số khi mất mạng.

UUIDv4 thì chạy được, nhưng một năm là 60 triệu dòng. Theo số đo ở đầu bài, index của nó to hơn UUIDv7 khoảng một phần tư và WAL gấp đôi, đổi lại không được gì thêm.

Chọn UUIDv7 làm khoá chính, lưu bằng kiểu `uuid`, đừng lưu `text`. Nó lộ thời điểm tạo đơn, chuyện này chấp nhận được vì khách vốn thấy ngày đặt. Id khó đoán vẫn không thay cho việc kiểm tra đơn có thuộc về người đang xem hay không.
::::

### Bài 2: ALTER TABLE với LOCK=NONE làm treo mọi SELECT

MySQL 8.4. Lúc 14:00 bạn chạy `ALTER TABLE orders ADD INDEX idx_status (status), ALGORITHM=INPLACE, LOCK=NONE`. 14:01 mọi `SELECT` trên `orders` treo, pool cạn, `SHOW PROCESSLIST` đầy `Waiting for table metadata lock`. Có một session đang `Sleep` từ 13:20 với transaction chưa commit. Chuyện gì xảy ra, gỡ thế nào, và lần sau làm khác đi ở đâu?

::::deep[Lời giải Bài 2]
`LOCK=NONE` vẫn cần khoá độc quyền trên cấu trúc bảng (metadata lock) trong chốc lát, ở đầu và cuối lệnh. Session 13:20 đã đọc bảng này và chưa commit nên còn giữ khoá chia sẻ. `ALTER` đứng chờ nó, và mọi câu đến sau, kể cả `SELECT`, xếp hàng sau `ALTER`.

`KILL` session đang chạy `ALTER` thì các câu đang chờ chạy tiếp ngay. Muốn giữ `ALTER` thì phải kill session 13:20, sau khi biết chắc nó đang làm gì.

Lần sau, xem `information_schema.innodb_trx` có transaction nào mở lâu không rồi mới chạy, và đặt `SET SESSION lock_wait_timeout = 5` để `ALTER` tự bỏ cuộc. Rồi đi tìm chỗ app quên commit. PostgreSQL cũng gặp tình huống này, ở đó bạn đặt `lock_timeout`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| fan-out | /ˈfæn aʊt/ | số con của một node | "Internal nodes hold only keys, so the fan-out is over a thousand." |
| clustered index | /ˈklʌstəd ˈɪndeks/ | index mà lá chứa cả dòng | "In InnoDB the table itself is the clustered index." |
| heap | /hiːp/ | vùng lưu dòng không theo thứ tự | "Postgres stores rows in a heap and indexes point to tuple IDs." |
| page split | /peɪdʒ splɪt/ | tách page khi đầy | "Random UUIDs cause page splits all over the tree." |
| write amplification | /raɪt ˌæmplɪfɪˈkeɪʃn/ | một lần ghi kéo theo nhiều lần ghi | "Every extra index adds write amplification." |
| HOT update | /hɒt ˈʌpdeɪt/ | update chỉ ở heap, không sửa index | "A lower fillfactor leaves room for HOT updates." |
| bloat | /bləʊt/ | phình do chỗ trống không thu hồi | "The tree wasn't unbalanced, it was bloated." |
| skip scan | /skɪp skæn/ | quét nhảy qua từng giá trị cột đầu | "MySQL used a skip scan on the low-cardinality leading column." |
| metadata lock | /ˈmetədeɪtə lɒk/ | khoá cấu trúc bảng (MySQL) | "A long transaction held a metadata lock, so the online ALTER blocked every query." |
