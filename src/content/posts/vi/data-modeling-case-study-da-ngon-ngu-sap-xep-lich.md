---
title: "Case study data modeling: đa ngôn ngữ, sắp xếp, lịch phòng, lịch hẹn, tag và báo cáo"
description: "Sáu bài toán mô hình hoá dữ liệu hay gặp, mỗi bài có ràng buộc, phương án, lựa chọn và lỗi thường gặp, kèm SQL đã chạy trên PostgreSQL 16 và MySQL 8.4: bản dịch, thứ tự kéo thả, lịch trống homestay, sự kiện lặp qua DST, tag và đếm click."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [data-modeling, i18n-schema, fractional-indexing, availability-calendar, recurring-events, approximate-count]
---

> Cụm bài **Data modeling**: [1. Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template) · [2. Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view) · **3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo**

Bài này áp dụng quy trình ở [bài 1](/posts/quy-trinh-data-modeling-va-table-template) vào sáu bài toán nhỏ hay gặp khi phỏng vấn senior, nơi cái "đúng" nằm ở trade-off chứ không ở cú pháp. Mỗi case study theo nhịp: **đề bài và giả định → phương án → lựa chọn → chỗ hỏng → tóm tắt**. SQL đã chạy trên PostgreSQL 16 (vài chỗ trên MySQL 8.4); con số là của lab, máy khác sẽ khác nhưng tỉ lệ giữ nguyên.

Nên đọc trước: [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) và [Các loại index ngoài B-tree](/posts/cac-loai-index-gin-gist-lsm-bitmap) (GIN, GiST, exclusion constraint).

## 1. Nội dung đa ngôn ngữ

**Đề bài.** Chức danh tuyển dụng hiển thị bằng nhiều ngôn ngữ. Thêm ngôn ngữ không được đổi schema, có ngôn ngữ dự phòng (fallback) khi thiếu bản dịch, tìm được theo tên đã dịch. Giả định 200.000 dòng, 2–3 ngôn ngữ mỗi dòng, đọc nhiều hơn ghi rất nhiều.

| Phương án | Thêm ngôn ngữ | Đọc một dòng | Tìm theo bản dịch | Ràng buộc |
| --- | --- | --- | --- | --- |
| A. Cột JSON `{"vi": ..., "en": ...}` | Không đổi schema | Không JOIN | Expression index hoặc GIN | Chỉ CHECK |
| B. Bảng dịch `(entity_id, locale, value)` | Không đổi schema | JOIN, fallback cần `DISTINCT ON` | Một index `(locale, value)` | NOT NULL, FK, metadata |
| C. Mỗi ngôn ngữ một cột | **Đổi schema** | Đơn giản nhất | Index thường | Đầy đủ |

Slide gợi ý phương án A. Kiểm tra trên PostgreSQL:

```sql
CREATE TABLE job_title (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code  text NOT NULL UNIQUE,
  title jsonb NOT NULL CHECK (title ? 'en')   -- luôn có bản dự phòng
);
SELECT code, coalesce(title->>'ja', title->>'en') FROM job_title WHERE id IN (1, 3);
--  job-1 | Engineer 1        job-3 | エンジニア 3

CREATE INDEX job_title_vi  ON job_title ((title->>'vi'));                 -- 6,2 MB
CREATE INDEX job_title_gin ON job_title USING gin (title jsonb_path_ops); -- 25 MB
```

Lab: `title->>'vi' = ...` dùng expression index, `title @> '{"vi": ...}'` dùng GIN, insert thiếu `en` bị CHECK chặn. Phương án B trên cùng dữ liệu: 466.666 dòng, 60 MB (A kèm hai index: 68 MB), fallback bằng `DISTINCT ON (j.id) ... ORDER BY j.id, (t.locale = 'ja') DESC`.

MySQL 8.4 index trường JSON bằng generated column `AS (title->>'$.vi') STORED` hoặc functional index `((CAST(title->>'$.en' AS CHAR(200)) COLLATE utf8mb4_bin))`; lab cho thấy `WHERE title->>'$.en' = ...` viết trơn vẫn dùng được functional index.

