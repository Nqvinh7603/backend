---
title: "Index bên trong: B-tree, B+tree, clustered, heap và chọn primary key"
description: "Vì sao database dùng B+tree, InnoDB clustered index khác heap của PostgreSQL ra sao, unique index đối xử với NULL thế nào, composite index với điều kiện range, chọn bigint hay UUIDv4 hay UUIDv7 làm primary key, và bảo trì index khi bị phình."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [b-plus-tree, clustered-index, heap-table, primary-key-design, index-bloat, unique-index]
---

:::summary
```mermaid
flowchart LR
  Q["WHERE email = ?"] --> S["Secondary index: email + PK"]
  S -->|"PK = 4791"| C["Clustered index theo PK:<br/>lá chứa cả dòng (InnoDB)"]
  Q -.-> H["PostgreSQL: index trỏ TID<br/>nhảy thẳng vào heap"]
```

- **B+tree**: chỉ lá chứa dữ liệu, lá nối nhau; fan-out hàng nghìn nên 20 triệu dòng chỉ cao 3 tầng.
- InnoDB: bảng **là** clustered index theo PK; secondary index lưu PK nên đọc qua nó là hai lần đi cây.
- PostgreSQL: bảng là heap, index lưu TID; mỗi update không HOT thêm entry vào **mọi** index.
- UUIDv4 làm PK gây page split: index to gần gấp đôi, WAL gấp đôi. Dùng `bigint` hoặc UUIDv7.
- B+tree không bao giờ mất cân bằng; thứ xấu đi là bloat. Đo rồi mới rebuild.

**Đọc tiếp nếu:** bạn sắp chọn kiểu primary key, hoặc sắp tạo index trên bảng production đang chạy.
:::

::::sheet
### Key, index và B+tree
**Key** là constraint (luật dữ liệu), **index** là cấu trúc để tìm nhanh. Database dùng **B+tree**: dữ liệu chỉ ở lá, lá nối nhau, fan-out hàng nghìn nên 20 triệu dòng chỉ cao 3 tầng.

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

### Clustered index hay heap
InnoDB: bảng **là** clustered index theo PK, secondary index lưu PK nên đọc qua nó là hai lần đi cây. PostgreSQL: bảng là **heap**, mọi index lưu vị trí vật lý (TID).

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Dòng nằm ở | Lá cây PK | Heap |
| Secondary trỏ bằng | PK | TID |
| Cần chú ý | PK ngắn, tăng dần | Ít index trên bảng update nhiều |

### Unique và NULL
Theo chuẩn SQL, **NULL không bằng NULL**, nên cột UNIQUE thường cho phép nhiều NULL. Muốn chặn phải khai báo rõ.

- MySQL InnoDB: nhiều NULL vẫn insert được
- PostgreSQL: được, trừ khi `NULLS NOT DISTINCT` (15+)
- SQL Server: chỉ một NULL
- Cách khác: partial index

### Chọn primary key
Khoá tăng dần chèn vào cuối cây, page luôn đầy. Khoá ngẫu nhiên chèn vào giữa, gây **page split**. **UUIDv7** gần tăng dần nên gọn gần như `bigint`.

| PostgreSQL | Kích thước PK | WAL 200K insert |
| --- | --- | --- |
| `bigint` | 21 MB | 27 MB |
| UUIDv4 | 38 MB | 60 MB |
| UUIDv7 | 30 MB | 30 MB |

### Composite index và bảo trì
Thiếu cột đầu thì thường không dùng được index `(a, b)`, trừ **skip scan**. B+tree không mất cân bằng, thứ xấu đi là **bloat**: đo rồi mới rebuild.

- Range trên `a` thì `b` không thu hẹp khoảng quét
- Xoá 90% + VACUUM: index vẫn 21 MB
- `REINDEX CONCURRENTLY`: còn 2,2 MB
- Production: `CONCURRENTLY` hoặc `LOCK=NONE`

