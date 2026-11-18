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

[Phần 1](/posts/cron-job) đã nêu bài toán: hệ thống **xoá mềm** (đổi `status` thành `INACTIVE` thay vì xoá dòng), nên dữ liệu không còn dùng nằm trong bảng mãi mãi; bảng phình to, index to ra, query và backup chậm dần. Lời giải là một cron job định kỳ **backup rồi xoá cứng** các dòng đã `INACTIVE` quá X tháng.

Lên lịch thì dễ (biểu thức cron, `@Scheduled`, ShedLock, idempotency đều ở [phần 1](/posts/cron-job)). Phần khó là **xoá an toàn** trên một database production đang phục vụ người dùng. Phần này đi qua: vì sao không xoá một phát, xoá theo batch, backup trước khi xoá, partition, làm sao biết job còn sống, và bài tập hoàn chỉnh.

## 1. Xoá dữ liệu cũ an toàn

### Đừng xoá một phát hết

```sql
-- Nguy hiểm trên bảng lớn
DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months';
```

:::pitfall[Một câu `DELETE` xoá hàng triệu dòng làm hại cả database]{level=mid}
Một câu `DELETE` xoá vài triệu dòng (ví dụ dọn các dòng `INACTIVE` cũ trong một lần) sẽ:

- Giữ một **transaction rất dài**: giữ lock trên các dòng đó, chặn các giao dịch khác đụng tới chúng.
- Sinh lượng lớn **WAL/binlog**, làm **replica bị trễ** (replication lag), có thể làm đầy đĩa.
- Với PostgreSQL, để lại hàng triệu dead tuple chờ `VACUUM`; với MySQL InnoDB, undo log phình to.
- Lỗi giữa chừng là rollback toàn bộ, mất trắng thời gian.

Cách làm đúng: xoá theo batch nhỏ, mỗi batch một transaction ngắn.
:::

### Xoá theo batch, mỗi batch một transaction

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

PostgreSQL: backup và xoá trong **cùng một câu lệnh** (cùng transaction) bằng data-modifying CTE:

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

MySQL hỗ trợ `DELETE ... ORDER BY id LIMIT 1000` trực tiếp trên một bảng, nên có thể làm `INSERT INTO ... SELECT ... LIMIT` rồi `DELETE` theo cùng danh sách id trong một transaction.

Những điểm cần nghĩ:

- **Index** cho điều kiện lọc, ví dụ `(status, updated_at)` hoặc partial index `WHERE status = 'INACTIVE'`. Không có index thì mỗi batch là một full scan.
- **Kích thước batch**: 500-5000 dòng tuỳ độ rộng dòng; đo thời gian mỗi batch, giữ dưới một vài giây.
- **Khoá ngoại**: xoá bảng con trước (`order_items` trước `orders`), hoặc chỉ xoá cha khi mọi con cũng đủ điều kiện. Cẩn thận với `ON DELETE CASCADE` trên bảng lớn: một dòng cha có thể kéo theo hàng chục nghìn dòng con trong cùng transaction.
- **Giờ thấp điểm** và **giới hạn tổng thời gian chạy**: dừng sau X phút, lần sau làm tiếp. Vì xoá theo điều kiện nên tiếp tục ở đâu cũng đúng.

### Backup trước khi xoá

:::tradeoff[Backup trước khi xoá cứng: bảng archive, object storage hay backup của DB]{level=mid}
Xoá cứng là **không đảo ngược được**. Các lựa chọn:

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Bảng archive trong cùng DB (archive và xoá trong cùng transaction) | Atomic với lệnh xoá, dễ khôi phục bằng SQL | Vẫn tốn dung lượng DB chính |
| Export ra object storage (S3, GCS) dạng Parquet/CSV/JSON trước rồi mới xoá | Rẻ, tách khỏi DB chính | Không atomic: phải xác nhận file ghi xong và số dòng khớp rồi mới xoá |
| Dựa vào backup/PITR của DB | Không cần code | Khôi phục vài dòng từ backup toàn bộ rất cực |
:::