:::tradeoff[Cột JSON bản dịch hay bảng dịch riêng]{level=senior}
- **Cột JSON** (slide gợi ý): không JOIN, thêm ngôn ngữ không đổi schema. Hợp khi ít trường, chủ yếu hiển thị, chỉ tìm ở một hai ngôn ngữ (mỗi ngôn ngữ một expression index). Không biết bản dịch nào đã cũ.
- **Bảng dịch** `(entity_id, locale, field, value)`: đủ ràng buộc, có metadata từng bản dịch (version nguồn, trạng thái duyệt), một index cho mọi ngôn ngữ. Đổi lại là JOIN và fallback dài hơn. Hợp khi có quy trình dịch.
- **Mỗi ngôn ngữ một cột**: chỉ khi tập ngôn ngữ nhỏ và cố định.
- Full-text đa ngôn ngữ (tách từ, bỏ dấu) thì đẩy sang search engine.
:::

## 2. Thứ tự kéo thả trong to-do list

**Đề bài.** Kéo thả để sắp xếp lại task. Đọc theo thứ tự phải rẻ (`ORDER BY` trên index), mỗi lần kéo chỉ ghi **một dòng**. Giả định 10–1.000 task mỗi danh sách.

Đánh số 1, 2, 3 thì chèn giữa phải dời mọi dòng phía sau. Slide đánh số **có khoảng trống** (1000, 1500, 2000, 3000), vị trí mới là trung điểm `(trên + dưới) / 2`; khi hai số kề nhau (1000 và 1001) hết chỗ thì slide đổi sang số thực. Một vòng lặp Java chia đôi liên tục cho thấy số thực chỉ dời vấn đề đi một đoạn: giữa 1000 và 2000 có 53 trung điểm `double` khác nhau, giữa 1000 và 1001 chỉ 43 (52 bit định trị, mỗi lần chia đôi tốn một bit).

| Phương án | Ghi mỗi lần kéo | Khi hết chỗ | Ghi chú |
| --- | --- | --- | --- |
| Số nguyên có khoảng trống + đánh số lại | 1 dòng | Đánh số lại cả danh sách | Đủ cho danh sách nhỏ |
| Khoá chuỗi (fractional indexing, kiểu LexoRank) | 1 dòng | Không hết, chỉ dài dần | Cần collation `"C"` |
| Linked list (`prev_id`) | 2–3 dòng | Không áp dụng | Đọc theo thứ tự cần đệ quy |

Đánh số lại là một câu `UPDATE ... FROM (SELECT id, row_number() OVER (ORDER BY pos) * 1000 ...)` sau khi `SELECT ... FOR UPDATE` cả danh sách; ràng buộc `UNIQUE (list_id, pos)` khai báo `DEFERRABLE INITIALLY DEFERRED` để chịu được trùng tạm thời giữa câu lệnh (lab: 1000, 1001, 1250, 2000 thành 1000, 2000, 3000, 4000).

**Khoá chuỗi.** Vị trí là chuỗi so sánh theo thứ tự từ điển; giữa hai chuỗi luôn có chuỗi thứ ba. Cài đặt Java 21 với chữ số base-36:

```java
static final String DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

/** Khoá nằm giữa a và b; a == null là đầu danh sách, b == null là cuối. */
static String between(String a, String b) {
    if (a == null) a = "";
    if (b != null && a.compareTo(b) >= 0) throw new IllegalArgumentException(a + " >= " + b);
    StringBuilder out = new StringBuilder();
    for (int i = 0; ; i++) {
        int lo = i < a.length() ? DIGITS.indexOf(a.charAt(i)) : 0;
        int hi = (b != null && i < b.length()) ? DIGITS.indexOf(b.charAt(i)) : DIGITS.length();
        if (hi - lo > 1) return out.append(DIGITS.charAt((lo + hi) / 2)).toString();
        out.append(DIGITS.charAt(lo));
        if (hi > lo) b = null;   // đã nhỏ hơn tiền tố của b
    }
}
// between(null, null) = "i", between("i", "r") = "m", between("i", "j") = "ii", between("z", null) = "zi"
```

Chữ số cuối luôn là trung điểm của khoảng rộng ≥ 2 nên không bao giờ là `'0'`, nhờ vậy luôn chèn được trước mọi khoá. Kiểm thử: 100.000 lần chèn ngẫu nhiên giữ đúng thứ tự, khoá dài nhất 8 ký tự; nhưng 10.000 lần chèn **cùng một chỗ** đẩy khoá lên 2.001 ký tự. Vì vậy LexoRank thật vẫn có job cân bằng lại khi khoá quá dài.