### Ghi nhớ
- B+tree: dữ liệu ở lá, lá nối nhau, cây rất thấp.
- InnoDB đọc qua secondary index là hai lần đi cây.
- PostgreSQL: update không HOT thêm entry vào mọi index.
- PK: `bigint` hoặc UUIDv7, tránh UUIDv4.
### Điểm phỏng vấn
- Vì sao B+tree? → Cây thấp, range scan đi ngang theo lá.
- Vì sao UUIDv4 làm PK chậm? → Chèn giữa cây, page split, index phình.
- Có nên rebuild index định kỳ? → Không; đo bloat rồi mới rebuild.
### Lỗi thường gặp
- Tưởng cột UNIQUE cho phép NULL chặn được trùng lặp.
- `CREATE INDEX CONCURRENTLY` thất bại để lại index INVALID mà không xoá.
- ALTER online của MySQL vẫn treo bảng vì metadata lock.
::::

## 1. Vấn đề

Bảng đơn hàng 1 triệu dòng dùng UUIDv4 làm primary key: index PK **38 MB** thay vì 21 MB với `bigint`, mỗi 200.000 insert ghi **60 MB WAL** thay vì 27 MB. Không lỗi nào, chỉ chậm và tốn hơn.

## 2. Ý chính

Foreign key: InnoDB tự tạo index cột con, PostgreSQL **không**.

Một node B+tree là một **page** (InnoDB 16 KB, PostgreSQL 8 KB). Node trong chỉ chứa khoá phân cách nên fan-out lớn; tầng trên nằm trong RAM, một lần tra thường chỉ một lần đọc đĩa. Range scan là đi ngang theo lá.

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Bảng là | B+tree sắp theo PK (**clustered index**) | **heap**, dòng theo thứ tự chèn |
| Lá secondary chứa | giá trị cột + PK | TID (page + vị trí) |
| Đọc qua secondary | hai lần đi cây | một lần đi cây rồi nhảy vào heap |
| Cái giá | PK to làm **mọi** secondary to theo | update không HOT thêm entry vào mọi index |

**HOT update**: không đụng cột có index **và** page còn chỗ thì không sửa index. Bảng update nhiều thì hạ `fillfactor` xuống 80–90. InnoDB không cho chọn cột clustering tuỳ ý: muốn đổi thì đổi PK.

### 2.1 Chọn primary key thế nào?

Khoá tăng dần chèn vào lá phải nhất nên page luôn đầy; khoá ngẫu nhiên chèn giữa cây nên page bị **tách đôi** (page split), mỗi nửa còn ~50%.

| Loại khoá | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `bigint` identity | mặc định, một DB sinh ID | ID lộ trên URL công khai, client cần sinh trước |
| UUIDv7 / ULID | sinh phân tán, offline, ID công khai | không muốn lộ thời điểm tạo |
| Snowflake | `bigint` sinh phân tán | không quản được mã máy và đồng hồ |

Hay dùng: PK `bigint`, thêm cột UUIDv7 unique làm ID công khai.

## 3. Trong SQL

PostgreSQL: PK gọn, ID công khai riêng, đo mật độ lá.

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

UNIQUE cho phép nhiều NULL; muốn chặn thì `NULLS NOT DISTINCT` (PostgreSQL 15+) hoặc partial unique index.

::::deep[Composite index với range, bloat và khi nào không index]
- Index `(a, b)`: range trên `a` làm `b` chỉ còn định vị điểm bắt đầu. `a >= 97 AND b = 2` có `key_len = 8` trên MySQL nhưng vẫn quét ~63.000 entry; `a IN (97, 98, 99) AND b = 2` chỉ còn 30.
- Thiếu cột đầu vẫn có thể dùng index nhờ **skip scan** (MySQL 8.0.13+, PostgreSQL 18) khi cột đầu ít giá trị. Đặt cột cardinality cao lên đầu "cho cây nhiều nhánh" là sai: chiều cao không phụ thuộc thứ tự cột.
- Xoá 90% dòng rồi `VACUUM`: index PK vẫn 21 MB, mật độ lá 9%; `REINDEX INDEX CONCURRENTLY` đưa về 2,2 MB. Rebuild khi mật độ thấp kéo dài, không theo lịch.
- Không nên index: bảng nhỏ, cột ít giá trị phân bố đều, bảng chủ yếu ghi như log thô, cột không bao giờ ở `WHERE`, `JOIN`, `ORDER BY`. Tìm index thừa bằng `pg_stat_user_indexes` (`idx_scan = 0`).
::::

