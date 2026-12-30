---
title: "Quy trình data modeling: access pattern, loại bảng, foreign key và table template"
description: "Schema đúng chuẩn, vậy mà trang lấy 20 bài mới nhất của tác giả ở Singapore vẫn không đạt mục tiêu, thêm index nào cũng vậy. Đi lại từ danh sách truy vấn, tới chỗ nên chép một cột, giữ hay bỏ khoá ngoại, rồi những cột nên có sẵn trong mỗi bảng."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [data-modeling, access-patterns, foreign-key, denormalization, audit-columns]
---

> Cụm bài **Data modeling**: **1. Quy trình data modeling** · [2. Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view) · [3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
Trước khi vẽ bảng, viết ra các câu truy vấn kèm số lần chạy và thời gian cho phép, vì index chỉ phục vụ trọn một câu khi cột lọc và cột sắp nằm cùng bảng. Cứ chuẩn hoá và giữ khoá ngoại, chỉ chép thêm cột ở chỗ đã đo. Dùng MySQL thì nhớ mỗi lần thêm dòng con là dòng cha bị khoá tới lúc commit.
:::

::::sheet
### Liệt kê access pattern trước khi vẽ bảng
**Access pattern** là cách ứng dụng đọc và ghi dữ liệu, gồm cột lọc, cột sắp xếp và số lần chạy mỗi giây. Viết danh sách này trước khi vẽ bảng, rồi dùng nó để kiểm tra schema.

```mermaid
flowchart TD
  A["Phân tích: danh sách truy vấn, tần suất, p95"] --> B["Mô hình hoá: gom trường thành bảng"]
  B --> C["Toàn vẹn: chuẩn hoá đến đâu"]
  C --> D{"Truy vấn nóng có index phục vụ?"}
  D -->|"Có"| E["Giữ chuẩn hoá"]
  D -->|"Không"| F["Phi chuẩn hoá có chủ đích"]
```

### Bốn loại bảng: entity, relation, support, config
**Entity** là bảng có danh tính và vòng đời riêng, thể hiện qua cột `status`. Biết bảng thuộc loại nào thì biết nó cần những cột gì.

| Loại | Ví dụ | Đặc điểm |
| --- | --- | --- |
| Entity | `post`, `booking` | `status`, `version`, cột audit |
| Relation | `post_tag` | Composite primary key, N–M |
| Support | `post_revision` | 1–N, foreign key về cha |
| Config | `country`, `currency` | Khoá tự nhiên, cache được |

### Khi nào nên denormalize
Mặc định nên chuẩn hoá. Chỉ chép thêm cột khi truy vấn chạy nhiều phải lọc ở bảng này và sắp xếp ở bảng kia, vì một index chỉ nằm trên một bảng.

| Feed tác giả `SG`, 2 triệu bài | Buffer | Thời gian |
| --- | --- | --- |
| JOIN `post`–`author` | 125.000 | 63 ms |
| `post.author_country` + index | 23 | 0,074 ms |

### Khi nào giữ, khi nào bỏ foreign key
Mặc định giữ foreign key khi hai bảng cùng database và cùng service. Trong InnoDB, thêm dòng con sẽ giữ khoá `S` trên dòng cha, nên mọi `UPDATE` vào dòng cha phải chờ.

- PostgreSQL chỉ khoá `FOR KEY SHARE`, nên `UPDATE` cột thường vẫn chạy.
- Bỏ foreign key khi khác shard, khác service hoặc dùng gh-ost.
- Bỏ rồi thì cần `SELECT ... FOR SHARE` hoặc job tìm dòng mồ côi.
- Trong quan hệ 1–1, bảng tạo sau giữ cột tham chiếu.

### Các cột kỹ thuật cho bảng entity
Mỗi cột kỹ thuật phục vụ một việc, bảng không cần việc đó thì bỏ cột. Sổ cái chỉ thêm dòng nên không cần `updated_*` và `version`.

```sql
version    int NOT NULL DEFAULT 0,  -- khoá lạc quan
created_at timestamptz NOT NULL,    -- keyset, partition
created_by text NOT NULL,           -- ai tạo
updated_at timestamptz NOT NULL,    -- đồng bộ CDC
updated_by text NOT NULL
```

### Ghi nhớ
- Viết danh sách truy vấn kèm tần suất và p95 trước khi vẽ ERD.
- `status` chỉ được chuyển giữa các trạng thái đã định nghĩa.
- Tăng cột đếm bằng một câu lệnh: `SET n = n + 1`.
- Dùng NoSQL cũng phải bắt đầu từ access pattern.
### Điểm phỏng vấn
- Bắt đầu thiết kế schema thế nào? → Liệt kê truy vấn, tần suất và độ trễ cho phép.
- Quan hệ 1–1 đặt cột tham chiếu ở đâu? → Ở bảng tạo sau, ví dụ `payment_txn.order_id` kèm `UNIQUE`.
- Có nên bỏ foreign key không? → Mặc định giữ, chỉ bỏ khi khác shard hoặc khác service.
### Lỗi thường gặp
- Vẽ ERD khi chưa có danh sách truy vấn.
- Đọc số đếm lên Java, cộng một rồi ghi lại nên mất lượt cập nhật.
- `SELECT` dòng cha không khoá rồi mới `INSERT` nên sinh ra dòng mồ côi.
::::

Một blog nhiều tác giả, schema chuẩn 3NF, vẽ xong trong một buổi chiều. Rồi có yêu cầu: trang "20 bài mới nhất của tác giả ở Singapore", 300 request mỗi giây, p95 dưới 50 ms. Câu truy vấn chạy 63 ms, thêm index vào `author` hay `post` đều vẫn vậy. Cột quốc gia để lọc nằm ở `author`, cột ngày đăng để sắp nằm ở `post`, mà một index chỉ nằm trên một bảng.

## Liệt kê access pattern trước khi thiết kế bảng

**Ghi ra mọi màn hình đọc gì, ghi gì, bao nhiêu lần một giây, được chậm tới đâu, rồi hỏi index nào phục vụ từng dòng.**

```mermaid
flowchart LR
  Q["Danh sách truy vấn<br/>tần suất, p95"] --> T["Gom trường thành bảng"]
  T --> K["Khoá, quan hệ, FK"]
  K --> N["Chuẩn hoá, phi chuẩn hoá có đo"]
  N --> C["Table template"]
```

Danh sách này gọi là access pattern. Dòng nào không trả lời được là chỗ phải nghĩ thêm, và lúc này sửa vẫn còn rẻ.

Khi gom trường thành bảng, hỏi xem thứ này có vòng đời riêng không:

| Loại | Ví dụ | Cần gì |
| --- | --- | --- |
| Có vòng đời riêng | Bài viết, đơn hàng | `status`, `version`, các cột ghi ai sửa |
| Bảng nối | `post_tag` | Khoá chính ghép hai cột |
| Đi theo bảng khác | Lịch sử sửa bài | Theo bài viết |
| Danh mục gần như không đổi | Quốc gia, tiền tệ | Mã có sẵn làm khoá, ứng dụng cache lại |

## Denormalize: thêm cột author_country vào bảng post

**Chép cột quốc gia sang `post` thì một index lo được cả lọc lẫn sắp xếp. Chỉ làm khi đã đo thấy chậm và cột nguồn hiếm khi đổi.**

Database đi từ bài mới nhất ngược về, gặp bài nào thì xem tác giả ở đâu. Đo trên 100.000 tác giả và 2 triệu bài (PostgreSQL 16):

| Truy vấn | Phải đọc | Thời gian |
| --- | --- | --- |
| `VN`, 60% tác giả | 32 bài là đủ 20 | 0,2 ms |
| `SG`, 0,1% tác giả | Khoảng 41.000 bài, 125.000 trang nhớ | 63 ms |
| Có `author_country`, index `(author_country, created_at)` | 23 trang nhớ | 0,074 ms |

Người viết thử bằng `VN` nên không thấy chậm. Đổi lại, khi tác giả chuyển nước cần có code cập nhật các bài cũ, và một job đối soát để tìm dòng bị lệch.

## Foreign key: thêm dòng con làm khoá dòng cha

**Mặc định hãy giữ khoá ngoại, vì nó chặn được cả script chạy tay. Chi phí đáng chú ý nhất là khoá trên dòng cha khi thêm dòng con.**

| Database | Khoá trên dòng cha | Chặn gì |
| --- | --- | --- |
| PostgreSQL | Rất nhẹ | Xoá dòng hoặc đổi khoá chính |
| InnoDB | Khoá đọc trên cả dòng | Mọi `UPDATE` vào dòng đó, kể cả cột không liên quan (xem bài tập 1) |

- Đặt index cho cột khoá ngoại, PostgreSQL không tự làm.
- Chỉ bỏ khi hai bảng nằm ở hai database hay hai service, hoặc khi tranh khoá đã đo được mà không tách ra nổi.
- Bỏ rồi thì cần một job tìm dòng mồ côi. `SELECT` dòng cha rồi `INSERT` là chưa đủ, giữa hai câu đó dòng cha vẫn kịp bị xoá.

## Table template: version, created_at và các cột kỹ thuật

**Với bảng có vòng đời riêng, bắt đầu từ khung đủ cột kỹ thuật này rồi bớt đi những cột không cần.**

```sql
CREATE TABLE app_user (
  -- nghiệp vụ
  user_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email      text        NOT NULL UNIQUE,
  birth_date date,                                  -- không lưu age: tuổi đổi mỗi năm
  status     text        NOT NULL DEFAULT 'ACTIVE'
             CHECK (status IN ('ACTIVE', 'LOCKED', 'CLOSED')),
  data       jsonb       NOT NULL DEFAULT '{}',     -- thuộc tính phụ ít truy vấn
  -- kỹ thuật
  version    int         NOT NULL DEFAULT 0,        -- khoá lạc quan
  created_at timestamptz NOT NULL DEFAULT now(),    -- sắp xếp, keyset, partition
  created_by text        NOT NULL,                  -- người dùng, admin, service, job
  updated_at timestamptz NOT NULL DEFAULT now(),    -- đồng bộ tăng dần sang hệ khác
  updated_by text        NOT NULL
);
-- Bảng chỉ thêm (sổ cái, log sự kiện): bỏ updated_*, version; trigger chặn UPDATE/DELETE
```

- Spring Data điền được bốn cột cuối, nhưng cần đủ `@EnableJpaAuditing`, `AuditingEntityListener` trên entity, và một bean `AuditorAware` cho tên người sửa.
- Thiếu một mảnh thì cột không được điền mà không báo lỗi, `NOT NULL` giúp phát hiện sớm. `UPDATE` viết tay cũng không qua cơ chế này.
- Hai bảng nối 1-1 thì bảng ra đời sau giữ khoá ngoại: `payment_txn` trỏ về `order`, kèm `UNIQUE`. Thêm kiểu thanh toán mới sẽ không phải sửa bảng đơn hàng.

## Bài tập

### Bài 1: Job cập nhật bảng merchant gặp lỗi 1205

MySQL 8.4. Một người bán lớn nhận 2.000 đơn mỗi phút, mỗi đơn thêm một dòng `order` có khoá ngoại tới `merchant`, trong transaction dài khoảng 300 ms. Job cập nhật `merchant.last_order_at` liên tục gặp lỗi 1205 (chờ khoá quá lâu), thỉnh thoảng deadlock. AI đề nghị tăng `innodb_lock_wait_timeout` lên 120. Bạn trả lời sao?

::::deep[Lời giải Bài 1]
Mỗi transaction thêm đơn giữ khoá đọc trên dòng `merchant` tới lúc commit. 2.000 đơn mỗi phút là khoảng 33 đơn mỗi giây, mỗi đơn giữ 0,3 giây, nên lúc nào cũng có chừng 10 transaction đang giữ. Job cần khoá ghi thì không chen vào được. Tăng thời gian chờ chỉ làm nó treo lâu hơn.

Chuyển `last_order_at` sang bảng `merchant_stats`, vì không bảng nào có khoá ngoại trỏ tới bảng này. Rút ngắn transaction đặt đơn bằng cách đưa các lời gọi ra ngoài. Sau đó đo lại, còn tranh khoá thì mới tính tới bỏ khoá ngoại, kèm job tìm đơn mồ côi. Trên PostgreSQL lỗi này không xảy ra, vì sửa một cột thường không đụng tới khoá mà dòng con đang giữ.
::::

### Bài 2: Đếm bình luận bằng trigger

AI thêm trigger: mỗi bình luận mới thì `post.comment_count = comment_count + 1`, ghi "nhất quán tuyệt đối". Bài đang hot nhận 200 bình luận mỗi giây. Có vấn đề gì không?

::::deep[Lời giải Bài 2]
Số đúng, nhưng mọi bình luận của bài hot phải chờ nhau ở một dòng `post`. Trigger lại nằm khuất, người đọc code Java không biết nó chạy, và nếu xoá mềm bình luận thì nó không trừ đi.

Với đa số bài, mình viết câu cộng đó ngay trong transaction thêm bình luận, ai đọc cũng thấy. Bài hot thì gửi sự kiện rồi gom lại vài giây ghi một lần, chấp nhận số chậm vài giây. Cách nào cũng cần một job so lại với `count(*)`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| access pattern | /ˈækses ˈpætərn/ | cách dữ liệu được đọc, ghi | "I list the access patterns with their frequency before I draw a single table." |
| entity | /ˈentəti/ | đối tượng có danh tính và vòng đời | "An entity has an identity and a lifecycle, usually modeled as a status column." |
| denormalize | /diːˈnɔːrməlaɪz/ | phi chuẩn hoá | "We denormalized the author's country onto posts so one index serves the feed." |
| referential integrity | /ˌrefəˈrenʃl ɪnˈteɡrəti/ | toàn vẹn tham chiếu | "Foreign keys give us referential integrity even when someone runs a manual script." |
| orphan row | /ˈɔːrfn roʊ/ | dòng mồ côi | "Without the constraint, the race left an orphan row." |
| audit columns | /ˈɔːdɪt ˈkɑːləmz/ | cột ai tạo, ai sửa, khi nào | "Every entity table gets audit columns: created_at, created_by, updated_at, updated_by." |
| optimistic locking | /ˌɑːptɪˈmɪstɪk ˈlɑːkɪŋ/ | khoá lạc quan | "The version column gives us optimistic locking without holding row locks." |
| append-only | /əˈpend ˈoʊnli/ | chỉ thêm, không sửa | "Ledger entries are append-only, so they don't need updated_at." |