:::pitfall[Đổi vị trí sang số thực không giải quyết được việc hết chỗ khi sắp xếp]{level=senior}
Khi hết số nguyên giữa hai vị trí, đổi sang `FLOAT`/`DOUBLE` chỉ thêm khoảng 40–50 lần chia đôi (lab: 43 lần giữa 1000 và 1001) trước khi hai task trùng vị trí, và thứ tự hỏng mà không báo lỗi. Cách đúng: phát hiện hết chỗ rồi đánh số lại cả danh sách trong một transaction, hoặc dùng khoá chuỗi (fractional indexing) kèm job cân bằng lại khi khoá dài quá ngưỡng.
:::

:::pitfall[Khoá thứ tự dạng chuỗi phải so sánh theo collation "C"]{level=mid}
Fractional indexing dựa vào thứ tự byte (`'0' < '9' < 'a' < 'z'`), giống `String.compareTo` trong Java. Collation ngôn ngữ có quy tắc riêng về hoa thường và ký tự đặc biệt, nên database và ứng dụng có thể sắp ra hai thứ tự khác nhau. Khai báo `rank text COLLATE "C"` (PostgreSQL) hoặc `ascii_bin` (MySQL), và chỉ dùng chữ thường và số trong khoá.
:::

## 3. Lịch trống của homestay

**Đề bài.** Mỗi homestay có lịch theo ngày: còn trống không, giá bao nhiêu (cuối tuần, lễ khác giá). Truy vấn chính: "homestay nào trống đủ 3 đêm từ 24/12" và "đặt 3 đêm này". Giả định 10.000 homestay, đặt trước tối đa một năm.

Slide chọn **mỗi (homestay, ngày) một dòng**, sinh sẵn 365 dòng khi tạo homestay: kiểm tra hay đổi giá một ngày đều chỉ chạm một dòng.

Bảng `homestay_availability(homestay_id, stay_date, price, status, booking_id)` có khoá chính `(homestay_id, stay_date)` và `status` thuộc `OPEN | BOOKED | BLOCKED`.

```sql
-- job hằng ngày nối dài cửa sổ, chạy lại bao nhiêu lần cũng được
INSERT INTO homestay_availability (homestay_id, stay_date, price)
SELECT h.id, d::date, h.base_price
FROM homestay h, generate_series(current_date, current_date + 365, interval '1 day') d
ON CONFLICT (homestay_id, stay_date) DO NOTHING;
```

10.000 × 365 = 3,65 triệu dòng, 367 MB; 100.000 homestay thì cỡ 3,6 GB, nên chuyển ngày đã qua sang bảng lịch sử. Tìm phòng trống không dùng được khoá chính (cột đầu là `homestay_id`): Parallel Seq Scan, 139 ms. Thêm partial covering index chỉ chứa ngày trống:

```sql
CREATE INDEX ha_open_by_date ON homestay_availability (stay_date, homestay_id)
  INCLUDE (price) WHERE status = 'OPEN';

SELECT homestay_id, sum(price) AS total
FROM homestay_availability
WHERE stay_date >= '2026-12-24' AND stay_date < '2026-12-27' AND status = 'OPEN'
GROUP BY homestay_id HAVING count(*) = 3 LIMIT 20;
-- Index Only Scan using ha_open_by_date, 5 ms
```

**Đặt phòng** là một câu UPDATE có điều kiện trong transaction, rồi kiểm tra số dòng (lab viết trong khối `DO` với `GET DIAGNOSTICS n = ROW_COUNT`, khác 3 thì `RAISE EXCEPTION`):

```sql
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';    -- phải đúng 3 dòng, nếu không thì ROLLBACK
```

Lab hai session: session 1 đặt 24–26/12, ngủ 2 giây rồi commit; session 2 đặt cùng ba đêm, chờ khoá dòng, rồi đánh giá lại `status = 'OPEN'` trên phiên bản mới và cập nhật **0 dòng**. Session thứ ba đặt 26–28/12 (trùng một đêm) cập nhật 2 dòng, thấy `2 <> 3` và rollback; đêm 27, 28 vẫn `OPEN`. Trong Java: so giá trị trả về của `executeUpdate`, sai thì ném exception để `@Transactional` rollback.

