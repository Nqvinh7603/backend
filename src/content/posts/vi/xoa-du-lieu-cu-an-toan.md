---
title: "Cron job dọn dữ liệu: xoá theo batch, archive và partition"
description: "Vì sao một câu DELETE hàng triệu dòng làm hại database, xoá theo batch mỗi batch một transaction, archive trước khi xoá, DROP PARTITION, quan sát job và một job purge hoàn chỉnh với Spring."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [batch-delete, soft-delete, data-archiving, partitioning, dead-mans-switch]
---

> Cụm bài **Cron job**: [1. Biểu thức cron và @Scheduled](/posts/cron-job) · **2. Xoá dữ liệu cũ an toàn**

Hệ thống **xoá mềm** (soft delete: đổi `status` thành `INACTIVE` thay vì xoá dòng) nên bảng phình mãi, index to ra, query và backup chậm dần. Bài này chỉ cách viết cron job **backup rồi xoá cứng** dòng `INACTIVE` quá X tháng mà không làm hại database production. Lên lịch (biểu thức cron, `@Scheduled`, ShedLock, idempotency) đã có ở [phần 1](/posts/cron-job).

:::summary
- Không xoá hàng triệu dòng bằng một câu `DELETE`: transaction dài, lock lâu, WAL/binlog dồn, replica trễ.
- Xoá theo batch 500–5000 dòng, mỗi batch một transaction ngắn, nghỉ ngắn giữa các batch.
- Archive và xoá trong **cùng transaction**: không dòng nào bị xoá mà chưa backup.
- Cần index cho điều kiện lọc, ví dụ `(status, updated_at)`; không có thì mỗi batch là một full scan.
- Đánh đổi: xoá theo batch dùng được cho mọi bảng nhưng vẫn tốn WAL và lock; `DROP PARTITION` gần như tức thì nhưng bảng phải partition theo thời gian.
- Bẫy số 1: job **không chạy** thì không có log lỗi nào. Cần dead man's switch: alert khi quá 25 giờ chưa thành công.
- Job chạy "mỗi năm một lần" lỡ một lần là chờ 12 tháng; chạy hàng đêm với điều kiện theo dữ liệu thì tự bù.

**Hình dung:** dọn kho bằng cách chở từng xe nhỏ ra bãi lưu trữ, mỗi chuyến ghi sổ xong mới đi chuyến sau; không chặn cổng kho cả ngày để chở một chuyến khổng lồ.
:::

::::sheet
### Vì sao không xoá một phát
Một câu `DELETE` hàng triệu dòng là một **transaction rất dài**, và cả database trả giá cho nó.

- Lock các dòng lâu, chặn giao dịch khác
- WAL/binlog dồn, **replica bị trễ**, có thể đầy đĩa
- PostgreSQL để lại dead tuple; InnoDB phình undo log
- Lỗi giữa chừng là rollback toàn bộ

### Vòng lặp xoá theo batch
Lặp "lấy N id, archive, xoá, commit, nghỉ" tới khi hết dòng. Mỗi **batch** 500–5000 dòng, một transaction ngắn dưới vài giây.

```mermaid
flowchart TD
  Q["Lấy tối đa N id"] --> E{"Còn dòng?"}
  E -->|"không"| D["Log, metric, nhả lock"]
  E -->|"có"| A["Copy sang archive"]
  A --> X["Xoá N dòng"]
  X --> C["Commit batch"]
  C --> P["Nghỉ ngắn"]
  P --> Q
```

### Archive và xoá cùng transaction
Xoá cứng không đảo ngược được. Bảng archive cùng DB là cách duy nhất **atomic** với lệnh xoá: không dòng nào mất mà chưa backup.

```sql
WITH batch AS (SELECT id FROM products
  WHERE status = 'INACTIVE' AND updated_at < :cutoff
  ORDER BY id LIMIT :n FOR UPDATE SKIP LOCKED),
archived AS (INSERT INTO products_archive
  SELECT p.*, now() FROM products p
  JOIN batch b ON b.id = p.id RETURNING id)
DELETE FROM products p USING archived a
WHERE p.id = a.id;
```

### Index, khoá ngoại và giới hạn
Batch chỉ nhanh khi có **index** cho điều kiện lọc; xoá theo điều kiện nên dừng ở đâu, chạy lại cũng đúng.

