---
title: "Quy trình data modeling: access pattern, loại bảng, foreign key và table template"
description: "Thiết kế schema bắt đầu từ truy vấn chứ không từ bảng: bốn loại bảng, khi nào denormalize, giữ hay bỏ foreign key (kèm thí nghiệm khoá dòng cha trên PostgreSQL 16 và MySQL 8.4), đặt cột tham chiếu ở đâu và một table template với cột kỹ thuật."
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
```mermaid
flowchart LR
  Q["Danh sách truy vấn<br/>tần suất, p95"] --> T["Gom trường thành bảng"]
  T --> K["Khoá, quan hệ, FK"]
  K --> N["Chuẩn hoá, phi chuẩn hoá có đo"]
  N --> C["Table template"]
```

- Danh sách truy vấn (tần suất, p95) có **trước** bảng: đó là tiêu chí nghiệm thu schema.
- Bốn loại bảng: entity (có lifecycle), relation (N–M), support (dữ liệu phụ 1–N), config (danh mục ít đổi).
- Denormalize khi truy vấn nóng lọc ở bảng A, sắp ở bảng B: 125.000 buffer → 23.
- Mặc định giữ foreign key; InnoDB insert dòng con khoá `S` dòng cha, chặn mọi `UPDATE` vào nó.
- Entity có `version`, `created_*`, `updated_*`; sổ cái chỉ thêm bỏ `updated_*` và `version`.

**Đọc tiếp nếu:** bạn sắp vẽ ERD cho một tính năng mới.
:::

::::sheet
### Bắt đầu từ access pattern
**Access pattern** là cách dữ liệu được đọc, ghi: lọc gì, sắp gì, bao nhiêu lần mỗi giây. Viết danh sách này **trước** khi vẽ bảng; nó là tiêu chí nghiệm thu schema.

```mermaid
flowchart TD
  A["Phân tích: danh sách truy vấn, tần suất, p95"] --> B["Mô hình hoá: gom trường thành bảng"]
  B --> C["Toàn vẹn: chuẩn hoá đến đâu"]
  C --> D{"Truy vấn nóng có index phục vụ?"}
  D -->|"Có"| E["Giữ chuẩn hoá"]
  D -->|"Không"| F["Phi chuẩn hoá có chủ đích"]
```

### Bốn loại bảng
**Entity** có danh tính và lifecycle (cột `status`); mọi bảng còn lại là relation, support hoặc config. Biết loại thì biết bảng cần cột gì.

| Loại | Ví dụ | Đặc điểm |
| --- | --- | --- |
| Entity | `post`, `booking` | `status`, `version`, cột audit |
| Relation | `post_tag` | Composite primary key, N–M |
| Support | `post_revision` | 1–N, foreign key về cha |
| Config | `country`, `currency` | Khoá tự nhiên, cache được |

### Khi nào denormalize
Normalize làm nền. Thêm **cột dư thừa** khi truy vấn nóng lọc ở bảng A nhưng sắp ở bảng B: chỉ cùng bảng mới có composite index phục vụ trọn.

| Feed tác giả `SG`, 2 triệu bài | Buffer | Thời gian |
| --- | --- | --- |
| JOIN `post`–`author` | 125.000 | 63 ms |
| `post.author_country` + index | 23 | 0,074 ms |

### Foreign key: giữ hay bỏ
Mặc định **giữ** khi cùng database và service. Chi phí thật là **khoá dòng cha**: InnoDB insert dòng con khoá `S` dòng cha, chặn mọi `UPDATE` vào nó.

- PostgreSQL chỉ khoá `FOR KEY SHARE`: UPDATE thường vẫn chạy.
- Bỏ FK khi khác shard, khác service, hoặc dùng gh-ost.
- Bỏ thì bù: `SELECT ... FOR SHARE` hoặc job tìm dòng mồ côi.
- Cột tham chiếu 1–1 đặt ở entity sinh sau.

### Table template cho entity
Mỗi cột kỹ thuật làm một việc; bảng không cần việc đó thì bỏ cột đó. Sổ cái chỉ thêm thì bỏ `updated_*` và `version`.

```sql
version    int NOT NULL DEFAULT 0,  -- khoá lạc quan
created_at timestamptz NOT NULL,    -- keyset, partition
created_by text NOT NULL,           -- ai tạo
updated_at timestamptz NOT NULL,    -- đồng bộ CDC
updated_by text NOT NULL
```