:::pitfall[Đặt nhiều đêm mà không kiểm tra số dòng cập nhật sẽ giữ phòng lẻ]{level=mid}
UPDATE có điều kiện `status = 'OPEN'` trên khoảng ngày an toàn khi đồng thời (dòng bị khoá, điều kiện được đánh giá lại sau khi transaction kia commit), nhưng nếu một đêm đã bị đặt thì câu lệnh vẫn thành công với ít dòng hơn. Không so số dòng với số đêm thì booking giữ 2 trên 3 đêm. Luôn kiểm tra row count bằng đúng số đêm, sai thì rollback.
:::

:::tradeoff[Lịch theo từng ngày hay khoảng ngày với exclusion constraint]{level=senior}
- **Mỗi ngày một dòng** (slide): đọc và sửa giá từng ngày dễ, chặn đặt trùng bằng UPDATE có điều kiện. Tốn dòng (homestay × 365), cần job nối cửa sổ và dọn ngày cũ; đặt 30 đêm là khoá 30 dòng.
- **Booking lưu `daterange`** + `EXCLUDE USING gist (homestay_id WITH =, stay WITH &&)` trên PostgreSQL: database tự chặn hai booking giao nhau, không sinh trước gì; giá đặc biệt lưu thưa thành khoảng ghi đè. Đổi lại "ngày nào trống" phải tính từ các khoảng, và MySQL không có tính năng này.
- Chọn mỗi ngày một dòng khi giá, trạng thái đổi theo ngày và cần hiện lịch tháng; chọn khoảng khi chủ yếu chặn trùng (phòng họp, xe thuê).
:::

## 4. Lịch hẹn lặp lại

**Đề bài.** Sự kiện có giờ bắt đầu, kết thúc, có thể lặp hằng ngày, hằng tuần; màn hình chính là "sự kiện của tôi tuần này". Người dùng ở nhiều múi giờ, sự kiện có thể lặp vô hạn.

Slide đề xuất **sinh sẵn khung giờ** vào bảng `time_slots` (giờ địa phương bắt đầu, kết thúc, múi giờ): truy vấn theo tuần chỉ còn là range scan. Cần bổ sung: lưu **quy tắc lặp** (RRULE của iCalendar) để sinh tiếp khi hết cửa sổ, lưu **ngoại lệ** (buổi bị dời, huỷ), và xử lý **giờ mùa hè (DST)**.

Bảng `recurring_event` giữ định nghĩa chuỗi: `tz` (ID IANA như `'Europe/Berlin'`), `first_local_start timestamp` (giờ địa phương, không offset), `duration`, `rrule` (`'FREQ=WEEKLY;BYDAY=MO'`) và `materialized_until`. Các buổi đã sinh nằm ở:

```sql
CREATE TABLE event_occurrence (
  event_id bigint NOT NULL REFERENCES recurring_event(id),
  original_local_start timestamp NOT NULL,  -- định danh buổi trong chuỗi
  start_at timestamptz NOT NULL,
  end_at   timestamptz NOT NULL,
  owner_id bigint NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',    -- ACTIVE | CANCELLED
  is_exception boolean NOT NULL DEFAULT false,
  PRIMARY KEY (event_id, original_local_start)
);
CREATE INDEX occ_owner_time ON event_occurrence (owner_id, start_at);
```

**Bẫy DST.** Họp 9:00 thứ Hai giờ Berlin từ 15/3/2027; ngày 28/3/2027 Berlin chuyển sang giờ mùa hè.

```sql
-- Sai: cộng 7 ngày vào thời điểm UTC
SELECT ts AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamptz '2027-03-15 08:00+00', timestamptz '2027-04-05 08:00+00', interval '7 days') ts;
-- 09:00, 09:00, 10:00, 10:00   ← từ 29/3 lệch sang 10 giờ

-- Đúng: cộng 7 ngày theo giờ địa phương rồi mới đổi sang UTC
SELECT l AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamp '2027-03-15 09:00', timestamp '2027-04-05 09:00', interval '7 days') l;
-- 08:00Z, 08:00Z, 07:00Z, 07:00Z   ← luôn 09:00 ở Berlin
```

Cùng lịch ở `Asia/Ho_Chi_Minh` (không DST) luôn là 02:00Z, nên lỗi không lộ ra khi test ở Việt Nam. Biên khác: 02:30 ngày 28/3 không tồn tại ở Berlin, PostgreSQL đổi thành 01:30Z (03:30 giờ mùa hè).

