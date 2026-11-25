---
title: "Replication primary–replica và tách đọc/ghi: replication lag, read-your-writes và failover"
description: "Primary–replica trên MySQL và PostgreSQL: bất đồng bộ, bán đồng bộ, đồng bộ; bug do replication lag, bốn cách giữ read-your-writes, định tuyến đọc/ghi trong Spring Boot và failover không split-brain."
date: 2026-11-19
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

Hệ thống đọc nhiều hơn ghi thường thêm read replica trước khi nghĩ tới sharding. Bài này nói replication chạy thế nào, vì sao đọc replica sinh bug "vừa lưu xong đã mất", và cách định tuyến, failover cho đúng. Nên đọc trước [nguyên tắc CAP, PACELC và scalability](/posts/nguyen-tac-scalability-performance-availability).

:::summary
- Primary nhận mọi lệnh ghi, đẩy log thay đổi (binlog MySQL, WAL PostgreSQL) cho replica phát lại. Replica scale **đọc**, không scale **ghi**.
- Mặc định **bất đồng bộ**: commit trả về trước khi replica nhận, nên replica trễ (replication lag), failover có thể mất giao dịch cuối.
- Read-your-writes: đọc primary ngay sau khi ghi, ghim user vào primary vài giây, hoặc mang LSN/GTID của lần ghi theo request.
- Spring Boot: `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy`, chọn replica khi `@Transactional(readOnly = true)`.
- Bẫy số 1: "đọc để quyết định ghi" (số dư, tồn kho, trùng email) phải đọc primary. Replica cũng không phải backup.

**Hình dung:** primary là thầy giáo viết bảng, replica là học sinh chép bài; đọc vở học sinh thì nhanh và nhiều người đọc được, nhưng có lúc vở chép chậm hơn bảng vài dòng.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  App[Ứng dụng] -->|ghi| P[(Primary)]
  App -->|đọc thường| R1[(Replica 1)]
  App -->|đọc thường| R2[(Replica 2)]
  App -->|đọc ngay sau khi ghi| P
  P -->|"binlog / WAL, bất đồng bộ"| R1
  P -->|"binlog / WAL"| R2
  F{Primary chết?} -->|promote| R1
  F -.->|fencing| P
```

::::sheet
### Replica để làm gì
**Primary** nhận mọi lệnh ghi, **replica** là bản sao phục vụ đọc. Web điển hình đọc 90–95%: một primary với hai replica gần gấp ba năng lực đọc.

- Chia tải đọc, không đổi schema hay truy vấn
- Có bản sao ở máy khác để failover
- Chạy báo cáo, backup không đụng primary
- Nghẽn ở ghi thì vô ích: cần sharding

### Replication chạy thế nào
Primary ghi thay đổi vào log tuần tự, replica kéo về và phát lại đúng thứ tự. Vị trí trong log là **GTID** (MySQL) hoặc **LSN** (PostgreSQL).

```mermaid
flowchart TD
  A["App ghi"] --> P["Primary commit"]
  P --> L["binlog hoặc WAL"]
  L -->|"bất đồng bộ"| R["Replica phát lại"]
  R --> Q["App đọc thường"]
