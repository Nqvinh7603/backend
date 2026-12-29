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

Hai bảng đơn hàng giống hệt nhau trên PostgreSQL, mỗi bảng 1 triệu dòng, chỉ khác kiểu khoá chính. Bảng dùng `bigint` có index khoá chính 21 MB. Bảng dùng UUIDv4 là 38 MB. Thêm 200.000 dòng nữa, bảng đầu ghi 27 MB vào WAL (log mà database phải ghi trước khi báo commit xong), bảng sau 60 MB.

UUID dài 16 byte, `bigint` 8 byte, nên to hơn một chút thì dễ hiểu. Nhưng UUIDv7 cũng 16 byte mà chỉ mất 30 MB, WAL cũng 30 MB. Phần chênh còn lại đến từ thứ tự chèn khoá.

## Page split khi dùng UUIDv4 làm khoá chính

Index mà bạn tạo hằng ngày là một B+tree. Mỗi nút là một page, 8 KB ở PostgreSQL, 16 KB ở MySQL. Các nút phía trên chỉ chứa khoá để chỉ đường, mỗi nút rẽ được ra hàng trăm tới hàng nghìn nhánh, nên 20 triệu dòng thường chỉ cao 3 tầng. Dữ liệu nằm ở tầng dưới cùng, gọi là lá, xếp theo thứ tự và nối nhau. Tìm một khoảng thì xuống tới lá đầu rồi đi ngang.

Khoá tăng dần luôn rơi vào lá ngoài cùng bên phải. Lá đó đầy thì mở lá mới, các lá cũ đầy khoảng 90%. UUIDv4 thì rơi vào lá bất kỳ. Gặp lá đã đầy, database tách nó làm hai, mỗi nửa còn trống một nửa. Việc này gọi là page split. Nó xảy ra khắp cây, nên lá chỉ còn đầy khoảng 71%, và mỗi lần thêm dòng lại đụng vào một page khác, kéo theo nhiều WAL hơn.

UUIDv7 để phần thời gian lên đầu. Id sinh sau gần như luôn lớn hơn id sinh trước, nên nó được ghi nối vào cuối giống `bigint`.

## Khoá chính bigint và UUIDv7 cho bảng đơn hàng

Nếu chỉ một database sinh id, mình dùng `bigint` tự tăng. Nó nhỏ, dễ đọc trong log. Điểm yếu là làm lộ số lượng đơn: khách thấy đơn 10452 hôm nay và 10890 ngày mai thì đoán được bạn bán bao nhiêu. Vì vậy mình thêm một cột UUIDv7 để đưa ra URL.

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

Cột đó tốn thêm một index. Khi id phải sinh ở nhiều nơi, hoặc sinh ở client trước khi có mạng, thì dùng thẳng UUIDv7 làm khoá chính cho gọn. Ai cầm id UUIDv7 cũng đọc ra được thời điểm tạo, chỗ nào phải giấu điều đó thì đừng đưa nó ra ngoài.

## Clustered index trong MySQL và heap trong PostgreSQL

Trong MySQL (InnoDB), bảng chính là cây của khoá chính, lá chứa nguyên cả dòng. Người ta gọi đó là clustered index. Các index khác không chứa địa chỉ dòng mà chứa giá trị khoá chính, nên tìm theo email phải đi qua hai cây.

```mermaid
flowchart LR
  Q["WHERE email = ?"] --> S["Secondary index: email + PK"]
  S -->|"PK = 4791"| C["Clustered index theo PK:<br/>lá chứa cả dòng (InnoDB)"]
  Q -.-> H["PostgreSQL: index trỏ TID<br/>nhảy thẳng vào heap"]
```

Hệ quả là khoá chính to bao nhiêu thì mọi index khác to theo bấy nhiêu.

PostgreSQL để dòng trong một vùng riêng gọi là heap, chỗ nào trống thì ghi vào đó. Index nào cũng trỏ thẳng tới vị trí trong heap nên chỉ phải đi qua một cây. Đổi lại, mỗi lần update tạo một bản mới ở vị trí mới, và mọi index phải thêm một mục trỏ tới đó, kể cả index trên cột bạn không sửa. PostgreSQL tránh được việc này bằng HOT update: khi không cột nào có index bị đổi và page đó còn chỗ, các index được giữ nguyên. `fillfactor = 90` trong đoạn code trên để dành sẵn 10% chỗ trống cho việc này. Bảng bị update nhiều mà có tới chục index thì xem `pg_stat_user_indexes`, bỏ những cái có `idx_scan = 0`.

## Index bloat và REINDEX CONCURRENTLY

Cây B+tree tự giữ cân bằng, bạn không phải lo chuyện đó. Vấn đề phát sinh theo thời gian là chỗ trống trong các page. Xoá 90% số dòng rồi chạy `VACUUM`, index khoá chính vẫn 21 MB, lá chỉ còn đầy 9%. Tình trạng này gọi là bloat. `REINDEX INDEX CONCURRENTLY` đưa nó về 2,2 MB.

Đừng đặt lịch rebuild hằng tuần. Đo bằng `pgstatindex`, thấy mật độ lá thấp kéo dài thì mới làm, vì phần lớn chỗ trống sẽ được dòng mới lấp vào.

Tạo index trên bảng đang chạy thì dùng `CONCURRENTLY`, ngoài transaction, để các lệnh ghi không bị chặn. Lệnh này hỏng giữa chừng sẽ để lại một index `INVALID`: không câu query nào dùng nó, nhưng lần ghi nào cũng có thể phải cập nhật nó. Chạy xong nhớ kiểm `pg_index.indisvalid`, hỏng thì `DROP INDEX CONCURRENTLY` rồi làm lại. MySQL có `LOCK=NONE`, nhưng lệnh này vẫn có thể làm treo bảng như trong Bài 2.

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