**Ngoại lệ.** Dời buổi 5/4 sang thứ Ba 14:00 là sửa `start_at`, giữ `original_local_start`, bật `is_exception`; huỷ buổi 12/4 là `status = 'CANCELLED'`. Job sinh tiếp (cửa sổ 6–12 tháng, ghi `materialized_until`) dùng `ON CONFLICT ... DO NOTHING` nên không ghi đè ngoại lệ; sửa "buổi này và các buổi sau" là tách chuỗi thành hai.

**Truy vấn theo tuần** (tuần theo múi giờ người xem):

```sql
SELECT * FROM event_occurrence
WHERE owner_id = 7 AND status = 'ACTIVE'
  AND start_at <  timestamp '2027-04-12 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh'
  AND end_at   >  timestamp '2027-04-05 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh'
  AND start_at >= timestamp '2027-04-05 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '1 day';
```

Chỉ với điều kiện giao khoảng, `Index Cond` chỉ có `start_at <` nên quét lại mọi buổi trong quá khứ; dòng cuối thêm cận dưới "đầu tuần trừ độ dài tối đa của sự kiện" để range scan có hai đầu.

:::pitfall[Sinh sự kiện lặp bằng cách cộng 7 ngày vào thời điểm UTC làm lệch giờ khi qua DST]{level=senior}
Lịch lặp được định nghĩa theo giờ địa phương ("9 giờ thứ Hai ở Berlin"), không theo thời điểm tuyệt đối. Cộng `interval '7 days'` vào `timestamptz` UTC thì sau ngày chuyển giờ mùa hè buổi họp lệch sang 10:00. Lưu giờ địa phương (`timestamp` không offset) cùng **ID múi giờ IANA** (không lưu offset `+07:00`), sinh từng buổi theo giờ địa phương rồi mới đổi bằng `AT TIME ZONE tz`. Test với múi giờ có DST; Việt Nam không có DST nên test ở đây luôn xanh. Nền tảng ở [Ngày giờ trong backend](/posts/datetime-timezone-cho-backend).
:::

## 5. Gắn tag

**Đề bài.** Một bài viết nhiều tag. Hai truy vấn: (1) tag của một bài, (2) bài có một tag; (1) chạy nhiều hơn hẳn. Giả định 300.000 bài, 2.000 tag, 4 tag mỗi bài, một tag phổ biến (20% số bài).

Slide nêu hai lời giải: bảng N–N `post_tag`, và (PostgreSQL) cột `tags text[]` với inverted index GIN. Lab dựng cả hai trên cùng dữ liệu:

| Truy vấn | N–N (`post_tag` + `tag`) | Mảng `tags` + GIN |
| --- | --- | --- |
| Tag của bài 4242 | Index Only Scan + Nested Loop, 0,07 ms | Đọc một dòng theo PK, 0,01 ms |
| 20 bài mới nhất có tag hiếm (626 bài) | 1,3 ms | 1,1 ms |
| Đếm bài có cả hai tag | JOIN hai lần hoặc `HAVING` | `tags @> ARRAY['tag1','tag777']`, Bitmap Index Scan, 0,3 ms |
| Đổi tên tag phổ biến (60.472 bài) | Sửa 1 dòng `tag`, 2 ms | Viết lại 60.472 dòng `post`, 297 ms |
| Dung lượng | `post_tag` 146 MB | GIN 4,3 MB (+ mảng trong `post`) |

Với tag hiếm có `ORDER BY created_at DESC LIMIT 20`, planner không dùng GIN mà đi lùi trên index `created_at` rồi lọc mảng (bỏ 8.660 dòng); GIN chỉ phát huy khi lọc theo nhiều tag.