```

### Bất đồng bộ hay đồng bộ
Primary chờ replica càng nhiều thì càng ít mất dữ liệu khi failover, nhưng commit càng chậm và dễ treo khi replica lỗi.

| Chế độ | Commit trả về khi | Mất dữ liệu |
| --- | --- | --- |
| Bất đồng bộ | Primary ghi xong log | Có thể mất |
| Bán đồng bộ MySQL | Một replica đã nhận | Không mất |
| PG `remote_apply` | Standby đã áp dụng | Không, đọc thấy ngay |

### Lag và read-your-writes
**Replication lag** thường dưới một giây, có thể lên hàng phút. User sửa hồ sơ rồi đọc replica thấy tên cũ; cần **read-your-writes**.

| Cách | Đánh đổi |
| --- | --- |
| Đọc primary sau khi ghi | Dễ, hay quên màn hình kế |
| Ghim primary 5 giây | Sai khi lag vượt p99 |
| Mang LSN/GTID theo request | Chính xác, phải theo dõi replica |

### Định tuyến trong Spring Boot
`@Transactional(readOnly = true)` đi replica, còn lại đi primary. Phải bọc **`LazyConnectionDataSourceProxy`**, vì connection bị lấy trước khi cờ read-only có tác dụng.

```java
class ReadWriteRoutingDataSource
    extends AbstractRoutingDataSource {
  protected Object determineCurrentLookupKey() {
    return TransactionSynchronizationManager
        .isCurrentTransactionReadOnly()
        ? "replica" : "primary";
  }
}
```

### Failover khi primary chết
Chọn replica có GTID/LSN mới nhất, nâng lên primary, **fencing** primary cũ, rồi đổi đường đi của client. Thiếu fencing là **split-brain**: hai primary cùng nhận ghi.

- Nhiều thành phần cùng xác nhận primary chết
- Bất đồng bộ: giao dịch chưa tới replica là mất
- Primary cũ quay lại làm replica bằng `pg_rewind`

### Ghi nhớ
- Replica scale đọc, không scale ghi.
- Bán đồng bộ không sửa replication lag.
- Mặc định đi primary; replica chỉ khi chấp nhận dữ liệu cũ.
- Replica không phải backup: `DROP TABLE` cũng được sao chép.
### Điểm phỏng vấn
- Giữ read-your-writes thế nào? → Đọc primary sau ghi, hoặc chờ LSN/GTID.
- Bất đồng bộ khác bán đồng bộ? → Bán đồng bộ chờ một replica nhận log.
- Khi nào thêm replica không giúp? → Nghẽn ở ghi; cần sharding.
### Lỗi thường gặp
- Kiểm tra email trùng hay tồn kho trên replica rồi ghi lên primary.
- Quên `LazyConnectionDataSourceProxy`, mọi transaction vẫn đi primary.
- Failover không fencing, hai primary cùng nhận ghi.
::::

## 1. Vì sao cần replica

**Ý chính:** replica chia tải đọc, giữ bản sao để failover, chạy báo cáo/backup không đụng primary; nghẽn ở ghi thì vô ích.

- Web điển hình đọc 90–95%, ghi 5–10%: một primary với hai replica gần gấp ba năng lực đọc.
- Rẻ hơn sharding: không đổi schema hay truy vấn, chỉ đổi chỗ gửi câu `SELECT`.
- Mỗi replica cũng phát lại **mọi** lệnh ghi, nên nghẽn ghi thì cần [sharding](/posts/sharding-chon-shard-key-va-resharding).

| Mô hình | Ghi / đọc | Dùng khi |
| --- | --- | --- |
| Một database | 1 / 1 | Còn chịu được tải |
| Primary + replica | 1 / N | Đọc nhiều |
| Multi-primary | N / N | Ghi ở nhiều vùng |
| Sharding (+ replica mỗi shard) | N / N | Dữ liệu hoặc ghi vượt một máy |

::::deep[Nhất quán của từng mô hình]
- Một database: nhất quán mạnh.
- Primary + replica: primary mạnh, replica trễ.
- Multi-primary: phải giải xung đột, chấp nhận phức tạp.
- Sharding: mỗi key ghi một nơi (N (mỗi key một nơi)), nhất quán mạnh trong một shard.
::::

## 2. Replication chạy thế nào

**Ý chính:** primary ghi thay đổi vào log tuần tự; replica kéo về và phát lại đúng thứ tự.

| | MySQL | PostgreSQL |
| --- | --- | --- |
| Log | **binlog** → **relay log** của replica | **WAL** qua streaming replication |
| Phát lại | Luồng applier, mặc định `binlog_format=ROW` | Áp dụng ở mức trang (hot standby đọc được) |
| Vị trí trong log | **GTID** | **LSN** |

GTID/LSN là thứ bạn dùng để hỏi "replica đã có lần ghi của tôi chưa".

::::deep[Chi tiết binlog và WAL]
- MySQL: luồng I/O nhận binlog vào relay log, luồng applier phát lại. `ROW` nghĩa là log chứa thay đổi của từng dòng, không phải câu SQL, nên `NOW()` hay `UUID()` không cho ra giá trị khác trên replica. Từ 8.0.27 applier chạy song song (`replica_parallel_workers` mặc định 4).
- PostgreSQL: walsender trên primary, walreceiver trên standby. GTID là id toàn cục của transaction; LSN là vị trí byte trong WAL.
::::

### 2.1. Bất đồng bộ, bán đồng bộ, đồng bộ

**Ý chính:** primary chờ replica càng nhiều thì càng ít mất dữ liệu khi failover, nhưng commit càng chậm và dễ treo.

| Chế độ | Commit trả về khi | Mất dữ liệu | Cái giá |
| --- | --- | --- | --- |
| Bất đồng bộ | Primary ghi xong log | Có thể | Không thêm trễ |
| Bán đồng bộ MySQL | Một replica **đã nhận** | Không | Thêm một RTT |
| PG `synchronous_commit = on` | Standby **đã flush** | Không | Mất standby là treo ghi |
| PG `remote_apply` | Standby **đã áp dụng** | Không, đọc thấy ngay | Chậm nhất |

:::pitfall[Bán đồng bộ không có nghĩa replica đọc được dữ liệu mới]{level=senior}
Bán đồng bộ MySQL chỉ chờ replica **nhận** log, chưa chờ phát lại: "commit OK" rồi đọc replica vẫn có thể thấy dữ liệu cũ. Nó giảm mất dữ liệu khi failover, không sửa lag; `remote_apply` mới cho cả hai.
:::

::::deep[Bảng đầy đủ các chế độ đồng bộ]
| Chế độ | Commit trả về khi | Mất dữ liệu khi primary chết | Cái giá |
| --- | --- | --- | --- |
| Bất đồng bộ (mặc định) | primary ghi xong log của nó | có thể mất các giao dịch replica chưa nhận | không thêm độ trễ |
| Bán đồng bộ MySQL (`AFTER_SYNC`) | ít nhất một replica xác nhận **đã nhận** vào relay log | không mất giao dịch đã trả về cho client | thêm một RTT; quá `rpl_semi_sync_source_timeout` thì tự lùi về bất đồng bộ |
| PostgreSQL `synchronous_commit = on` + `synchronous_standby_names` | standby đồng bộ **đã flush** WAL | không mất | thêm RTT + fsync của standby; mất standby đồng bộ là ghi bị treo |
| PostgreSQL `remote_apply` | standby đồng bộ **đã áp dụng** | không mất, và đọc trên standby đó thấy ngay | chậm nhất |
::::

## 3. Replication lag và các bug nó gây ra

**Ý chính:** lag thường dưới một giây nhưng có thể lên hàng phút; bug xuất hiện ở mọi chỗ code giả định "vừa ghi là đọc thấy".

| Bug | Ví dụ |
| --- | --- |
| Mất lần ghi của chính mình | Sửa hồ sơ, trang chuyển hướng đọc replica, thấy tên cũ |
| Thời gian chạy lùi | Hai lần F5 rơi vào hai replica trễ khác nhau; bình luận biến mất |
| Quyết định sai | Kiểm tra email/tồn kho trên replica rồi ghi primary; hai request cùng qua |

| Nguyên nhân lag | Vì sao |
| --- | --- |
| Transaction cập nhật hàng triệu dòng | Replica phát lại cả cục |
| DDL lớn không online | Chặn applier |
| Truy vấn dài trên hot standby | Xung đột với WAL đang áp dụng |
| Replica yếu hơn primary | Applier không theo kịp tải ghi |

::::deep[Lag do truy vấn dài và cách đo lag]
- Lag bình thường vài mili giây tới dưới một giây; transaction lớn làm lag tăng đúng bằng thời gian phát lại. User thấy tên cũ thường sửa lại lần nữa.
- PostgreSQL: standby chờ tối đa `max_standby_streaming_delay` (mặc định 30 giây) rồi huỷ truy vấn. Bật `hot_standby_feedback` thì không huỷ, nhưng primary phải giữ dead tuple lâu hơn (bảng phình).

MySQL 8:

```sql
-- trên replica
SHOW REPLICA STATUS\G
-- Seconds_Behind_Source: ước lượng theo timestamp của event đang phát lại, = NULL khi luồng dừng
-- Retrieved_Gtid_Set / Executed_Gtid_Set: đã nhận và đã thực thi tới đâu
```

`Seconds_Behind_Source` báo 0 khi luồng I/O bị kẹt (replica không nhận gì nên tưởng đã kịp). Đo chắc hơn bằng bảng heartbeat: primary ghi `NOW(6)` mỗi giây (pt-heartbeat), replica lấy hiệu với giờ hiện tại.

PostgreSQL:

```sql
-- trên primary: mỗi standby trễ bao nhiêu byte và bao lâu
SELECT application_name, state,
       pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_lag_bytes,
       write_lag, flush_lag, replay_lag