### Ghi nhớ
- Danh sách truy vấn kèm tần suất, p95 trước ERD.
- `status` là máy trạng thái, không phải chuỗi tự do.
- Cột đếm cập nhật nguyên tử: `SET n = n + 1`.
- NoSQL càng phải bắt đầu từ access pattern.
### Điểm phỏng vấn
- Bắt đầu thiết kế schema thế nào? → Liệt kê truy vấn, tần suất, mục tiêu độ trễ.
- Cột tham chiếu 1–1 đặt đâu? → Bảng sinh sau: `payment_txn.order_id` + `UNIQUE`.
- Có bỏ foreign key không? → Mặc định giữ; bỏ khi khác shard, service.
### Lỗi thường gặp
- Mở công cụ vẽ ERD kéo ra mười cái hộp trước khi có truy vấn.
- Đọc số đếm lên Java, cộng một, ghi lại: mất cập nhật.
- Kiểm tra cha bằng `SELECT` rồi `INSERT` không khoá: lọt dòng mồ côi.
::::

## 1. Vấn đề

Blog nhiều tác giả, schema chuẩn 3NF. Feed "20 bài mới nhất của tác giả ở Singapore" chạy 63 ms, mục tiêu p95 < 50 ms ở 300 req/s. Không index nào phục vụ trọn, vì nó lọc ở `author` mà sắp ở `post`.

## 2. Ý chính

Schema là thứ khó sửa nhất. Như xây kho hàng: biết hàng nào lấy nhiều nhất mới đặt kệ đúng chỗ.

Quy trình: (1) **liệt kê truy vấn và lệnh ghi** kèm tần suất, độ trễ mục tiêu; (2) gom trường thành bảng, chọn khoá; (3) review normalization.

| Loại bảng | Ví dụ | Đặc điểm |
| --- | --- | --- |
| **Entity**: có danh tính và lifecycle | `author`, `post`, `booking` | `status` là máy trạng thái; đủ cột kỹ thuật |
| **Relation**: nối N–M | `post_tag (post_id, tag_id)` | composite primary key, chỉ cần `created_at` |
| **Support**: dữ liệu phụ 1–N | `post_revision` | foreign key về entity cha |
| **Config**: danh mục ít đổi | `country`, `currency` | đọc nhiều, cache ở app, khoá tự nhiên |

### 2.1 Normalize hay denormalize? Giữ FK hay bỏ?

| Quyết định | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Normalize** (mặc định) | lọc và sắp cùng bảng, dữ liệu nguồn hay đổi | truy vấn nóng lọc ở bảng A, sắp ở bảng B |
| **Cột dư thừa** (`post.author_country`) | truy vấn nóng đã đo; nguồn ít đổi; có đồng bộ và đối soát | "cho nhanh" khi chưa đo |
| **Giữ FK** (mặc định) | cùng database, cùng service; nhớ index cột FK | khác shard, khác service, dùng gh-ost |

Chi phí thật của FK là **khoá trên dòng cha**: InnoDB khoá `S` bản ghi cha tới hết transaction insert dòng con, nên mọi `UPDATE` vào cha phải chờ; PostgreSQL chỉ chặn xoá hoặc đổi khoá. Bỏ FK mà kiểm bằng `SELECT` rồi `INSERT` thì race tạo **dòng mồ côi**.

Cột đếm cập nhật nguyên tử: `SET comment_count = comment_count + 1`.

## 3. Áp dụng: table template cho entity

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

Mỗi cột một việc; không cần thì bỏ. Với 1–1, **entity sinh sau giữ tham chiếu tới entity sinh trước** kèm `UNIQUE`.

::::deep[Đo trên PostgreSQL và Spring Data auditing]
Q1 trên 100.000 tác giả, 2 triệu bài (PostgreSQL 16):

| Cách | Quốc gia | Buffer đọc | Thời gian |
| --- | --- | --- | --- |
| JOIN, lọc ở `author` | `VN` (60% tác giả) | đọc 32 bài | 0,2 ms |
| JOIN, lọc ở `author` | `SG` (0,1%) | 125.000 | **63 ms** |
| `post.author_country` + index `(author_country, created_at)` | `SG` | **23** | 0,074 ms |