:::tradeoff[Bảng N–N hay cột mảng với GIN cho tag]{level=senior}
- **Bảng N–N** `post_tag(post_id, tag_id)`: có FK, đổi tên tag sửa một dòng, đếm bài mỗi tag bằng index `(tag_id, post_id)`, chạy trên mọi database. Đổi lại đọc tag của bài cần JOIN và bảng phụ lớn.
- **Cột mảng + GIN** (PostgreSQL): đọc tag là đọc một dòng, lọc nhiều tag gọn bằng `@>`/`&&`, index nhỏ. Đổi lại không có FK (tag gõ sai vẫn vào), đổi tên tag phải viết lại mọi bài chứa nó, GIN làm ghi chậm hơn.
- Ưu tiên "(1) nhiều hơn (2)" hợp với mảng **nếu** tag gần như bất biến hoặc lưu `tag_id int[]` thay vì tên. Tag có vòng đời (đổi tên, gộp, kiểm duyệt) thì N–N là nguồn sự thật, mảng chỉ là bản phi chuẩn hoá để đọc nhanh.
:::

## 6. Báo cáo: tổng số click trong ngày

**Đề bài.** Dashboard hiện tổng click 24 giờ qua; hai yêu cầu kéo nhau là thời gian phản hồi và độ chính xác. Giả định 2 triệu click mỗi ngày, bảng giữ 3 ngày (6 triệu dòng), dashboard mở hàng trăm lần mỗi phút.

| Cách | Lab | Độ chính xác | Độ trễ dữ liệu |
| --- | --- | --- | --- |
| `count(*)` theo khoảng có index | 180–270 ms, tăng theo lượng click | Chính xác | Không trễ |
| Bảng tổng hợp theo phút (upsert, cron) | Cộng 1.440 dòng: 1,2 ms | Chính xác tới phút đã chốt | Tới 1 phút |
| Materialized view theo giờ | Refresh 351 ms, đọc 0,2 ms | Tới lần refresh | Theo lịch refresh |
| Stream processing (Kafka Streams, Flink) | Không chạy | Tuỳ semantics | Vài giây |
| Ước lượng từ statistics | Gần như miễn phí | Tuỳ độ mới của statistics | Tới lần `ANALYZE` sau |

```sql
CREATE TABLE click_per_minute (minute timestamptz PRIMARY KEY, clicks bigint NOT NULL);

-- job mỗi phút, idempotent: tổng hợp lại 5 phút gần nhất để bắt click đến muộn
INSERT INTO click_per_minute
SELECT date_trunc('minute', clicked_at), count(*) FROM click
WHERE clicked_at >= :current_minute - interval '5 minutes' AND clicked_at < :current_minute
GROUP BY 1
ON CONFLICT (minute) DO UPDATE SET clicks = EXCLUDED.clicks;

SELECT sum(clicks) FROM click_per_minute WHERE minute >= now() - interval '24 hours';
```

`REFRESH MATERIALIZED VIEW CONCURRENTLY` (không chặn người đọc) cần unique index; MySQL không có materialized view.

:::til[Planner đã biết gần đúng số dòng, miễn phí]{level=mid}
`SELECT reltuples FROM pg_class WHERE relname = 'click'` trả 6.000.048 cho bảng 6 triệu dòng; `EXPLAIN` câu lọc 24 giờ ước lượng `rows=1998926` so với thực tế 2.000.000 (sai 0,05%). Điều kiện: statistics phải mới (trước khi `ANALYZE`, planner đoán 30.000 dòng). `TABLE_ROWS` của InnoDB sai số lớn hơn nhiều.
:::

:::pitfall[HyperLogLog đếm số phần tử khác nhau, không đếm tổng click]{level=mid}
Slide xếp HyperLogLog vào nhóm ước lượng cho bài tổng click, nhưng HLL giải bài khác: **đếm số giá trị khác nhau** (bao nhiêu người đã click) với vài KB bộ nhớ, sai số khoảng 1%. Tổng click là bộ đếm cộng dồn, cộng chính xác theo phút đã rẻ. Đếm khác nhau mới đắt: lab `count(DISTINCT user_id)` trên 2 triệu click mất 384 ms và không cộng dồn được giữa các phút; sketch HLL (Redis `PFADD`/`PFCOUNT`, extension `hll`) thì gộp được.
:::

## Tổng kết: "tận dụng JSON" nên hiểu thế nào

Slide chốt ba ý: tận dụng JSON; chuẩn hoá *và* phi chuẩn hoá chứ không chọn một; sinh sẵn khung thời gian khi cần truy vấn theo thời điểm. Hai ý sau đứng vững qua các case study, ý đầu nên thu hẹp: JSON hợp với dữ liệu **đọc cùng nhau, ít ràng buộc, cấu trúc hay đổi** (bản dịch hiển thị, thuộc tính mở rộng, payload đối tác); không hợp với dữ liệu **cần ràng buộc, JOIN, cập nhật từng phần hay đổi tên** (tag có vòng đời, tiền, trạng thái quy trình). Trường JSON nào lọt vào `WHERE` thì cần expression index hoặc generated column, và nên tự hỏi vì sao nó chưa là một cột.