FROM pg_stat_replication;

-- trên standby
SELECT pg_last_wal_replay_lsn(), now() - pg_last_xact_replay_timestamp() AS lag;
```

`now() - pg_last_xact_replay_timestamp()` tăng dần khi primary không có ghi nào, dù standby không trễ thật; đọc nó cùng với lag tính bằng byte.
::::

## 4. Giữ read-your-writes

**Ý chính:** đọc primary sau khi ghi là đơn giản nhất; mang LSN/GTID theo request là chính xác nhất.

| Cách | Đánh đổi |
| --- | --- |
| Đọc primary trong cùng luồng nghiệp vụ | Đúng, dễ; hay quên ở màn hình kế |
| Ghim primary một khoảng (`pin_primary_until`) | Không đổi query; sai khi lag vượt p99 |
| Mang LSN/GTID của lần ghi | Chính xác; phải theo dõi replica |
| Eventual consistency | Rẻ nhất; chỉ cho feed, thống kê |

**Monotonic reads** (không thấy thời gian chạy lùi): gắn mỗi user vào một replica cố định (hash theo user id).

:::pitfall[Đọc replica để quyết định ghi]{level=senior}
`if (userRepo.existsByEmail(email))` trên replica rồi `save()` lên primary: hai request cùng email đều qua. Câu đọc dẫn tới lệnh ghi phải chạy trong **cùng transaction ghi** trên primary, kèm `UNIQUE` hoặc khoá ở database.
:::

::::deep[Chi tiết bốn cách và chờ replica bắt kịp]
| Cách | Làm thế nào | Ưu | Nhược |
| --- | --- | --- | --- |
| Đọc primary trong cùng luồng nghiệp vụ | Sau khi ghi, trả luôn dữ liệu vừa ghi, hoặc đọc lại bằng connection của primary | Đúng, dễ | Dễ quên ở màn hình kế tiếp |
| Ghim vào primary một khoảng thời gian | Ghi xong đặt cookie/Redis `pin_primary_until = now + 5s`; đọc trong khoảng đó đi primary | Không cần đổi query | Chọn số giây theo lag p99; lag vượt mức là sai |
| Mang LSN/GTID của lần ghi | Ghi xong lưu LSN; đọc chỉ gửi tới replica có `replay_lsn ≥ LSN`, không có thì về primary hoặc chờ | Chính xác | Phải lấy LSN sau commit và theo dõi replica |
| Chấp nhận eventual consistency | Đọc replica luôn | Rẻ nhất | Chỉ hợp feed, thống kê, trang công khai |

- MySQL có `WAIT_FOR_EXECUTED_GTID_SET(gtid_set, timeout)` để replica chờ tới khi có giao dịch đó; PostgreSQL thì so `pg_last_wal_replay_lsn()` với LSN cần có.
- Monotonic reads: chọn replica cố định thay vì ngẫu nhiên mỗi lần.
- Đọc để quyết định ghi còn gồm số dư, tồn kho, trạng thái đơn hàng; `UNIQUE`/khoá là để chặn tranh chấp thật, vì lỗi xảy ra lúc replica còn trễ.
::::

## 5. Định tuyến đọc/ghi trong Spring Boot

**Ý chính:** transaction `readOnly = true` đi replica, còn lại đi primary; bọc `LazyConnectionDataSourceProxy` để cờ read-only kịp có tác dụng.

- Định tuyến đặt ở tầng `DataSource`: `AbstractRoutingDataSource.determineCurrentLookupKey()` chạy lúc **lấy connection**; `JpaTransactionManager` lấy connection ngay đầu transaction, nên cần proxy lười trì hoãn tới câu SQL đầu tiên.
- Mặc định đi primary; chỉ đọc replica khi chấp nhận dữ liệu cũ.

:::tradeoff[Định tuyến trong ứng dụng hay ở proxy SQL]{level=senior}
| | Trong ứng dụng (routing DataSource) | Proxy (ProxySQL, Pgpool-II, endpoint đọc của cloud) |
| --- | --- | --- |
| Được | Biết ngữ cảnh nghiệp vụ, test được, không thêm hop | Không sửa code, đổi topology tập trung, chặn được replica quá trễ |
| Mất | Mỗi service tự làm; hai pool nhân đôi connection | Thêm thành phần phải HA; không biết "user này vừa ghi" |

Thường gặp: proxy định tuyến thô, ứng dụng quyết định khi nào bắt buộc đi primary.
:::

::::deep[Cấu hình routing DataSource đầy đủ]
Phương án ngoài ứng dụng: proxy hiểu SQL (ProxySQL, MySQL Router, Pgpool-II) hoặc endpoint đọc của dịch vụ quản lý (Aurora reader endpoint). Ít code hơn, nhưng read-your-writes vẫn phải xử lý ở ứng dụng.

```java
public class ReadWriteRoutingDataSource extends AbstractRoutingDataSource {
    @Override
    protected Object determineCurrentLookupKey() {
        boolean readOnly = TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        boolean pinned = PrimaryPin.isPinned();            // ThreadLocal đặt từ filter theo cookie/Redis
        return (readOnly && !pinned) ? "replica" : "primary";
    }
}

