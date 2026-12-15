---
title: "Replication primary–replica và tách đọc/ghi: replication lag, read-your-writes và failover"
description: "Primary–replica trên MySQL và PostgreSQL: bất đồng bộ, bán đồng bộ, đồng bộ; bug do replication lag, bốn cách giữ read-your-writes, routing đọc/ghi trong Spring Boot và failover không split-brain."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

:::summary
```mermaid
flowchart LR
  App["Ứng dụng"] -->|"ghi"| P[("Primary")]
  App -->|"đọc thường"| R1[("Replica 1")]
  App -->|"đọc ngay sau khi ghi"| P
  P -->|"binlog / WAL, bất đồng bộ"| R1
  F{"Primary chết?"} -->|"promote"| R1
  F -.->|"fencing"| P
```

- Primary nhận mọi lệnh ghi, đẩy log thay đổi (binlog MySQL, WAL PostgreSQL) cho replica phát lại. Replica scale **đọc**, không scale **ghi**.
- Mặc định **bất đồng bộ**: commit trả về trước khi replica nhận, nên replica trễ (replication lag), failover có thể mất giao dịch cuối.
- Read-your-writes: đọc primary ngay sau khi ghi, ghim user vào primary vài giây, hoặc mang LSN/GTID của lần ghi theo request.
- Spring Boot: `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy`, chọn replica khi `@Transactional(readOnly = true)`.
- Bẫy số 1: "đọc để quyết định ghi" (số dư, tồn kho, trùng email) phải đọc primary. Replica cũng không phải backup.

**Đọc tiếp nếu:** bạn sắp tách đọc/ghi.
:::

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

### Routing trong Spring Boot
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

## 1. Vấn đề

Thêm hai replica, mọi `@Transactional(readOnly = true)` đi replica. Hôm sau: user sửa tên, trang chuyển hướng hiện tên cũ; hai request đăng ký cùng email đều qua vì câu kiểm tra trùng đọc replica.

## 2. Ý chính

Primary là thầy giáo viết bảng, replica là học sinh chép bài: đọc vở nhanh, nhiều người đọc được, nhưng vở có lúc chậm hơn bảng vài dòng. Web đọc 90–95%, nên hai replica gần gấp ba năng lực đọc. Nghẽn ở **ghi** thì vô ích: mỗi replica cũng phát lại mọi lệnh ghi.

| Chế độ | Commit trả về khi | Mất dữ liệu khi failover | Cái giá |
| --- | --- | --- | --- |
| **Bất đồng bộ** (mặc định) | primary ghi xong log | có thể | không thêm trễ |
| Bán đồng bộ MySQL | một replica **đã nhận** | không, khi còn giữ được (quá timeout thì lùi về bất đồng bộ) | thêm một RTT; vẫn có thể đọc thấy dữ liệu cũ |
| PG `remote_apply` | standby **đã áp dụng** | không, đọc thấy ngay | chậm nhất |

**Lag** thường dưới một giây nhưng lên hàng phút khi có transaction cập nhật hàng triệu dòng hay DDL lớn.

### 2.1 Giữ read-your-writes thế nào?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đọc primary (hoặc trả luôn dữ liệu vừa ghi) | ngay sau khi ghi, trong cùng luồng nghiệp vụ | trang công khai đọc nhiều |
| Ghim user vào primary vài giây | không muốn đổi query; chọn số giây > vài lần lag p99 | lag hay vượt mức đã chọn |
| Mang LSN/GTID của lần ghi | cần chính xác; chỉ gửi tới replica đã phát lại tới đó | không theo dõi được vị trí replica |

**Đọc để quyết định ghi** (trùng email, tồn kho, số dư) phải chạy trong cùng transaction ghi trên primary, kèm `UNIQUE` hoặc khoá: replica sai cả khi lag bằng 0, vì hai request song song cùng thấy "chưa có".

## 3. Trong Java

```java
public class ReadWriteRoutingDataSource extends AbstractRoutingDataSource {
    @Override
    protected Object determineCurrentLookupKey() {
        boolean readOnly = TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        boolean pinned = PrimaryPin.isPinned();            // ThreadLocal đặt từ filter theo cookie/Redis
        return (readOnly && !pinned) ? "replica" : "primary";
    }
}

@Bean @Primary
DataSource dataSource(HikariDataSource primaryDataSource, HikariDataSource replicaDataSource) {
    var routing = new ReadWriteRoutingDataSource();
    routing.setTargetDataSources(Map.of("primary", primaryDataSource, "replica", replicaDataSource));
    routing.setDefaultTargetDataSource(primaryDataSource);
    routing.afterPropertiesSet();
    return new LazyConnectionDataSourceProxy(routing);    // bắt buộc: trì hoãn lấy connection
}
// update(): ... PrimaryPin.pinFor(Duration.ofSeconds(5)); return ProfileView.from(saved);
```

`JpaTransactionManager` lấy connection ngay đầu transaction, trước khi cờ `readOnly` được đặt; lazy proxy trì hoãn tới câu SQL đầu tiên.