## Bài tập

### Bài 1: Kéo thả trong Kanban nhiều cột

**Đề.** Thẻ nằm trong các cột (To do, Doing, Done), kéo trong cùng cột hoặc sang cột khác, an toàn khi hai người kéo cùng lúc.

**Lời giải.**

```sql
CREATE TABLE card (
  id bigint PRIMARY KEY,
  column_id bigint NOT NULL,
  rank text COLLATE "C" NOT NULL,
  version int NOT NULL DEFAULT 0,
  UNIQUE (column_id, rank)
);
-- thẻ 9 sang cột 3, giữa hai thẻ rank 'i' và 'r', client đã thấy version 5
UPDATE card SET column_id = 3, rank = :newRank, version = version + 1
WHERE id = 9 AND version = 5;      -- 0 dòng: thẻ đã bị người khác di chuyển
```

Server tự tính `newRank = between("i", "r")` từ hai thẻ hàng xóm, không tin rank client gửi. `version` chặn hai người kéo cùng một thẻ; `UNIQUE (column_id, rank)` chặn hai thẻ rơi vào cùng khe (tính lại, thử lại một lần). Job nền cân bằng lại cột có rank dài quá 20 ký tự.

### Bài 2: Đặt phòng họp không trùng giờ

**Đề.** Đặt phòng họp theo khoảng giờ bất kỳ, không trùng với booking khác của cùng phòng, booking đã huỷ không tính.