@Configuration
class DataSourceConfig {
    @Bean
    @ConfigurationProperties("app.datasource.primary")
    HikariDataSource primaryDataSource() { return new HikariDataSource(); }

    @Bean
    @ConfigurationProperties("app.datasource.replica")
    HikariDataSource replicaDataSource() { return new HikariDataSource(); }

    @Bean
    @Primary
    DataSource dataSource(HikariDataSource primaryDataSource, HikariDataSource replicaDataSource) {
        ReadWriteRoutingDataSource routing = new ReadWriteRoutingDataSource();
        routing.setTargetDataSources(Map.of("primary", primaryDataSource, "replica", replicaDataSource));
        routing.setDefaultTargetDataSource(primaryDataSource);
        routing.afterPropertiesSet();
        return new LazyConnectionDataSourceProxy(routing);   // bắt buộc, xem giải thích ở trên
    }
}

@Service
class ProfileService {
    @Transactional(readOnly = true)      // đi replica
    public ProfileView view(long id) { ... }

    @Transactional                        // đi primary
    public ProfileView update(long id, UpdateProfile cmd) {
        ...
        PrimaryPin.pinFor(Duration.ofSeconds(5));   // các request đọc sau đó của user này đi primary
        return ProfileView.from(saved);              // trả luôn dữ liệu vừa ghi
    }
}
```

Hai điều cần nhớ: transaction lồng nhau `REQUIRED` dùng lại connection của transaction ngoài, nên một phương thức `readOnly` gọi từ trong transaction ghi vẫn đi primary (đúng ý muốn). Replica nên có user database chỉ có quyền `SELECT`, để lỡ định tuyến sai thì lỗi ngay thay vì ghi được vào replica (MySQL đặt `super_read_only=ON` trên replica).
::::

## 6. Failover: khi primary chết

**Ý chính:** phần khó không phải promote mà là không mất dữ liệu và không có hai primary cùng nhận ghi.

| # | Bước | Chú ý |
| --- | --- | --- |
| 1 | Phát hiện | Nhiều thành phần cùng xác nhận |
| 2 | Chọn ứng viên | GTID/LSN mới nhất; bất đồng bộ có thể **mất** giao dịch |
| 3 | Fencing | Tước quyền ghi primary cũ trước; thiếu là **split-brain** |
| 4 | Đổi đường đi client | DNS, virtual IP, proxy |
| 5 | Primary cũ quay lại | Làm replica bằng `pg_rewind` hoặc dựng lại |

:::pitfall[Replica không phải backup]{level=mid}
`DELETE` thiếu `WHERE` hay `DROP TABLE` tới replica trong vài mili giây. Backup là bản chụp cộng log để khôi phục về một giây cụ thể (point-in-time recovery).
:::

::::deep[Chi tiết failover, replica trễ có chủ đích và multi-primary]
- Phát hiện: không tin một health check, vì mạng chập chờn rất giống primary chết.
- Giao dịch chưa tới replica nào là mất: RPO > 0.
- Fencing: tắt máy, gỡ IP, thu hồi lease trước khi mở ghi ở primary mới. Split-brain: hai primary cùng nhận ghi, dữ liệu rẽ hai nhánh.
- Đổi đường đi: pool connection phải bỏ connection cũ; JVM còn có cache DNS (`networkaddress.cache.ttl`).
- Primary cũ phải dựng lại vì nó có thể có giao dịch chưa từng sang primary mới.
- Công cụ: Patroni (PostgreSQL, giữ khoá leader trong etcd/Consul), Orchestrator hoặc MySQL Group Replication / InnoDB Cluster, dịch vụ quản lý (RDS Multi-AZ, Aurora, Cloud SQL).
- Replica trễ có chủ đích (MySQL `SOURCE_DELAY`, PostgreSQL `recovery_min_apply_delay = '1h'`) cho thêm thời gian để kịp dừng, nhưng vẫn không thay backup.

Multi-primary (multi-master) cho ghi ở nhiều node, thường để ghi ở nhiều vùng địa lý. Hai node cùng sửa một dòng là **xung đột ghi**:

- **Last-write-wins** theo timestamp: đơn giản, nhưng lặng lẽ mất một lần ghi, và đồng hồ lệch làm sai thứ tự.
- **Certification** (Galera, MySQL Group Replication ở chế độ multi-primary): khi commit, transaction được kiểm tra xung đột với các node khác; bên thua bị rollback và ứng dụng phải retry. Độ trễ commit bằng một vòng đồng thuận.
- **Chia quyền ghi theo key** (mỗi vùng sở hữu một tập user): thực chất là sharding theo vùng, tránh xung đột từ thiết kế.

Hầu hết hệ thống nghiệp vụ chọn một primary cộng replica, và chỉ chuyển sang sharding hay database phân tán (CockroachDB, Spanner, Aurora DSQL) khi thật sự phải ghi ở nhiều nơi. Xem [chọn database](/posts/chon-database-sql-nosql-newsql).
::::

## Bài tập

### Bài 1: Định tuyến đọc theo LSN

Viết `ReadRouter` giữ LSN của lần ghi cuối theo từng user. Hàm `routeRead(user, replicas)` trả về một replica đã phát lại tới ít nhất LSN đó, không có thì trả `primary`. Kiểm tra với: alice ghi ở LSN 10 và 30, bob ghi ở LSN 20; hai replica ở LSN 25 và 30; rồi trường hợp cả hai replica chỉ ở 25 và 28.

::::deep[Lời giải Bài 1]
```java
import java.util.*;