Nhớ rằng archive cũng là dữ liệu: cần **thời hạn lưu trữ** (retention) và tuân theo quy định về dữ liệu cá nhân. Dữ liệu cá nhân người dùng đã yêu cầu xoá thì có khi phải xoá hẳn chứ không được archive.

### Giải pháp thay thế ở quy mô lớn: partition

:::tradeoff[Dọn dữ liệu cũ: DROP PARTITION hay xoá theo batch]{level=senior}
Xoá theo batch (mỗi batch một transaction ngắn) dùng được với mọi bảng nhưng vẫn tốn WAL, lock và dead tuple. Nếu bảng partition theo tháng (`PARTITION BY RANGE (created_at)`), dọn dữ liệu cũ chỉ là `DETACH`/`DROP PARTITION`: gần như tức thì, không sinh dead tuple. Phù hợp với log, event, lịch sử; ít phù hợp với dữ liệu nghiệp vụ mà trạng thái `INACTIVE` không gắn với thời điểm tạo.
:::

Con số đo thật cho so sánh này nằm ở mục partition của bài [JOIN chạy thế nào và khi nào partition bảng](/posts/join-algorithm-va-partition): trên PostgreSQL, bỏ dữ liệu một tháng (khoảng 65.000 dòng) bằng `DELETE` mất 316 ms và sinh WAL cùng dead tuple, còn `DETACH PARTITION` mất 2 ms. Bài đó cũng chỉ ra cái giá của partition: khoá chính và unique phải chứa partition key, và truy vấn không lọc theo partition key phải đọc mọi partition.

### Quan sát được