**Lời giải.** Không có giá theo ngày, chỉ cần chặn giao nhau, nên dùng khoảng và exclusion constraint:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE room_booking (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id bigint NOT NULL,
  during tstzrange NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',
  EXCLUDE USING gist (room_id WITH =, during WITH &&) WHERE (status = 'ACTIVE')
);
INSERT INTO room_booking (room_id, during) VALUES (1, '[2027-01-05 09:00+07, 2027-01-05 10:00+07)');
INSERT INTO room_booking (room_id, during) VALUES (1, '[2027-01-05 09:30+07, 2027-01-05 11:00+07)');
-- ERROR 23P01: conflicting key value violates exclusion constraint
```

Lab: booking 10:00–11:00 nối tiếp ngay được nhờ khoảng nửa mở `[)`, booking trùng giờ nhưng `CANCELLED` cũng vào được. Ứng dụng bắt mã `23P01` và trả 409 Conflict. Trên MySQL: khoá dòng `room` bằng `SELECT ... FOR UPDATE`, kiểm tra giao nhau rồi insert.

## Câu hỏi phỏng vấn

### Junior

:::interview[Lưu nội dung đa ngôn ngữ thế nào?]{level=junior}
Cột JSON bản dịch trong cùng bảng (không JOIN, thêm ngôn ngữ không đổi schema) hoặc bảng dịch `(entity_id, locale, value)` (đủ ràng buộc, một index cho mọi ngôn ngữ). Luôn có ngôn ngữ dự phòng.
:::

:::interview[Vì sao đánh số thứ tự có khoảng trống (1000, 2000) thay vì 1, 2, 3?]{level=junior}
Chèn giữa chỉ cập nhật một dòng (lấy trung điểm) thay vì dời mọi dòng phía sau. Hết khe thì đánh số lại hoặc dùng khoá chuỗi.
:::

:::interview[Vì sao không tính tổng click bằng count(*) mỗi lần mở dashboard?]{level=junior}
Chi phí tăng theo số click (lab: 2 triệu click khoảng 200 ms) mà dashboard mở liên tục. Tổng hợp trước theo phút thì mỗi lần đọc chỉ cộng 1.440 dòng, đổi lại trễ tới một phút.
:::

### Mid

:::interview[Đặt 3 đêm homestay thế nào để không bị đặt trùng?]{level=mid}
Một UPDATE có điều kiện `status = 'OPEN'` trên ba ngày trong transaction, kiểm tra đúng 3 dòng bị cập nhật, sai thì rollback. Transaction đến sau chờ khoá dòng rồi đánh giá lại điều kiện và không cập nhật được dòng nào.
:::

:::interview[Lưu thời gian của sự kiện lặp lại thế nào?]{level=mid}
Lưu giờ địa phương, ID múi giờ IANA và RRULE; sinh các buổi trong một cửa sổ thành dòng có `start_at timestamptz` để truy vấn. Không lưu offset cố định vì DST làm offset đổi giữa các buổi.
:::

:::interview[Cột mảng tag với GIN có nhược điểm gì so với bảng N–N?]{level=mid}
Không có FK, đổi tên tag phải viết lại mọi dòng chứa nó (lab: 297 ms so với 2 ms), GIN làm ghi chậm hơn, gắn chặt với PostgreSQL. Hợp khi tag gần như bất biến và đọc chiếm đa số.
:::

### Senior

:::interview[Slide đề xuất đổi cột thứ tự sang float khi hết chỗ giữa hai số nguyên. Bạn review thế nào?]{level=senior}
Float chỉ thêm khoảng 40–50 lần chia đôi ở cùng một chỗ (52 bit định trị), sau đó thứ tự hỏng âm thầm. Đề xuất: phát hiện hết khe rồi đánh số lại trong transaction, hoặc khoá chuỗi theo collation "C" với unique constraint và job cân bằng lại.
:::

:::interview[Lịch trống homestay: mỗi ngày một dòng hay lưu khoảng ngày?]{level=senior}
Mỗi ngày một dòng khi giá, trạng thái đổi theo ngày và cần lịch tháng; tốn dòng và cần job nối cửa sổ. Khoảng với exclusion constraint (PostgreSQL) khi chủ yếu chặn giao nhau; không sinh trước nhưng tính ngày trống khó hơn.
:::

:::interview[Đếm số người dùng khác nhau đã click trong 30 ngày với hàng tỉ click thế nào?]{level=senior}
Đếm khác nhau chính xác không cộng dồn được giữa các ngày và tốn bộ nhớ theo số người dùng. HyperLogLog: mỗi ngày một sketch vài KB, gộp 30 sketch được ước lượng sai số khoảng 1%. Cần chính xác thì chạy job batch.
:::

:::interview[Khi nào bạn chọn cột JSON thay vì thêm bảng hoặc cột?]{level=senior}
Khi dữ liệu đọc cùng nhau, ít ràng buộc, cấu trúc hay đổi. Trường nào bắt đầu vào `WHERE`, JOIN, cần ràng buộc hay cập nhật riêng thì tách thành cột hoặc bảng; tạm thời dùng generated column hoặc expression index.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| fallback locale | /ˈfɔːlbæk ləʊˈkɑːl/ | ngôn ngữ dự phòng | "If there's no Japanese translation, we fall back to English." |
| fractional indexing | /ˈfrækʃənl ˈɪndeksɪŋ/ | khoá vị trí luôn chèn được ở giữa | "Fractional indexing means a reorder touches exactly one row." |
| floating-point precision | /ˈfləʊtɪŋ pɔɪnt prɪˈsɪʒn/ | độ chính xác số thực | "Doubles run out of precision after about fifty midpoints." |
| availability calendar | /əˌveɪləˈbɪləti ˈkælɪndə/ | lịch còn trống | "We store one availability row per listing per night." |
| conditional update | /kənˈdɪʃənl ˈʌpdeɪt/ | cập nhật có điều kiện | "Booking is one conditional update, and we check the row count." |
| exclusion constraint | /ɪkˈskluːʒn kənˈstreɪnt/ | ràng buộc cấm giao nhau | "An exclusion constraint makes overlapping bookings impossible." |
| recurrence rule | /rɪˈkʌrəns ruːl/ | quy tắc lặp | "We keep the recurrence rule and materialize six months of occurrences." |
| daylight saving time | /ˈdeɪlaɪt ˈseɪvɪŋ taɪm/ | giờ mùa hè | "Adding seven days in UTC breaks across a daylight saving change." |
| rollup table | /ˈrəʊlʌp ˈteɪbl/ | bảng tổng hợp sẵn | "The dashboard reads a per-minute rollup instead of raw clicks." |
| distinct count | /dɪˈstɪŋkt kaʊnt/ | số giá trị khác nhau | "HyperLogLog is for distinct counts, not for totals." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