## 4. Làm việc với AI

**Giao cho AI:** migration tạo index, script đo `pgstatindex`.

**Tự kiểm trong code AI viết:**

- [ ] PK là `bigint` hoặc UUIDv7, không UUIDv4 cho bảng lớn.
- [ ] Foreign key trên PostgreSQL có index cột con nếu hay join hay xoá bảng cha.
- [ ] Tạo index trên bảng đang chạy: `CONCURRENTLY` (PostgreSQL) hoặc `LOCK=NONE` (MySQL), không trong transaction.
- [ ] Migration kiểm `pg_index.indisvalid` sau `CONCURRENTLY`; thất bại thì `DROP INDEX CONCURRENTLY` rồi làm lại.
- [ ] Cột UNIQUE nullable là cố ý, không phải tưởng nó chặn trùng.

## 5. Bài tập

### Bài 1: Chọn primary key cho bảng đơn hàng

PostgreSQL, 5 triệu đơn mỗi tháng; app mobile tạo đơn khi offline rồi đồng bộ (ID sinh ở client); ID xuất hiện trên URL công khai. AI đề xuất UUIDv4 "cho chuẩn". Chọn, nêu lý do.

::::deep[Lời giải Bài 1]
- Loại `bigint` làm ID duy nhất: client không sinh trước được, lộ số lượng đơn.
- Loại UUIDv4: bảng sẽ tới hàng trăm triệu dòng; index to hơn ~80%, WAL gấp đôi vì page split.
- Chọn **UUIDv7** làm PK: client sinh được, gần tăng dần nên index gọn (mật độ lá ~90%), không đoán được ID kế tiếp. Chấp nhận lộ thời điểm tạo (đơn vốn có `created_at`). Lưu kiểu `uuid`, không `text`.
::::

### Bài 2: Đọc sự cố metadata lock

MySQL 8.4. 14:00 chạy `ALTER TABLE orders ADD INDEX idx_status (status), ALGORITHM=INPLACE, LOCK=NONE`. 14:01 mọi `SELECT` trên `orders` treo, connection pool cạn; `SHOW PROCESSLIST` đầy `Waiting for table metadata lock`. Có một session từ 13:20 đang `Sleep` với transaction chưa commit. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** đầu và cuối `ALTER` cần **metadata lock độc quyền**. Session 13:20 giữ lock chia sẻ (transaction mở), `ALTER` xếp hàng chờ nó, và mọi truy vấn mới, kể cả `SELECT`, xếp hàng sau `ALTER`.
- **15 phút:** `KILL` session `ALTER` (hoặc session 13:20 sau khi xác nhận nó vô hại); truy vấn chạy lại ngay.
- **Sửa gốc:** trước `ALTER`, kiểm `information_schema.innodb_trx` không có transaction lâu; đặt `SET SESSION lock_wait_timeout = 5` để `ALTER` bỏ cuộc thay vì treo cả bảng; tìm chỗ app quên commit. PostgreSQL tương tự với `lock_timeout`.
::::

## Tóm tắt

- B+tree: dữ liệu ở lá, lá nối nhau, 3 tầng cho hàng chục triệu dòng.
- InnoDB đọc qua secondary là hai lần đi cây; PK to làm mọi index to.
- PostgreSQL: update không HOT thêm entry vào mọi index; hạ `fillfactor`.
- PK: `bigint` hoặc UUIDv7, tránh UUIDv4.
- Đo bloat rồi mới rebuild; tạo index online coi chừng INVALID và metadata lock.

Đọc thêm: [Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh).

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