| Điểm | Cách làm |
| --- | --- |
| Index | `(status, updated_at)` hoặc partial index |
| Khoá ngoại | Xoá bảng con trước; cẩn thận `CASCADE` |
| Thời gian | Giờ thấp điểm, dừng sau X phút |

### Partition hay xoá theo batch
Bảng partition theo thời gian thì dọn dữ liệu là **`DROP PARTITION`**: một tháng 65.000 dòng mất 2 ms, so với `DELETE` 316 ms kèm WAL.

| Cách | Hợp khi |
| --- | --- |
| Xoá theo batch | Mọi bảng, dữ liệu nghiệp vụ |
| `DROP PARTITION` | Log, event, lịch sử |

### Ghi nhớ
- Batch nhỏ, transaction ngắn, nghỉ giữa các batch.
- Archive và xoá trong cùng transaction.
- Không có index thì mỗi batch là một full scan.
- Alert theo lần thành công gần nhất, ví dụ 25 giờ.
### Điểm phỏng vấn
- Xoá 50 triệu dòng production thế nào? → Batch có index, archive cùng transaction, giới hạn giờ.
- `SKIP LOCKED` giúp gì? → Bỏ qua dòng đang khoá, không chờ, không tranh.
- Biết cron âm thầm ngừng chạy? → Dead man's switch theo `job_last_success_timestamp`.
### Lỗi thường gặp
- Chỉ log lỗi: job không chạy thì không có log nào.
- Job "mỗi năm một lần": lỡ một lần chờ 12 tháng.
- Archive dữ liệu cá nhân mà người dùng đã yêu cầu xoá hẳn.
::::

## 1. Xoá dữ liệu cũ an toàn

**Ý chính:** xoá từng batch nhỏ, mỗi batch một transaction ngắn, archive trước khi xoá trong cùng transaction đó. Job phải dừng giữa chừng được, chạy lại được và báo động được khi nó không chạy.

Job chỉ nhanh nếu bảng có sẵn `status`, cột kỹ thuật `updated_at` và index trên chúng từ lúc thiết kế. Xoá mềm là một trạng thái trong vòng đời entity; bộ cột kỹ thuật nên có ở mọi bảng entity được bàn ở [Quy trình data modeling và table template](/posts/quy-trinh-data-modeling-va-table-template).

### Đừng xoá một phát hết

**Ý chính:** một câu `DELETE` lớn là một transaction lớn, và cả database trả giá cho nó.

```sql
-- Nguy hiểm trên bảng lớn
DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months';
```

:::pitfall[Một câu `DELETE` xoá hàng triệu dòng làm hại cả database]{level=mid}
Một câu `DELETE` xoá vài triệu dòng (ví dụ dọn các dòng `INACTIVE` cũ trong một lần) sẽ:

- Giữ một **transaction rất dài**: lock các dòng đó, chặn giao dịch khác đụng tới chúng.
- Sinh lượng lớn **WAL/binlog** (nhật ký thay đổi mà DB ghi ra để khôi phục và gửi cho replica), làm **replica bị trễ** (replication lag), có thể làm đầy đĩa.
- Với PostgreSQL, để lại hàng triệu dead tuple (bản dòng đã chết) chờ `VACUUM`; với MySQL InnoDB, undo log phình to.
- Lỗi giữa chừng là rollback toàn bộ, mất trắng thời gian.

Cách làm đúng: xoá theo batch nhỏ, mỗi batch một transaction ngắn.
:::

Cách tìm một transaction "quá lớn" như vậy đang chạy trên production (`innodb_trx.trx_rows_modified`, `pg_stat_activity`) và ba loại transaction gây hại còn lại (chạy lâu, treo giữa chừng, bị bỏ rơi) có ở [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim).

### Xoá theo batch, mỗi batch một transaction

**Ý chính:** lặp lại "lấy N id, archive, xoá, commit, nghỉ" cho tới khi hết dòng thoả điều kiện.

```mermaid
flowchart TD
  S[Job bắt đầu, giành lock] --> Q[Lấy tối đa N id thoả điều kiện]
  Q --> E{Còn dòng nào?}
  E -- không --> D[Ghi log, metric, nhả lock]
  E -- có --> A[Copy sang bảng archive]
  A --> X[Xoá N dòng đó]
  X --> C[Commit transaction của batch]
  C --> P[Nghỉ ngắn để DB thở]
  P --> Q
```

PostgreSQL làm backup và xoá trong **một câu lệnh** (cùng transaction) bằng data-modifying CTE, tức mệnh đề `WITH` chứa cả `INSERT`/`DELETE`:

```sql
WITH batch AS (
    SELECT id
    FROM products
    WHERE status = 'INACTIVE' AND updated_at < :cutoff
    ORDER BY id
    LIMIT :batchSize
    FOR UPDATE SKIP LOCKED
),
archived AS (
    INSERT INTO products_archive              -- cùng các cột như products + cột archived_at ở cuối
    SELECT p.*, now()
    FROM products p
    JOIN batch b ON b.id = p.id
    RETURNING id
)
DELETE FROM products p
USING archived a
WHERE p.id = a.id;
```

MySQL hỗ trợ `DELETE ... ORDER BY id LIMIT 1000` trực tiếp trên một bảng. Vì vậy có thể `INSERT INTO ... SELECT ... LIMIT` rồi `DELETE` theo cùng danh sách id trong một transaction.

Bốn điểm cần nghĩ:

- **Index** cho điều kiện lọc: `(status, updated_at)` hoặc partial index `WHERE status = 'INACTIVE'` (index chỉ chứa các dòng thoả điều kiện). Không có index thì mỗi batch là một full scan.
- **Kích thước batch**: 500-5000 dòng tuỳ độ rộng dòng; đo thời gian mỗi batch, giữ dưới một vài giây.
- **Khoá ngoại**: xoá bảng con trước (`order_items` trước `orders`), hoặc chỉ xoá cha khi mọi con cũng đủ điều kiện. Cẩn thận với `ON DELETE CASCADE` trên bảng lớn: một dòng cha có thể kéo hàng chục nghìn dòng con vào cùng transaction.
- **Giờ thấp điểm** và **giới hạn tổng thời gian chạy**: dừng sau X phút, lần sau làm tiếp. Xoá theo điều kiện nên tiếp tục ở đâu cũng đúng.

### Backup trước khi xoá

**Ý chính:** xoá cứng không đảo ngược được, nên phải có bản sao trước; bảng archive cùng DB là cách duy nhất atomic với lệnh xoá.

:::tradeoff[Backup trước khi xoá cứng: bảng archive, object storage hay backup của DB]{level=mid}
Xoá cứng là **không đảo ngược được**. Các lựa chọn:

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Bảng archive trong cùng DB (archive và xoá trong cùng transaction) | Atomic với lệnh xoá, dễ khôi phục bằng SQL | Vẫn tốn dung lượng DB chính |
| Export ra object storage (S3, GCS) dạng Parquet/CSV/JSON trước rồi mới xoá | Rẻ, tách khỏi DB chính | Không atomic: phải xác nhận file ghi xong và số dòng khớp rồi mới xoá |
| Dựa vào backup/PITR của DB (khôi phục về một thời điểm) | Không cần code | Khôi phục vài dòng từ backup toàn bộ rất cực |
:::

Archive cũng là dữ liệu: cần **thời hạn lưu trữ** (retention) và tuân theo quy định về dữ liệu cá nhân. Dữ liệu cá nhân người dùng đã yêu cầu xoá thì có khi phải xoá hẳn chứ không được archive.

### Giải pháp thay thế ở quy mô lớn: partition

**Ý chính:** nếu bảng chia partition theo thời gian, dọn dữ liệu cũ là bỏ cả một partition, giống vứt nguyên một ngăn tủ thay vì nhặt từng tờ giấy.

:::tradeoff[Dọn dữ liệu cũ: DROP PARTITION hay xoá theo batch]{level=senior}
Xoá theo batch (mỗi batch một transaction ngắn) dùng được với mọi bảng nhưng vẫn tốn WAL, lock và dead tuple. Nếu bảng partition theo tháng (`PARTITION BY RANGE (created_at)`), dọn dữ liệu cũ chỉ là `DETACH`/`DROP PARTITION`: gần như tức thì, không sinh dead tuple. Phù hợp với log, event, lịch sử; ít phù hợp với dữ liệu nghiệp vụ mà trạng thái `INACTIVE` không gắn với thời điểm tạo.
:::

::::deep[Số đo DELETE so với DETACH PARTITION và cái giá của partition]
Con số đo thật nằm ở mục partition của bài [JOIN chạy thế nào và khi nào partition bảng](/posts/join-algorithm-va-partition). Trên PostgreSQL, bỏ dữ liệu một tháng (khoảng 65.000 dòng):