public class ReadRouter {
    record Replica(String name, long replayedLsn) {}

    // LSN cuối cùng mỗi user đã ghi (thực tế: lưu trong session/cookie hoặc Redis)
    private final Map<String, Long> lastWriteLsn = new HashMap<>();
    private long primaryLsn = 0;

    long write(String user) {
        primaryLsn += 10;                 // mỗi lần ghi đẩy WAL/binlog đi một đoạn
        lastWriteLsn.put(user, primaryLsn);
        return primaryLsn;
    }

    /** Đọc từ replica nào đã replay tới ít nhất LSN của lần ghi cuối của user; không có thì về primary. */
    String routeRead(String user, List<Replica> replicas) {
        long need = lastWriteLsn.getOrDefault(user, 0L);
        return replicas.stream()
                .filter(r -> r.replayedLsn() >= need)
                .max(Comparator.comparingLong(Replica::replayedLsn))
                .map(Replica::name)
                .orElse("primary");
    }

    public static void main(String[] args) {
        ReadRouter router = new ReadRouter();
        router.write("alice");                 // LSN 10
        router.write("bob");                   // LSN 20
        long a = router.write("alice");        // LSN 30
        List<Replica> replicas = List.of(new Replica("replica-1", 25), new Replica("replica-2", 30));
        System.out.println("alice (cần " + a + ") -> " + router.routeRead("alice", replicas));
        System.out.println("bob (cần 20) -> " + router.routeRead("bob", replicas));
        System.out.println("carol (chưa ghi) -> " + router.routeRead("carol", replicas));
        List<Replica> lagging = List.of(new Replica("replica-1", 25), new Replica("replica-2", 28));
        System.out.println("alice, cả hai replica trễ -> " + router.routeRead("alice", lagging));
    }
}
```

Chạy bằng `java ReadRouter.java` (JDK 21):

```
alice (cần 30) -> replica-2
bob (cần 20) -> replica-2
carol (chưa ghi) -> replica-2
alice, cả hai replica trễ -> primary
```

Bản thật: LSN lấy bằng `SELECT pg_current_wal_lsn()` (PostgreSQL) hoặc `@@gtid_executed` (MySQL) ngay sau commit, lưu vào cookie ký hoặc Redis theo user; `replayedLsn` của từng replica được một job hỏi mỗi giây. Chọn `max` cho dễ đọc; production nên chọn ngẫu nhiên trong các replica đủ điều kiện để chia tải, hoặc theo hash user id để giữ monotonic reads.
::::

### Bài 2: Chọn chiến lược cho ba màn hình

Hệ thống thương mại điện tử có primary + 2 replica, lag p99 là 800 ms. Chọn nơi đọc cho ba màn hình:

- (a) trang "đơn hàng của tôi" ngay sau khi đặt hàng;
- (b) trang danh sách sản phẩm công khai;
- (c) API kiểm tra mã giảm giá còn lượt dùng trước khi áp vào đơn.

::::deep[Lời giải Bài 2]
- **(a)** Read-your-writes bắt buộc. Ghim user vào primary 3–5 giây sau khi đặt hàng (lớn hơn vài lần lag p99), hoặc trả dữ liệu đơn hàng ngay trong response đặt hàng để trang kế tiếp không cần đọc lại. Không dùng monotonic hash một mình, vì nó không đảm bảo replica đã có lần ghi.
- **(b)** Replica, thậm chí cache/CDN vài chục giây: dữ liệu cũ một giây không ai nhận ra.
- **(c)** Đây là "đọc để quyết định ghi": đọc và trừ lượt trên primary trong cùng transaction (`UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, kiểm tra số dòng bị ảnh hưởng). Replica ở đây sai cả khi lag bằng 0, vì hai request song song vẫn cùng thấy còn lượt.
::::

