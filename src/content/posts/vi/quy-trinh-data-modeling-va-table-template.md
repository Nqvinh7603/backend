---
title: "Quy trình data modeling: access pattern, loại bảng, khoá ngoại và table template"
description: "Thiết kế schema bắt đầu từ truy vấn chứ không từ bảng: bốn loại bảng, khi nào phi chuẩn hoá, giữ hay bỏ khoá ngoại (kèm thí nghiệm khoá dòng cha trên PostgreSQL 16 và MySQL 8.4), đặt cột tham chiếu ở đâu và một table template với cột kỹ thuật."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [data-modeling, access-patterns, foreign-key, denormalization, audit-columns]
---

> Cụm bài **Data modeling**: **1. Quy trình data modeling** · [2. Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view) · [3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

Schema là thứ khó sửa nhất trong một hệ thống backend. Code sai thì deploy lại trong mười phút; schema sai thì phải migrate hàng trăm triệu dòng trong khi hệ thống vẫn chạy. Bài này đi qua nửa đầu quy trình mình dùng để ra một schema: bắt đầu từ truy vấn, phân loại bảng, quyết định chuẩn hoá hay không, giữ hay bỏ khoá ngoại, đặt cột tham chiếu ở đâu, và một table template chung. [Phần 2](/posts/json-ddl-online-kieu-du-lieu-va-view) nói về cột JSON, thay đổi schema không downtime, chọn kiểu dữ liệu và view; [phần 3](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich) áp dụng tất cả vào sáu bài toán cụ thể. Mọi con số trong bài được chạy thật trên PostgreSQL 16 và MySQL 8.4 (Docker, laptop Apple Silicon), nên chỉ nên đọc như tỉ lệ, không phải benchmark.

Nên đọc trước: [chuẩn hoá 1NF–5NF](/posts/database-phan-2) cho lý thuyết dạng chuẩn, [index và EXPLAIN](/posts/database-phan-3) cho composite index.

## 1. Quy trình: bắt đầu từ access pattern, không phải từ bảng

Quy trình gồm ba giai đoạn, và thứ tự là quan trọng:

1. **Phân tích**: yêu cầu rõ ràng, **danh sách truy vấn (access pattern)** kèm tần suất và độ trễ mong muốn, schema hiện có (nếu đang sửa hệ thống cũ), và một danh sách trường sơ bộ.
2. **Mô hình hoá**: gom trường thành bảng, gán trường cho bảng, tinh chỉnh, chọn khoá và quan hệ.
3. **Toàn vẹn dữ liệu**: review, rồi quyết định chuẩn hoá đến đâu và phi chuẩn hoá chỗ nào.

Sai lầm phổ biến là nhảy thẳng vào bước 2: mở công cụ vẽ ERD, kéo ra mười cái hộp. Bảng vẽ ra trông hợp lý nhưng không ai biết nó có trả lời nhanh được câu hỏi quan trọng nhất của sản phẩm hay không.

### Ví dụ: nền tảng blog nhiều tác giả

Trước khi vẽ bảng, viết ra các truy vấn:

| # | Truy vấn | Tần suất | Mục tiêu |
| --- | --- | --- | --- |
| Q1 | Feed: 20 bài mới nhất của tác giả thuộc một quốc gia | 300 req/s | p95 < 50 ms |
| Q2 | Chi tiết bài viết kèm số bình luận | 1.000 req/s | p95 < 20 ms |
| Q3 | Dashboard tác giả: các bài của tôi, mới nhất trước | 20 req/s | p95 < 200 ms |
| W1 | Đăng bài | 5 req/s | p95 < 300 ms |
| W2 | Thêm bình luận | 50 req/s | p95 < 100 ms |

Danh sách trường sơ bộ sau đó tự gom thành nhóm (tác giả, bài viết, bình luận), và bảng hiện ra từ các nhóm đó. Bảng truy vấn còn cho thấy sớm hai điều mà ERD không cho thấy: Q1 lọc theo thuộc tính của **tác giả** nhưng sắp xếp theo thuộc tính của **bài viết**, dấu hiệu cần phi chuẩn hoá (mục 3 có số đo); Q2 đọc gấp 20 lần W2 ghi, nên đáng có một cột đếm bình luận. Mục tiêu độ trễ là tiêu chí để biết khi nào "đủ tốt".

:::pitfall[Vẽ ERD trước khi liệt kê truy vấn thì schema chỉ đúng về mặt hình thức]{level=mid}
Một ERD chuẩn 3NF có thể vẫn không phục vụ được truy vấn quan trọng nhất của sản phẩm, ví dụ feed "bài mới nhất của tác giả ở quốc gia X" cần lọc ở bảng tác giả nhưng sắp xếp ở bảng bài viết, nên không có index nào phục vụ trọn vẹn. Trước khi vẽ bảng, viết danh sách truy vấn và lệnh ghi chính, mỗi dòng có tần suất và mục tiêu độ trễ (ví dụ 300 req/s, p95 < 50 ms). Danh sách đó là tiêu chí nghiệm thu cho schema và là đầu vào để chọn index.
:::

## 2. Entity, ERD và bốn loại bảng

**Entity** là thứ có **danh tính** (một id không đổi suốt đời) và **vòng đời** (thường thể hiện bằng cột `status`). Một bài viết là entity: nó được tạo, đăng, ẩn, xoá. Một quốc gia trong danh mục thì không có vòng đời đáng kể; nó là dữ liệu cấu hình.

Coi `status` là một **máy trạng thái** chứ không phải một chuỗi tự do:

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PUBLISHED: publish
  PUBLISHED --> HIDDEN: moderator hides
  HIDDEN --> PUBLISHED: restore
  DRAFT --> DELETED: delete
  PUBLISHED --> DELETED: delete
  DELETED --> [*]
```

Database giữ được tập giá trị hợp lệ (`CHECK (status IN (...))` hoặc enum, xem [enum trong database và API](/posts/enum-trong-database-va-api)); chuyển trạng thái nào hợp lệ thì thường kiểm ở tầng domain, kèm điều kiện trong câu `UPDATE ... WHERE status = 'DRAFT'` để hai request đồng thời không cùng chuyển.

ERD vẽ entity và quan hệ giữa chúng. Slide dùng ký pháp Chen (hộp, hình thoi, oval) với ví dụ sinh viên N–M lớp học, lớp N–1 giáo viên; thực tế ký pháp crow's foot (Mermaid `erDiagram`) gọn và gần với bảng hơn.

Sau khi có entity, mọi bảng trong schema thuộc một trong bốn loại:

| Loại bảng | Vai trò | Ví dụ | Đặc điểm |
| --- | --- | --- | --- |
| Entity | Đối tượng nghiệp vụ có vòng đời | `author`, `post`, `booking` | Có `status`, `version`, cột audit |
| Relation | Nối quan hệ N–M | `post_tag (post_id, tag_id)` | Khoá chính ghép, thường không có id riêng |
| Support | Dữ liệu phụ của một entity, tách ra vì 1–N hoặc vì lớn | `post_revision`, `author_address` | Có khoá ngoại về entity cha |
| Config | Danh mục ít đổi | `country`, `currency`, `system_config` | Đọc nhiều, cache được, thường khoá tự nhiên |

Phân loại này hữu ích khi đặt quy ước: entity table dùng template đầy đủ (mục 5), relation table chỉ cần `created_at`, config table hợp với khoá tự nhiên (`country_code char(2)`) và cache ở tầng ứng dụng.

## 3. Chuẩn hoá hay phi chuẩn hoá: một khung quyết định

Lý thuyết dạng chuẩn đã có ở [bài chuẩn hoá](/posts/database-phan-2). Ở đây chỉ cần nhớ hai mặt:

- **Chuẩn hoá** tách bảng lớn thành bảng nhỏ có quan hệ: ít trùng lặp, toàn vẹn tốt. Đổi lại schema phức tạp hơn, phải JOIN, và có những truy vấn **không index nào phục vụ trọn**.
- **Phi chuẩn hoá** gộp bảng hoặc thêm dữ liệu dư thừa: đọc nhanh hơn, đánh index được trên tổ hợp cột vốn nằm ở hai bảng. Đổi lại tốn chỗ và phải tự giữ nhất quán.

Ý "không index nào phục vụ trọn" là chỗ hay bị bỏ qua. Lấy Q1 ở mục 1 với 100.000 tác giả, 2 triệu bài viết, quốc gia `SG` chỉ chiếm 0,1% tác giả:

```sql
-- Chuẩn hoá: lọc ở author, sắp xếp ở post
SELECT p.post_id, p.title
FROM post p JOIN author a USING (author_id)
WHERE a.country = 'SG'
ORDER BY p.created_at DESC LIMIT 20;
```

PostgreSQL chọn đi ngược index `post (created_at)` và kiểm từng tác giả: với `VN` (60% tác giả) chỉ cần đọc 32 bài là đủ 20 kết quả, **0,2 ms**. Với `SG` nó phải đọc khoảng 41.000 bài và 125.000 buffer mới gom đủ 20 dòng, **63 ms**. Cùng một câu SQL, độ trễ phụ thuộc vào giá trị tham số.

Thêm cột dư thừa `author_country` vào `post` và một index `(author_country, created_at)`:

```sql
SELECT post_id, title FROM post
WHERE author_country = 'SG'
ORDER BY created_at DESC LIMIT 20;
-- Index Scan Backward using post_country_created_idx
-- Buffers: 23, Execution Time: 0.074 ms
```

Từ 125.000 buffer xuống 23. Cái giá: khi một tác giả đổi quốc gia, phải cập nhật mọi bài của họ.

:::tradeoff[Chuẩn hoá hay thêm cột dư thừa để phục vụ một truy vấn nóng]{level=senior}
- **Giữ chuẩn hoá** khi truy vấn không nóng, hoặc điều kiện lọc và sắp xếp nằm cùng một bảng, hoặc dữ liệu nguồn đổi thường xuyên.
- **Thêm cột dư thừa** khi một truy vấn nóng lọc ở bảng A nhưng sắp xếp ở bảng B: chỉ khi hai cột nằm cùng bảng mới có composite index phục vụ trọn. Đo trên PostgreSQL 16 với 2 triệu bài viết: feed theo quốc gia hiếm từ 63 ms (125.000 buffer) xuống 0,07 ms (23 buffer).
- Điều kiện để phi chuẩn hoá an toàn: dữ liệu nguồn ít đổi (quốc gia của tác giả), có một cơ chế đồng bộ duy nhất (cùng transaction, trigger hoặc event), và có job đối soát định kỳ.
- Slide kết luận đúng: không phải "chuẩn hoá hoặc phi chuẩn hoá" mà là chuẩn hoá làm nền, phi chuẩn hoá có chủ đích ở vài chỗ đo được.
:::

### Giữ cột đếm nhất quán

Q2 cần số bình luận. Có ba cách giữ `comment_count` trên bảng bài viết:

| Cách | Nhất quán | Chi phí |
| --- | --- | --- |
| Cùng transaction: `SET comment_count = comment_count + 1` | Mạnh | Mọi chỗ ghi phải nhớ; dòng hot bị tranh khoá |
| Trigger trong database | Mạnh | Logic ẩn, khó debug (bài tập 2) |
| Event bất đồng bộ (outbox, Kafka) | Cuối cùng | Có độ trễ; cần idempotency và đối soát |

:::pitfall[Đọc số đếm lên Java, cộng một rồi ghi lại sẽ mất cập nhật]{level=mid}
Code kiểu `post.setCommentCount(post.getCommentCount() + 1); repository.save(post)` là read-modify-write: hai request đồng thời cùng đọc 10 và cùng ghi 11, mất một lượt. Cập nhật nguyên tử trong SQL (`SET comment_count = comment_count + 1`) để database khoá dòng, hoặc dùng `@Version` để một request thất bại và thử lại.
:::

## 4. Khoá ngoại: giữ hay bỏ

Slide nêu quan điểm cá nhân của tác giả: **bỏ ràng buộc khoá ngoại, kiểm tra ở tầng ứng dụng**, vì database phải kiểm tra khoá cha mỗi lần ghi bảng con, schema phức tạp hơn, ứng dụng phải phân tích exception để biết lý do lỗi, và backup/restore phải theo thứ tự. Slide cũng nhắc một ý đúng: **khoá ngoại (constraint) khác cột tham chiếu**; bỏ constraint thì cột `customer_id` vẫn còn và vẫn cần index.

Quan điểm này phổ biến ở các công ty dùng MySQL sharding, nhưng không nên áp dụng mặc định. Kiểm tra tồn tại chỉ là một lần tra index khoá chính bảng cha, thường nằm sẵn trong RAM; Spring đã dịch lỗi thành `DataIntegrityViolationException` có tên constraint; `pg_dump` và `mysqldump` đã lo thứ tự. Chi phí thật nằm ở **khoá trên dòng cha**.

### Khoá trên dòng cha: PostgreSQL và InnoDB khác nhau

Thí nghiệm: phiên A mở transaction, insert một đơn hàng của khách 1 rồi chưa commit. Phiên B làm các thao tác trên dòng khách 1 với `lock_timeout = 1s`.

| Thao tác của phiên B | PostgreSQL 16 | MySQL 8.4 (InnoDB) |
| --- | --- | --- |
| `UPDATE customer SET name = ...` (không đổi khoá) | Chạy ngay (0,7 ms) | **Bị chặn**, hết 1 giây thì lỗi 1205 |
| `DELETE FROM customer WHERE id = 1` | Bị chặn | Bị chặn |
| `UPDATE customer SET id = 10` | Bị chặn | Bị chặn |

PostgreSQL khoá dòng cha ở mức `FOR KEY SHARE`, chỉ xung đột với thao tác đổi hoặc xoá khoá. InnoDB đặt khoá `S,REC_NOT_GAP` trên bản ghi cha (thấy rõ trong `performance_schema.data_locks`), xung đột với **mọi** `UPDATE` vào dòng đó.

:::pitfall[Trong InnoDB, insert bảng con chặn cả UPDATE không liên quan trên dòng cha]{level=senior}
Khi insert hoặc update một dòng con có khoá ngoại, InnoDB đặt shared lock (`S,REC_NOT_GAP`) lên bản ghi cha tới hết transaction, nên mọi `UPDATE` vào dòng cha, kể cả cột không liên quan như `last_login_at`, phải chờ (thử trên MySQL 8.4: lỗi 1205 sau `innodb_lock_wait_timeout`). Với dòng cha nóng, ví dụ một merchant nhận hàng nghìn đơn mỗi phút, đây là nguồn chờ khoá và deadlock. PostgreSQL chỉ khoá `FOR KEY SHARE`, không chặn cập nhật cột thường.
:::

### Kiểm tra ở ứng dụng có race condition

Bỏ FK và "kiểm tra ở app" thường được viết là `SELECT` xem khách có tồn tại không, rồi `INSERT`. Thí nghiệm trên PostgreSQL, bảng đơn hàng không có FK: phiên A `BEGIN`, thấy khách 2 tồn tại, ngủ 2 giây; trong lúc đó phiên B xoá khách 2 và commit; phiên A insert đơn hàng cho khách 2 và commit thành công. Kết quả là một đơn hàng mồ côi. Làm lại với bảng có FK: phiên B xoá được (A chưa insert), nhưng lệnh insert của A bị từ chối với `violates foreign key constraint`. Muốn kiểm tra ở app mà đúng, phải khoá dòng cha (`SELECT ... FOR SHARE`), tức là tự viết lại đúng thứ FK đã làm sẵn.

:::tradeoff[Giữ ràng buộc khoá ngoại hay kiểm tra ở tầng ứng dụng]{level=senior}
- **Giữ FK** khi các bảng nằm trong cùng một database và cùng một service sở hữu: database đảm bảo không có dòng mồ côi kể cả khi có bug, script tay hay race condition. Index cột khoá ngoại (PostgreSQL không tự tạo).
- **Bỏ FK** khi bảng cha và con nằm ở hai shard, hai database hay hai service khác nhau (không thể có FK), khi bảng rất lớn cần công cụ migrate online như gh-ost (không hỗ trợ bảng có FK), hoặc khi khoá dòng cha của InnoDB gây tranh chấp đo được.
- Bỏ FK thì phải bù: kiểm tra có khoá (`SELECT ... FOR SHARE`) hoặc chấp nhận và dọn bằng job tìm dòng mồ côi định kỳ, thêm cảnh báo khi số dòng mồ côi khác 0.
- Cẩn thận với `ON DELETE CASCADE`: một lệnh xoá có thể kéo theo hàng triệu dòng trong một transaction. Với dữ liệu lớn, ưu tiên soft delete hoặc xoá theo batch như bài [xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan).
:::

### Cột tham chiếu đặt ở bảng nào

Bài toán trên slide: use case **đặt hàng** tạo một order rồi tạo một giao dịch thanh toán; use case **quyên góp** chỉ tạo một giao dịch, không có order. Order và giao dịch quan hệ 1–1. Đặt cột tham chiếu ở đâu?

Câu trả lời: đặt `order_id` trong bảng giao dịch. Quy tắc chung: **entity sinh ra sau giữ tham chiếu tới entity sinh ra trước**.

```sql
CREATE TABLE orders (
  order_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL,
  total      bigint NOT NULL,
  status     text   NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payment_txn (
  txn_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  purpose     text   NOT NULL CHECK (purpose IN ('ORDER', 'DONATION')),
  order_id    bigint REFERENCES orders,          -- NULL với quyên góp
  campaign_id bigint,                             -- chỉ có với quyên góp
  amount      bigint NOT NULL CHECK (amount > 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((purpose = 'ORDER') = (order_id IS NOT NULL)),
  UNIQUE (order_id)                               -- giữ quan hệ 1–1
);
```

Lý do:

- Khi tạo order, giao dịch chưa tồn tại; đặt `txn_id` trong `orders` buộc phải insert với cột rỗng rồi update lại.
- Thêm loại giao dịch mới (nạp ví, hoàn tiền) không đụng tới bảng `orders`: bảng gốc ổn định, bảng sinh sau mở rộng. Đó là ý "tốt cho khả năng mở rộng" của slide.
- `UNIQUE (order_id)` giữ 1–1; bỏ nó là thành 1–N (thanh toán nhiều lần) mà không đổi cột.

## 5. Table template: cột nghiệp vụ và cột kỹ thuật

Slide đề xuất mỗi bảng entity có hai nhóm cột:

- **Nghiệp vụ**: id, các cột riêng (gom theo nhóm ý nghĩa), `status`, và một cột `data` JSON cho thuộc tính phụ.
- **Kỹ thuật**: `version`, `created_at`, `created_by`, `updated_at`, `updated_by`.

Phiên bản PostgreSQL của template:

```sql
CREATE TABLE app_user (
  user_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- nghiệp vụ
  name       varchar(100) NOT NULL,
  birth_date date,
  status     text NOT NULL DEFAULT 'ACTIVE'
             CHECK (status IN ('ACTIVE', 'LOCKED', 'CLOSED')),
  data       jsonb NOT NULL DEFAULT '{}',
  -- kỹ thuật
  version    int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
```

Mỗi cột kỹ thuật có một mục đích cụ thể:

| Cột | Để làm gì |
| --- | --- |
| `version` | Khoá lạc quan: `WHERE id = ? AND version = ?`, 0 dòng nghĩa là có người sửa trước |
| `created_at` | Sắp xếp, phân trang keyset, partition theo thời gian |
| `created_by`, `updated_by` | Ai (người dùng, admin, service, job) đã tạo, sửa |
| `updated_at` | Đồng bộ tăng dần sang hệ khác (CDC, search index) |

Slide dùng `age SMALLINT` trong ví dụ; lưu `birth_date` thì đúng hơn vì tuổi đổi mỗi năm. MySQL có `ON UPDATE CURRENT_TIMESTAMP(3)` để tự cập nhật `updated_at`; PostgreSQL không có, cần trigger `BEFORE UPDATE` (bài tập 1 có code) hoặc để ORM làm.

Phía Spring Boot 3, JPA và Spring Data lo phần lớn cột kỹ thuật:

```java
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
public abstract class AuditableEntity {

    @Version
    private int version;

    @CreatedDate
    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @CreatedBy
    @Column(nullable = false, updatable = false)
    private String createdBy;

    @LastModifiedDate
    @Column(nullable = false)
    private Instant updatedAt;

    @LastModifiedBy
    @Column(nullable = false)
    private String updatedBy;
}

@Configuration
@EnableJpaAuditing
class AuditConfig {
    @Bean
    AuditorAware<String> auditorAware() {
        // người dùng đăng nhập, hoặc tên service/job khi chạy nền
        return () -> Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
                .map(Authentication::getName)
                .or(() -> Optional.of("system"));
    }
}
```

:::til[Spring Data auditing cần cả @EnableJpaAuditing lẫn AuditorAware]{level=mid}
`@CreatedDate` và `@LastModifiedDate` chỉ được điền khi entity có `@EntityListeners(AuditingEntityListener.class)` và ứng dụng bật `@EnableJpaAuditing`; `@CreatedBy`, `@LastModifiedBy` cần thêm bean `AuditorAware<T>`. Thiếu mảnh nào thì cột vẫn `null` mà không báo lỗi, tới khi `NOT NULL` ở database bắt được. Auditing chỉ chạy qua `EntityManager`: `UPDATE` viết tay bằng `@Modifying @Query` hay JDBC không cập nhật `updated_at`, nên trigger ở database là lưới an toàn tốt.
:::

Template không áp dụng máy móc cho mọi bảng. Bảng chỉ thêm, không sửa (sổ cái, log sự kiện) không cần `updated_at` hay `version`; bảng relation chỉ cần `created_at`. Cột `data` JSON trong template có những giới hạn riêng, xem [phần 2](/posts/json-ddl-online-kieu-du-lieu-va-view). Soft delete (`deleted_at`) là một quyết định riêng, có cái giá với unique index và mọi truy vấn, xem [soft delete](/posts/database-phan-3).

## 6. Ngoài quan hệ: mô hình NoSQL cũng bắt đầu từ access pattern

Phần này không có trong slide, mình thêm để đối chiếu. Với database quan hệ, bạn có thể chuẩn hoá trước rồi thêm index và phi chuẩn hoá sau, vì SQL trả lời được truy vấn bất kỳ. Với key-value hay document store (DynamoDB, Cassandra, MongoDB), **truy vấn không được thiết kế trước thì gần như không trả lời được**:

- Cassandra, DynamoDB: mỗi truy vấn chính thường có một bảng (hoặc một index) với partition key và sort key chọn đúng cho nó; dữ liệu được nhân bản giữa các bảng. "Single-table design" của DynamoDB đặt nhiều loại entity vào một bảng, phân biệt bằng tiền tố khoá (`AUTHOR#42`, `POST#2026-11-18#981`) để một lần đọc lấy được cả cụm.
- MongoDB: nhúng (embed) dữ liệu luôn đọc cùng nhau và có giới hạn số lượng (địa chỉ của user); tham chiếu (reference) dữ liệu tăng không giới hạn (bình luận của bài viral).

Bảng access pattern ở mục 1 vì vậy không phải thủ tục hình thức: với NoSQL nó chính là schema.

## Bài tập

### Bài 1: Áp table template vào schema đặt vé máy bay

**Đề (diễn đạt lại):** bài tập về nhà của slide là thiết kế schema đặt vé máy bay theo table template. Schema đầy đủ đã có ở [bài thiết kế database đặt vé](/posts/thiet-ke-database-dat-ve-may-bay) và [bài booking, sổ cái](/posts/dat-ve-may-bay-booking-ledger-lich-su), nên ở đây làm phần còn thiếu: áp template cho ba bảng `flight`, `booking`, `entry` và giải thích cột kỹ thuật nào hợp, cột nào không.

**Lời giải** (chạy trên PostgreSQL 16):

```sql
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only, % is not allowed', TG_TABLE_NAME, TG_OP;
END $$;

-- booking: aggregate root, có data jsonb cho thuộc tính phụ theo kênh bán
CREATE TABLE booking (
  booking_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_code char(6)     NOT NULL UNIQUE,
  user_id      bigint      NOT NULL,
  status       text        NOT NULL DEFAULT 'PENDING_PAYMENT',
  total_amount bigint      NOT NULL CHECK (total_amount >= 0),
  currency     char(3)     NOT NULL DEFAULT 'VND',
  data         jsonb       NOT NULL DEFAULT '{}',
  version      int         NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   text        NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   text        NOT NULL
);
CREATE TRIGGER booking_touch BEFORE UPDATE ON booking
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- entry: bút toán sổ cái, chỉ thêm
CREATE TABLE entry (
  entry_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  txn_id     bigint      NOT NULL,
  account_id bigint      NOT NULL,
  amount     bigint      NOT NULL CHECK (amount <> 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text        NOT NULL
);
CREATE TRIGGER entry_append_only BEFORE UPDATE OR DELETE ON entry
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
```

Kiểm tra: tạo booking với `version = 0`; service thanh toán `UPDATE ... SET status = 'PAID', version = version + 1 ... WHERE booking_id = 1 AND version = 0` trả 1 dòng; một request cũ cũng điều kiện `version = 0` trả **0 dòng** (bị phát hiện sửa chồng); `updated_at` đã lớn hơn `created_at` nhờ trigger. `UPDATE entry` bị từ chối với `entry is append-only, UPDATE is not allowed`.

Giải thích từng quyết định:

- `flight` (DDL giống bảng gốc, thêm `version`, `created_*`, `updated_*` và trigger `touch_updated_at`, không in lại ở đây): đủ bộ cột kỹ thuật vì giờ bay bị nhân viên vận hành và job đồng bộ lịch bay sửa, `updated_by` trả lời câu "ai đổi giờ chuyến VN213". Không có cột `data`: thuộc tính chuyến bay ổn định và đều cần lọc.
- `booking`: đủ bộ, và `data jsonb` hợp lý cho thông tin theo kênh bán (mã đại lý, UTM, thiết bị) vốn thưa và không lọc. `version` là bắt buộc vì booking bị nhiều bên sửa (khách, service thanh toán, job hết hạn). `created_by` có vẻ trùng `user_id` nhưng không trùng: booking có thể do nhân viên tổng đài tạo hộ.
- `entry`: chỉ `created_at`, `created_by`. Sổ cái không bao giờ sửa: sai thì ghi bút toán đảo. Không có `updated_*` hay `version` vì chúng ngầm cho phép sửa; trigger chặn `UPDATE`, `DELETE` biến quy ước thành ràng buộc. Ở production nên thêm `REVOKE UPDATE, DELETE` cho role của ứng dụng.

### Bài 2: Cột đếm bình luận bằng trigger

**Đề:** giữ `article.comment_count` luôn bằng số bình luận thật, kể cả khi nhiều request ghi đồng thời và có người insert bằng SQL tay.

**Lời giải** (chạy trên PostgreSQL 16):

```sql
CREATE TABLE article (
  article_id    bigint PRIMARY KEY,
  title         text NOT NULL,
  comment_count int  NOT NULL DEFAULT 0 CHECK (comment_count >= 0)
);
CREATE TABLE comment (
  comment_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  article_id bigint NOT NULL REFERENCES article,
  body       text   NOT NULL
);
CREATE INDEX ON comment (article_id);

CREATE FUNCTION sync_comment_count() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE article SET comment_count = comment_count + 1 WHERE article_id = NEW.article_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE article SET comment_count = comment_count - 1 WHERE article_id = OLD.article_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER comment_count_sync AFTER INSERT OR DELETE ON comment
  FOR EACH ROW EXECUTE FUNCTION sync_comment_count();
```

Kết quả: 5 insert, 1 delete thì `comment_count = 4` khớp `count(*)`. Thêm 8 phiên song song mỗi phiên 25 insert: 204 khớp 204, vì `UPDATE ... + 1` khoá dòng bài viết và tuần tự hoá các lượt cộng.

Lần chạy đầu, hàm không có `SET search_path` trong khi bảng nằm ở một schema riêng, và mọi insert từ phiên khác lỗi `relation "article" does not exist`: tên không kèm schema được tìm theo `search_path` của **phiên gọi**. Luôn ghim `search_path` trong hàm trigger. Ngoài ra mọi bình luận của một bài khoá cùng một dòng `article`; bài viral cần đếm theo slot hoặc event cộng theo lô, kèm job đối soát `count(*)` với cột đếm.

## Câu hỏi phỏng vấn

### Junior

:::interview[Entity khác bảng config thế nào?]{level=junior}
Entity có danh tính và vòng đời, thường có `status` thay đổi theo thời gian (đơn hàng, bài viết). Bảng config là danh mục ít đổi, không có vòng đời đáng kể (quốc gia, tiền tệ), hợp với khoá tự nhiên và cache ở tầng ứng dụng.
:::

:::interview[Khoá ngoại khác cột tham chiếu thế nào?]{level=junior}
Cột tham chiếu (`customer_id`) là dữ liệu: nó lưu id của dòng cha. Khoá ngoại là một ràng buộc database đặt lên cột đó để đảm bảo giá trị luôn trỏ tới một dòng cha tồn tại. Bỏ ràng buộc thì cột vẫn còn và vẫn cần index nếu có truy vấn đi theo nó.
:::

:::interview[Bảng relation cho quan hệ N–M thường có khoá chính thế nào?]{level=junior}
Khoá chính ghép từ hai khoá ngoại, ví dụ `post_tag (post_id, tag_id)`, vừa chống trùng cặp vừa phục vụ truy vấn theo cột đầu. Thêm một index `(tag_id, post_id)` nếu cần truy vấn chiều ngược lại. Thường chỉ cần thêm `created_at`, không cần đủ table template.
:::

### Mid

:::interview[Bạn bắt đầu thiết kế schema cho một tính năng mới thế nào?]{level=mid}
Viết danh sách truy vấn và lệnh ghi chính trước, mỗi cái có tần suất và mục tiêu độ trễ. Từ danh sách trường gom thành entity, phân loại bảng (entity, relation, support, config), chuẩn hoá làm nền, rồi kiểm từng truy vấn nóng xem có index phục vụ được không; chỗ nào không thì cân nhắc phi chuẩn hoá có chủ đích.
:::

:::interview[Cột tham chiếu của quan hệ 1–1 giữa order và giao dịch thanh toán nên đặt ở bảng nào?]{level=mid}
Ở bảng sinh ra sau, tức `payment_txn.order_id`, kèm `UNIQUE` để giữ 1–1. Khi tạo order chưa có giao dịch nên không phải insert rồi update; thêm loại giao dịch mới (quyên góp không có order) không phải đổi bảng `orders`.
:::

:::interview[Vì sao read-modify-write một cột đếm trong Java là sai?]{level=mid}
Hai request đọc cùng giá trị, cùng cộng một và cùng ghi, nên mất một lượt (lost update). Sửa bằng cập nhật nguyên tử `SET count = count + 1` trong SQL, hoặc khoá lạc quan với `@Version` để một bên thất bại và thử lại.
:::

:::interview[Khi nào bạn thêm cột dư thừa vào một bảng đã chuẩn hoá?]{level=mid}
Khi một truy vấn nóng lọc ở bảng này nhưng sắp xếp ở bảng kia, nên không composite index nào phục vụ trọn. Ví dụ feed bài viết theo quốc gia của tác giả: thêm `author_country` vào `post` và index `(author_country, created_at)` giảm từ 125.000 buffer xuống 23. Điều kiện: dữ liệu nguồn ít đổi, một cơ chế đồng bộ duy nhất, và job đối soát.
:::

### Senior

:::interview[Bạn có bỏ ràng buộc khoá ngoại không?]{level=senior}
Mặc định giữ khi các bảng cùng một database và một service sở hữu: chi phí kiểm tra chỉ là một lần tra index, đổi lại không bao giờ có dòng mồ côi. Bỏ khi bảng cha con nằm ở shard hay service khác, khi cần công cụ migrate như gh-ost, hoặc khi khoá shared của InnoDB trên dòng cha gây tranh chấp đo được. Bỏ thì phải có kiểm tra có khoá hoặc job tìm dòng mồ côi; kiểm tra kiểu `SELECT` rồi `INSERT` không khoá có race condition.
:::

:::interview[Insert dòng con có khoá ngoại ảnh hưởng gì tới dòng cha?]{level=senior}
InnoDB đặt shared lock trên bản ghi cha tới hết transaction, nên mọi `UPDATE` vào dòng cha, kể cả cột không liên quan, phải chờ. PostgreSQL chỉ khoá `FOR KEY SHARE`, chặn xoá và đổi khoá nhưng không chặn cập nhật cột thường. Với dòng cha nóng trên MySQL, đây là nguồn chờ khoá và deadlock.
:::

:::interview[Bảng sổ cái có nên dùng đủ table template không?]{level=senior}
Không. Sổ cái chỉ thêm: sai thì ghi bút toán đảo, không sửa. Chỉ cần `created_at`, `created_by`; bỏ `updated_*` và `version` vì chúng ngầm cho phép sửa. Biến quy ước thành ràng buộc bằng trigger chặn `UPDATE`, `DELETE` và `REVOKE` quyền đó khỏi role ứng dụng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| access pattern | /ˈækses ˈpætərn/ | cách dữ liệu được đọc, ghi | "I list the access patterns with their frequency before I draw a single table." |
| entity | /ˈentəti/ | đối tượng có danh tính và vòng đời | "An entity has an identity and a lifecycle, usually modeled as a status column." |
| lookup table | /ˈlʊkʌp ˈteɪbl/ | bảng danh mục, cấu hình | "Countries live in a lookup table with a natural key." |
| denormalize | /diːˈnɔːrməlaɪz/ | phi chuẩn hoá | "We denormalized the author's country onto posts so one index serves the feed." |
| referential integrity | /ˌrefəˈrenʃl ɪnˈteɡrəti/ | toàn vẹn tham chiếu | "Foreign keys give us referential integrity even when someone runs a manual script." |
| orphan row | /ˈɔːrfn roʊ/ | dòng mồ côi | "Without the constraint, the race left an orphan row." |
| audit columns | /ˈɔːdɪt ˈkɑːləmz/ | cột ai tạo, ai sửa, khi nào | "Every entity table gets audit columns: created_at, created_by, updated_at, updated_by." |
| optimistic locking | /ˌɑːptɪˈmɪstɪk ˈlɑːkɪŋ/ | khoá lạc quan | "The version column gives us optimistic locking without holding row locks." |
| append-only | /əˈpend ˈoʊnli/ | chỉ thêm, không sửa | "Ledger entries are append-only, so they don't need updated_at." |
| state machine | /steɪt məˈʃiːn/ | máy trạng thái | "I treat the status column as a state machine and guard each transition in the UPDATE." |
| foreign key constraint | /ˈfɔːrən kiː kənˈstreɪnt/ | ràng buộc khoá ngoại | "Dropping the foreign key constraint doesn't remove the reference column." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