| Cách | Thời gian | Tác dụng phụ |
| --- | --- | --- |
| `DELETE` | 316 ms | sinh WAL và dead tuple |
| `DETACH PARTITION` | 2 ms | không |

Bài đó cũng chỉ ra cái giá của partition: khoá chính và unique phải chứa partition key, và truy vấn không lọc theo partition key phải đọc mọi partition.
::::

### Quan sát được

**Ý chính:** job lỗi thì còn có log; job **không chạy** thì chẳng có gì để log, nên phải alert theo "lần thành công gần nhất".

- Log khi bắt đầu, khi kết thúc, số dòng đã archive/xoá, thời gian chạy.
- Metric: `job_last_success_timestamp`, `rows_deleted_total`, thời gian chạy.
- Alert "job không chạy thành công trong 25 giờ" (**dead man's switch**: công tắc báo động khi tín hiệu "tôi còn sống" ngừng tới).

## Bài tập

### Đề

Đề (diễn đạt lại): hoàn thiện pet project; viết một job chạy vào **00:00:00 ngày 1 tháng 6 hàng năm** để xoá các bản ghi ở trạng thái `INACTIVE` trong các bảng của hệ thống.

### Lời giải

Lời giải dùng `@Scheduled`, ShedLock (`@SchedulerLock`) và `Clock` như đã giải thích ở [phần 1](/posts/cron-job).

Biểu thức cron cho Spring: `0 0 0 1 6 *` (giây phút giờ ngày tháng thứ), với `zone = "Asia/Ho_Chi_Minh"`. Mình đã kiểm tra: các lần chạy kế tiếp là 01/06/2026, 01/06/2027, 01/06/2028...

Các lựa chọn chính:

- **`lockAtMostFor` (3h) dài hơn `max-duration` (2h)** để lock không hết hạn khi job còn chạy.
- **Xoá theo điều kiện + batch**: chạy lại bao nhiêu lần cũng an toàn (idempotent), dừng giữa chừng không sao.
- **Archive và xoá trong cùng transaction**: không bao giờ có dòng bị xoá mà chưa được backup.

::::deep[Lời giải: code đầy đủ (cấu hình, PurgeTarget, service, job) và test gợi ý]
Cấu hình để dễ đổi lịch mà không phải build lại:

```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M          # chỉ xoá dòng INACTIVE quá 6 tháng
    batch-size: 1000
    max-duration: PT2H
```

```java
@ConfigurationProperties("jobs.purge-inactive")
public record PurgeProperties(String cron, String zone, Period retention,
                              int batchSize, Duration maxDuration) {}
```

Mỗi bảng được mô tả bằng một `PurgeTarget`; thứ tự trong danh sách là thứ tự xoá (con trước cha):

```java
public record PurgeTarget(String table, String archiveTable) {}

@Configuration
@EnableConfigurationProperties(PurgeProperties.class)
class PurgeTargets {
    @Bean
    List<PurgeTarget> purgeTargets() {
        return List.of(
                new PurgeTarget("order_items", "order_items_archive"),
                new PurgeTarget("orders", "orders_archive"),
                new PurgeTarget("products", "products_archive"),
                new PurgeTarget("categories", "categories_archive"));
    }
}
```

Service làm việc thật, mỗi batch một transaction:

```java
@Service
@Slf4j
public class InactivePurgeService {

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final List<PurgeTarget> targets;
    private final PurgeProperties props;
    private final Clock clock;

    public InactivePurgeService(JdbcTemplate jdbc, PlatformTransactionManager txManager,
                                List<PurgeTarget> targets, PurgeProperties props, Clock clock) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txManager);
        this.targets = targets;
        this.props = props;
        this.clock = clock;
    }

    public void purgeAll() {
        Instant deadline = clock.instant().plus(props.maxDuration());
        OffsetDateTime cutoff = OffsetDateTime.now(clock).minus(props.retention());

        for (PurgeTarget target : targets) {
            long total = 0;
            int deleted;
            do {
                if (clock.instant().isAfter(deadline)) {
                    log.warn("Purge stopped at {} (time budget used up), {} rows so far", target.table(), total);
                    return;                                   // lần sau làm tiếp, vì xoá theo điều kiện
                }
                deleted = tx.execute(status -> purgeBatch(target, cutoff));
                total += deleted;
            } while (deleted == props.batchSize());
            log.info("Purged {} rows from {}", total, target.table());
        }
    }

    private int purgeBatch(PurgeTarget t, OffsetDateTime cutoff) {
        // Tên bảng lấy từ cấu hình nội bộ (không phải input người dùng) nên ghép chuỗi được
        String sql = """
                WITH batch AS (
                    SELECT id FROM %1$s
                    WHERE status = 'INACTIVE' AND updated_at < ?
                    ORDER BY id
                    LIMIT ?
                    FOR UPDATE SKIP LOCKED
                ),
                archived AS (
                    INSERT INTO %2$s
                    SELECT src.*, now() FROM %1$s src JOIN batch b ON b.id = src.id
                    RETURNING id
                )
                DELETE FROM %1$s src USING archived a WHERE src.id = a.id
                """.formatted(t.table(), t.archiveTable());
        return jdbc.update(sql, cutoff, props.batchSize());
    }
}
```

Job chỉ làm nhiệm vụ lên lịch và giành lock:

```java
@Component
@Slf4j
class InactivePurgeJob {
    private final InactivePurgeService service;

    InactivePurgeJob(InactivePurgeService service) {
        this.service = service;
    }

    @Scheduled(cron = "${jobs.purge-inactive.cron}", zone = "${jobs.purge-inactive.zone}")
    @SchedulerLock(name = "purge-inactive", lockAtMostFor = "PT3H", lockAtLeastFor = "PT1M")
    void run() {
        long start = System.nanoTime();
        log.info("purge-inactive started");
        try {
            service.purgeAll();
            log.info("purge-inactive finished in {} ms", (System.nanoTime() - start) / 1_000_000);
        } catch (RuntimeException e) {
            log.error("purge-inactive failed", e);   // + metric/alert
            throw e;
        }
    }
}
```

Test gợi ý:

- Dùng Testcontainers PostgreSQL; chèn dòng `ACTIVE`, `INACTIVE` mới, `INACTIVE` cũ; inject `Clock` cố định.
- Chạy `purgeAll()` với `batchSize = 2`; kiểm tra chỉ dòng `INACTIVE` cũ biến mất khỏi bảng chính và có mặt trong bảng archive.
- Chạy lần hai, kiểm tra không có gì thay đổi.
::::

:::tradeoff[Job chạy mỗi năm một lần hay chạy hàng đêm với điều kiện dựa trên dữ liệu]{level=mid}
**Cảnh báo về thiết kế "mỗi năm một lần"** (ví dụ job xoá dữ liệu `INACTIVE` lúc 00:00 ngày 1/6): `@Scheduled` không chạy bù, nên nếu đêm 31/5 app đang deploy, phải chờ thêm 12 tháng.

Mình đề xuất chạy **hàng đêm** (`0 0 2 * * *`) với cùng điều kiện "INACTIVE quá 6 tháng": mỗi lần xoá ít, tải đều, lỡ một đêm thì đêm sau bù. Nếu nghiệp vụ thật sự yêu cầu ngày 1/6, đó là câu hỏi cần làm rõ với người đưa yêu cầu (vì sao lại là 1/6? có quy định gì?).
:::

## Ghi nhớ

- Giải thích được vì sao một câu `DELETE` hàng triệu dòng làm hại cả database (lock, WAL/binlog, replica, rollback).
- Viết được vòng lặp xoá theo batch và nêu được bốn điểm cần nghĩ: index, kích thước batch, khoá ngoại, giới hạn thời gian.
- Biết vì sao archive và xoá phải cùng transaction, và phải làm gì khi backup ra object storage.
- Biết khi nào `DROP PARTITION` thay được xoá theo batch và khi nào không.
- Giải thích được dead man's switch và vì sao job hàng đêm an toàn hơn job mỗi năm một lần.

## Câu hỏi phỏng vấn

### Junior

:::interview[Soft delete và hard delete khác nhau thế nào? Vì sao vẫn cần job xoá cứng?]{level=junior}
**Soft delete chỉ đánh dấu dòng, hard delete xoá hẳn dòng. Chỉ soft delete thì bảng phình mãi, nên cần job định kỳ archive rồi xoá cứng dòng quá thời hạn lưu giữ.**

- Soft delete (`status = 'INACTIVE'` hoặc `deleted_at`): dữ liệu vẫn nằm trong bảng, khôi phục được, giữ được lịch sử và khoá ngoại không gãy.
- Cái giá nếu không dọn: index to, query và backup chậm dần, có khi vi phạm quy định về dữ liệu cá nhân.
:::

### Mid

:::interview[Vì sao archive và xoá nên nằm trong cùng một transaction?]{level=mid}
**Để không bao giờ có trạng thái nửa vời: hoặc cả archive và xoá cùng xảy ra, hoặc không gì cả.**

- Archive xong rồi xoá trong transaction khác: job chết ở giữa để lại dòng ở cả hai bảng (chạy lại thì archive trùng).
- Xoá trước rồi archive lỗi: mất dữ liệu.
- Cùng transaction: ví dụ một câu lệnh với data-modifying CTE trên PostgreSQL.
- Backup ra object storage thì không atomic được: phải xác nhận file ghi xong và số dòng khớp rồi mới xoá.
:::

:::interview[`FOR UPDATE SKIP LOCKED` giúp gì trong job xoá theo batch?]{level=mid}
**`FOR UPDATE` khoá các dòng vừa chọn để không ai sửa chúng giữa lúc archive và xoá; `SKIP LOCKED` bỏ qua dòng đang bị transaction khác khoá thay vì đứng chờ.**

- Job không bị kẹt sau một giao dịch của người dùng.
- Nếu lỡ có hai lần chạy song song, mỗi lần lấy một nhóm dòng khác nhau thay vì tranh nhau.
- Có trên PostgreSQL 9.5+ và MySQL 8.0+.
:::

:::interview[Bạn chọn kích thước batch cho job xoá như thế nào?]{level=mid}
**Bắt đầu khoảng 500–5000 dòng tuỳ độ rộng dòng và số index, rồi đo và chỉnh.**

- Mục tiêu: mỗi batch commit trong dưới một vài giây, giữ lock ngắn, replication lag không tăng, WAL/binlog không dồn.
- Batch quá nhỏ: tổng thời gian dài vì chi phí mỗi transaction. Quá lớn: quay lại đúng vấn đề của một câu DELETE khổng lồ.
- Thêm nghỉ ngắn giữa các batch và giới hạn tổng thời gian chạy.
:::

### Senior

:::interview[Bạn sẽ xoá 50 triệu dòng cũ khỏi một bảng production đang chạy như thế nào?]{level=senior}
**Không dùng một câu DELETE: xoá theo batch nhỏ, mỗi batch một transaction ngắn, archive trước khi xoá trong cùng transaction.**

- Có index cho điều kiện lọc.
- Nghỉ giữa các batch, theo dõi replication lag.
- Chạy giờ thấp điểm với giới hạn thời gian.
- Về lâu dài, partition theo thời gian để dọn bằng DROP PARTITION.
:::

:::interview[Làm sao biết một cron job đã âm thầm ngừng chạy?]{level=senior}
**Dùng dead man's switch: alert khi lần chạy thành công gần nhất quá cũ. Log và alert theo lỗi không đủ, vì job không chạy thì không sinh ra lỗi nào.**

- Mỗi lần chạy thành công thì ghi metric `job_last_success_timestamp` (hoặc ping một dịch vụ heartbeat).
- Alert khi giá trị đó cũ hơn chu kỳ cộng biên an toàn (job hàng ngày thì 25 giờ).
- Kèm metric số dòng đã xử lý và thời gian chạy để thấy job chạy nhưng không làm gì.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| soft delete / hard delete | /sɒft dɪˈliːt/ | xoá mềm / xoá cứng | "We soft delete first and hard delete after six months." |
| purge | /pɜːrdʒ/ | dọn sạch, xoá hẳn | "A nightly job purges inactive rows older than six months." |
| archive | /ˈɑːrkaɪv/ | lưu trữ | "Rows are archived in the same transaction before they're deleted." |
| batch | /bætʃ/ | lô | "Deleting in small batches keeps transactions short." |
| replication lag | /ˌrɛplɪˈkeɪʃən læɡ/ | độ trễ bản sao | "A huge delete can cause replication lag on read replicas." |
| retention | /rɪˈtɛnʃən/ | thời hạn lưu giữ | "Our retention policy keeps archived data for two years." |
| off-peak hours | /ɒf piːk/ | giờ thấp điểm | "Heavy cleanup runs during off-peak hours." |
| dead man's switch | /dɛd mænz swɪtʃ/ | cảnh báo khi không có tín hiệu | "We alert if the job hasn't reported success in 25 hours." |
| time budget | /taɪm ˈbʌdʒɪt/ | giới hạn thời gian chạy | "The job stops when its time budget runs out and resumes next time." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