## Ghi nhớ

- [ ] Replica scale đọc, không scale ghi.
- [ ] Bán đồng bộ giảm mất dữ liệu khi failover, không sửa replication lag.
- [ ] Ba bug do lag: mất lần ghi của mình, thời gian chạy lùi, quyết định sai.
- [ ] Đọc để quyết định ghi luôn đi primary, kèm `UNIQUE` hoặc khoá.
- [ ] Routing DataSource cần `LazyConnectionDataSourceProxy`.
- [ ] Failover phải có fencing để chặn split-brain; replica không phải backup.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| primary / replica | /ˈpraɪ.mer.i/ /ˈrep.lɪ.kə/ | bản chính / bản sao | "All writes go to the primary; replicas serve reads." |
| replication lag | /ˌrep.lɪˈkeɪ.ʃən læɡ/ | độ trễ sao chép | "Replication lag spiked during the nightly batch." |
| asynchronous | /eɪˈsɪŋ.krə.nəs/ | bất đồng bộ | "With asynchronous replication, failover can lose the last few commits." |
| semi-synchronous | /ˌsem.iˈsɪŋ.krə.nəs/ | bán đồng bộ | "Semi-sync waits until one replica has received the transaction." |
| read-your-writes | /riːd jɔːr raɪts/ | đọc thấy lần ghi của mình | "We pin the user to the primary for five seconds to keep read-your-writes." |
| failover | /ˈfeɪlˌoʊ.vɚ/ | chuyển sang bản dự phòng | "Failover promotes the most up-to-date replica." |
| promote | /prəˈmoʊt/ | nâng lên làm primary | "Patroni promoted the standby in about thirty seconds." |
| split-brain | /splɪt breɪn/ | hai primary cùng nhận ghi | "Without fencing, a network partition can cause split-brain." |
| fencing | /ˈfen.sɪŋ/ | chặn node cũ | "We fence the old primary before opening writes on the new one." |
| point-in-time recovery | /pɔɪnt ɪn taɪm rɪˈkʌv.ɚ.i/ | khôi phục về một thời điểm | "A replica is not a backup; we rely on point-in-time recovery." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