PostgreSQL đi ngược index `post (created_at)` và kiểm từng tác giả; với `SG` phải đọc ~41.000 bài mới gom đủ 20 dòng. Độ trễ phụ thuộc giá trị tham số.

- **Spring Data auditing**: `@CreatedDate`, `@LastModifiedDate` cần `@EntityListeners(AuditingEntityListener.class)` và `@EnableJpaAuditing`; `@CreatedBy` cần thêm bean `AuditorAware<T>`. Thiếu mảnh nào thì cột `null` mà không báo lỗi; `UPDATE` viết tay bằng `@Modifying` cũng bỏ qua auditing.
- **`ON DELETE CASCADE`** có thể kéo hàng triệu dòng trong một transaction; dữ liệu lớn thì soft delete hoặc xoá theo batch.
- **NoSQL** cũng bắt đầu từ access pattern, chỉ khác là dữ liệu gom theo cách đọc ngay từ đầu.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh DDL, migration Flyway, trigger `updated_at`, job đối soát.

**Tự kiểm:**

- [ ] Có danh sách truy vấn với tần suất và p95 trước khi có bảng.
- [ ] Mỗi cột dư thừa có truy vấn đã đo, một cơ chế đồng bộ và job đối soát.
- [ ] FK có index; bỏ FK thì có lý do (khác shard, gh-ost, tranh khoá đo được).

## 5. Bài tập

### Bài 1: Đọc sự cố khoá trên dòng cha

MySQL 8.4. Merchant lớn nhận 2.000 đơn/phút; mỗi đơn insert `order` (FK tới `merchant`) trong transaction dài ~300 ms. Job cập nhật `merchant.last_order_at` liên tục lỗi 1205 (lock wait timeout) và có deadlock. AI đề xuất "tăng `innodb_lock_wait_timeout` lên 120". Chẩn đoán và đề xuất.

::::deep[Lời giải Bài 1]
- **Chẩn đoán:** InnoDB khoá `S,REC_NOT_GAP` dòng `merchant` tới hết mỗi transaction insert đơn. Luôn có đơn chưa commit, nên `UPDATE merchant` không bao giờ lấy được khoá X. Tăng timeout chỉ làm job treo lâu hơn.
- **Ngay:** rút ngắn transaction đặt đơn (bỏ I/O ra ngoài); chuyển `last_order_at` sang bảng riêng `merchant_stats`, không phải dòng cha của FK.
- **Cân nhắc:** nếu tranh khoá vẫn đo được sau khi tách, bỏ FK `order → merchant` và bù bằng job tìm dòng mồ côi. Trên PostgreSQL, `UPDATE` không đổi khoá chạy ngay, không có vấn đề này.
::::

### Bài 2: Cột đếm bình luận: trigger hay cùng transaction?

AI thêm trigger `AFTER INSERT ON comment` cập nhật `post.comment_count = comment_count + 1`, ghi "nhất quán tuyệt đối". Bài viết hot nhận 200 bình luận/giây. Có vấn đề gì? Chọn cách khác khi nào?

::::deep[Lời giải Bài 2]
- Nhất quán thì đúng, nhưng mọi insert bình luận cùng tranh khoá dòng `post` hot: 200 bình luận/giây xếp hàng trên một dòng. Trigger còn là logic ẩn, khó debug, và không chạy khi xoá mềm nếu quên `AFTER UPDATE`.
- Ít bài hot: cùng transaction (`SET comment_count = comment_count + 1`) rõ ràng hơn trigger.
- Bài hot: event bất đồng bộ (outbox) gom theo lô mỗi vài giây, chấp nhận lệch vài giây; hoặc chia counter thành N dòng rồi cộng khi đọc. Luôn có job đối soát `count(*)`.
::::

## Tóm tắt

- Danh sách truy vấn có trước bảng.
- Bốn loại bảng: entity, relation, support, config.
- Normalize làm nền; denormalize chỗ đo được, có đồng bộ và đối soát.
- Giữ FK mặc định; nhớ InnoDB khoá `S` dòng cha.
- Entity có cột kỹ thuật; bảng chỉ thêm thì không có `updated_*`.

Đọc tiếp: [Phần 2: Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view).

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