::::deep[Đo lag, failover và replica không phải backup]
- **Đo lag MySQL**: `SHOW REPLICA STATUS` → `Seconds_Behind_Source`, nhưng nó có thể báo 0 khi luồng I/O còn chưa nhận kịp từ source (chỉ so với các event đã nhận) và `NULL` khi replication dừng. Chắc hơn: bảng heartbeat (pt-heartbeat) primary ghi `NOW(6)` mỗi giây. **PostgreSQL**: `pg_stat_replication` trên primary (byte và thời gian trễ), `pg_last_wal_replay_lsn()` trên standby.
- **Failover**: phát hiện (nhiều thành phần cùng xác nhận) → chọn ứng viên có GTID/LSN mới nhất (bất đồng bộ có thể mất giao dịch) → **fencing** tước quyền ghi primary cũ trước, thiếu là **split-brain** → đổi đường đi client (DNS, VIP, proxy; nhớ cache DNS của JVM) → primary cũ dựng lại làm replica (`pg_rewind`). Công cụ: Patroni, Orchestrator, RDS Multi-AZ, Aurora.
- **Replica không phải backup**: `DELETE` thiếu `WHERE` tới replica trong vài mili giây. Backup là bản chụp cộng log để khôi phục về một giây cụ thể.
- **Routing ở proxy** (ProxySQL, Pgpool-II, reader endpoint của cloud) không cần sửa code, nhưng không biết "user này vừa ghi"; thường proxy route thô, app quyết định khi nào bắt buộc primary.
- **Multi-primary** phải giải xung đột ghi (last-write-wins lặng lẽ mất dữ liệu; certification bắt retry); đa số hệ thống chọn một primary + replica.
::::

## 4. Làm việc với AI

**Giao cho AI:** routing DataSource, filter ghim primary, test Testcontainers có replica thật để thấy lag.

**Tự kiểm:**

- [ ] Có `LazyConnectionDataSourceProxy`; log xác nhận `readOnly` thật sự đi replica.
- [ ] Màn hình ngay sau khi ghi đọc primary hoặc dùng dữ liệu vừa ghi.
- [ ] Mọi "kiểm tra rồi ghi" chạy trên primary trong cùng transaction, có `UNIQUE` hoặc khoá.
- [ ] Có cảnh báo lag theo heartbeat, không chỉ `Seconds_Behind_Source`.

## 5. Bài tập

### Bài 1: Chọn nơi đọc cho ba màn hình

Primary + 2 replica, lag p99 800 ms. (a) Trang "đơn hàng của tôi" ngay sau khi đặt. (b) Danh sách sản phẩm công khai. (c) API kiểm tra mã giảm giá còn lượt trước khi áp vào đơn. AI đề xuất "mọi GET đọc replica". Bạn chọn gì?

::::deep[Lời giải Bài 1]
- **(a)** Read-your-writes bắt buộc: ghim user vào primary 3–5 giây sau khi đặt (vài lần lag p99), hoặc trả dữ liệu đơn ngay trong response đặt hàng.
- **(b)** Replica, thậm chí cache/CDN vài chục giây.
- **(c)** "Đọc để quyết định ghi": trừ lượt trên primary trong cùng transaction: `UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, kiểm số dòng. Replica sai cả khi lag bằng 0.
::::

### Bài 2: Đọc sự cố lag lên phút

Mỗi đêm 1 giờ, lag replica PostgreSQL lên 4 phút, trang "lịch sử giao dịch" hiện thiếu dữ liệu; sáng ra hết. Cùng giờ có job `UPDATE ledger SET archived = true WHERE created_at < now() - interval '1 year'` chạy một transaction. Ngoài ra, báo cáo chạy trên standby thỉnh thoảng bị huỷ với "canceling statement due to conflict with recovery". Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
- **Lag**: transaction cập nhật hàng triệu dòng sinh WAL nhanh hơn tốc độ một tiến trình replay của standby áp dụng kịp. Sửa: chia job theo lô (vài nghìn dòng mỗi transaction, nghỉ giữa các lô), theo dõi lag và tạm dừng khi vượt ngưỡng.
- **Báo cáo bị huỷ**: truy vấn dài trên hot standby xung đột với WAL đang áp dụng; standby chờ tối đa `max_standby_streaming_delay` (30 giây) rồi huỷ. Chọn: tách replica riêng cho báo cáo với delay lớn hơn, hoặc bật `hot_standby_feedback` (đổi lại primary giữ dead tuple lâu hơn, bảng phình).
- **Trang lịch sử**: ghim primary sau giao dịch mới, hoặc hiển thị "dữ liệu cập nhật đến ..." khi lag vượt ngưỡng.
::::

## Tóm tắt

- Replica scale đọc, không scale ghi; mặc định bất đồng bộ nên có lag.
- Read-your-writes: đọc primary sau khi ghi, ghim vài giây, hoặc theo LSN/GTID.
- Đọc để quyết định ghi luôn trên primary, trong cùng transaction.
- Spring: routing DataSource + `LazyConnectionDataSourceProxy`.
- Failover cần fencing; replica không phải backup.

Đọc thêm: [Sharding: chọn shard key và resharding](/posts/sharding-chon-shard-key-va-resharding).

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