- Log khi bắt đầu, khi kết thúc, số dòng đã archive/xoá, thời gian chạy.
- Metric: `job_last_success_timestamp`, `rows_deleted_total`, thời gian chạy.
- Alert "job không chạy thành công trong 25 giờ" (**dead man's switch**). Job lỗi thì còn có log; job **không chạy** thì chẳng có gì để log cả.

## Bài tập

### Đề

Đề (diễn đạt lại): hoàn thiện pet project; viết một job chạy vào **00:00:00 ngày 1 tháng 6 hàng năm** để xoá các bản ghi ở trạng thái `INACTIVE` trong các bảng của hệ thống.

### Lời giải

Lời giải dùng `@Scheduled`, ShedLock (`@SchedulerLock`) và `Clock` như đã giải thích ở [phần 1](/posts/cron-job).

Biểu thức cron cho Spring: `0 0 0 1 6 *` (giây phút giờ ngày tháng thứ), với `zone = "Asia/Ho_Chi_Minh"`. Mình đã kiểm tra: các lần chạy kế tiếp là 01/06/2026, 01/06/2027, 01/06/2028...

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

Giải thích các lựa chọn:

- **`lockAtMostFor` (3h) dài hơn `max-duration` (2h)** để lock không hết hạn khi job còn chạy.
- **Xoá theo điều kiện + batch**: chạy lại bao nhiêu lần cũng an toàn (idempotent), dừng giữa chừng không sao.
- **Archive và xoá trong cùng transaction**: không bao giờ có dòng bị xoá mà chưa được backup.

:::tradeoff[Job chạy mỗi năm một lần hay chạy hàng đêm với điều kiện dựa trên dữ liệu]{level=mid}
**Cảnh báo về thiết kế "mỗi năm một lần"** (ví dụ job xoá dữ liệu `INACTIVE` lúc 00:00 ngày 1/6): `@Scheduled` không chạy bù, nên nếu đêm 31/5 app đang deploy, phải chờ thêm 12 tháng. Mình đề xuất chạy **hàng đêm** (`0 0 2 * * *`) với cùng điều kiện "INACTIVE quá 6 tháng": mỗi lần xoá ít, tải đều, lỡ một đêm thì đêm sau bù. Nếu nghiệp vụ thật sự yêu cầu ngày 1/6, đó là câu hỏi cần làm rõ với người đưa yêu cầu (vì sao lại là 1/6? có quy định gì?).
:::

Test gợi ý: dùng Testcontainers PostgreSQL, chèn dòng `ACTIVE`, `INACTIVE` mới, `INACTIVE` cũ; inject `Clock` cố định; chạy `purgeAll()` với `batchSize = 2`; kiểm tra chỉ dòng `INACTIVE` cũ biến mất khỏi bảng chính và có mặt trong bảng archive; chạy lần hai, kiểm tra không có gì thay đổi.

## Câu hỏi phỏng vấn

### Junior

:::interview[Soft delete và hard delete khác nhau thế nào? Vì sao vẫn cần job xoá cứng?]{level=junior}
Soft delete chỉ đánh dấu dòng (`status = 'INACTIVE'` hoặc `deleted_at`), dữ liệu vẫn nằm trong bảng: khôi phục được, giữ được lịch sử và khoá ngoại không gãy. Hard delete xoá hẳn dòng. Chỉ soft delete thì bảng phình mãi, index to, query và backup chậm dần, và có khi vi phạm quy định về dữ liệu cá nhân. Vì vậy thường có job định kỳ archive rồi xoá cứng các dòng đã soft delete quá thời hạn lưu giữ.
:::

### Mid

:::interview[Vì sao archive và xoá nên nằm trong cùng một transaction?]{level=mid}
Để không bao giờ có trạng thái nửa vời. Nếu archive xong rồi mới xoá trong transaction khác, job chết ở giữa sẽ để lại dòng nằm ở cả hai bảng (chạy lại thì archive trùng); nếu xoá trước rồi archive lỗi thì mất dữ liệu. Cùng transaction (ví dụ một câu lệnh với data-modifying CTE trên PostgreSQL) thì hoặc cả hai xảy ra, hoặc không gì cả. Nếu backup ra object storage thì không atomic được, phải xác nhận file ghi xong và số dòng khớp rồi mới xoá.
:::

:::interview[`FOR UPDATE SKIP LOCKED` giúp gì trong job xoá theo batch?]{level=mid}
`FOR UPDATE` khoá các dòng vừa chọn để không ai sửa chúng giữa lúc archive và xoá. `SKIP LOCKED` bỏ qua những dòng đang bị transaction khác khoá thay vì đứng chờ: job không bị kẹt sau một giao dịch của người dùng, và nếu lỡ có hai lần chạy song song thì mỗi lần lấy một nhóm dòng khác nhau thay vì tranh nhau. Có trên PostgreSQL 9.5+ và MySQL 8.0+.
:::

:::interview[Bạn chọn kích thước batch cho job xoá như thế nào?]{level=mid}
Bắt đầu khoảng 500–5000 dòng tuỳ độ rộng dòng và số index, rồi đo: mỗi batch nên commit trong dưới một vài giây, giữ lock ngắn, replication lag không tăng, WAL/binlog không dồn. Batch quá nhỏ thì tổng thời gian dài vì chi phí mỗi transaction; quá lớn thì quay lại đúng vấn đề của một câu DELETE khổng lồ. Thêm nghỉ ngắn giữa các batch và giới hạn tổng thời gian chạy.
:::

### Senior

:::interview[Bạn sẽ xoá 50 triệu dòng cũ khỏi một bảng production đang chạy như thế nào?]{level=senior}
Không dùng một câu DELETE. Có index cho điều kiện lọc; xoá theo batch nhỏ, mỗi batch một transaction ngắn, archive trước khi xoá trong cùng transaction; nghỉ giữa các batch, theo dõi replication lag; chạy giờ thấp điểm với giới hạn thời gian. Về lâu dài, partition theo thời gian để dọn bằng DROP PARTITION.
:::

:::interview[Làm sao biết một cron job đã âm thầm ngừng chạy?]{level=senior}
Log và alert theo lỗi không đủ: job không chạy thì không sinh ra lỗi nào. Cần **dead man's switch**: mỗi lần chạy thành công thì ghi metric `job_last_success_timestamp` (hoặc ping một dịch vụ heartbeat), và alert khi giá trị đó cũ hơn chu kỳ cộng biên an toàn (job hàng ngày thì 25 giờ). Kèm metric số dòng đã xử lý và thời gian chạy để thấy job chạy nhưng không làm gì.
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
