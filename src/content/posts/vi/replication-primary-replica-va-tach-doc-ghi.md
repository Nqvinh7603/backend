---
title: "Replication primary–replica và tách đọc/ghi: replication lag, read-your-writes và failover"
description: "Đổi tên xong, tải lại trang vẫn thấy tên cũ, vì trang đọc từ bản sao chưa kịp cập nhật. Lúc nào đọc replica được, lúc nào phải hỏi primary, cấu hình trong Spring ra sao và chuyện gì xảy ra khi primary chết."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

:::summary
Replica giúp chia tải đọc, không giúp gì cho tải ghi, và luôn chậm hơn primary một chút. Người vừa ghi xong thì nên đọc primary, hoặc đọc replica nào đã đuổi kịp lần ghi đó. Còn đọc để quyết định có ghi hay không thì lúc nào cũng phải làm trên primary.
:::

::::sheet
### Replica chia tải đọc cho primary
**Primary** nhận mọi lệnh ghi, còn **replica** là bản sao phục vụ đọc. Web điển hình có 90–95% là đọc, nên thêm hai replica thì năng lực đọc tăng gần gấp ba.

- Chia được tải đọc mà không đổi schema
- Có sẵn bản sao ở máy khác để failover
- Báo cáo và backup không đụng tới primary
- Nghẽn ở phía ghi thì phải sharding

### Primary gửi WAL hoặc binlog cho replica
Primary ghi thay đổi vào log tuần tự, replica kéo log về và áp dụng đúng thứ tự. Vị trí trong log được xác định bằng GTID (MySQL) hoặc LSN (PostgreSQL).

```mermaid
flowchart TD
  A["App ghi"] --> P["Primary commit"]
  P --> L["binlog hoặc WAL"]
  L -->|"bất đồng bộ"| R["Replica phát lại"]
  R --> Q["App đọc thường"]
```

### Replication đồng bộ và bất đồng bộ
Primary chờ replica thì failover ít mất dữ liệu hơn. Đổi lại, commit chậm hơn và có thể treo khi replica lỗi.

| Chế độ | Commit trả về khi | Mất dữ liệu |
| --- | --- | --- |
| Bất đồng bộ | Primary ghi xong log | Có thể mất |
| Bán đồng bộ MySQL | Một replica đã nhận log | Khó mất |
| PG `remote_apply` | Standby đã áp dụng xong | Khó mất, đọc thấy ngay |

### Replication lag và read-your-writes
**Replication lag** thường dưới một giây nhưng có thể lên hàng phút. **Read-your-writes** nghĩa là người vừa ghi phải đọc thấy dữ liệu mình vừa ghi.

| Cách | Đánh đổi |
| --- | --- |
| Đọc primary sau khi ghi | Dễ làm, hay quên ở màn hình kế tiếp |
| Ghim primary 5 giây | Sai khi lag dài hơn 5 giây |
| Chờ replica tới đúng LSN/GTID | Chính xác, phải nhớ vị trí lần ghi |

### Routing đọc/ghi trong Spring Boot
Transaction có `readOnly = true` đi replica, còn lại đi primary. Phải bọc bằng `LazyConnectionDataSourceProxy`, vì Spring lấy connection trước khi cờ read-only được đặt.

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
Chặn primary cũ không cho ghi (fencing), đưa replica có log mới nhất lên thay, rồi trỏ client sang đó. Thiếu fencing thì có thể có hai primary cùng nhận ghi, gọi là split-brain.

- Nhiều thành phần cùng xác nhận primary đã chết
- Giao dịch chưa tới replica nào sẽ mất
- Primary cũ dùng `pg_rewind` để làm replica

### Ghi nhớ
- Replica tăng năng lực đọc, không tăng năng lực ghi.
- Bán đồng bộ không làm hết replication lag.
- Mặc định đọc primary, chỉ đọc replica khi chấp nhận dữ liệu cũ.
- Replica không thay được backup vì `DROP TABLE` cũng được sao chép.
### Điểm phỏng vấn
- Giữ read-your-writes thế nào? → Đọc primary sau khi ghi, hoặc chờ replica tới LSN/GTID.
- Bất đồng bộ khác bán đồng bộ thế nào? → Bán đồng bộ chờ một replica nhận log.
- Khi nào thêm replica không giúp? → Khi nghẽn ở phía ghi, lúc đó cần sharding.
### Lỗi thường gặp
- Kiểm tra email trùng hay tồn kho trên replica rồi ghi lên primary.
- Quên `LazyConnectionDataSourceProxy` nên mọi transaction vẫn đi primary.
- Failover không fencing nên hai primary cùng nhận ghi.
::::

Team thêm hai replica và cho mọi method `@Transactional(readOnly = true)` đọc ở đó. Database chính nhẹ hẳn. Hôm sau có hai phiếu lỗi. Một người đổi tên, trang tải lại vẫn hiện tên cũ, bấm F5 thì đúng. Và có hai tài khoản trùng email, dù code có kiểm tra trước khi tạo.

Cả hai đều liên quan tới việc đọc ở replica, nhưng phải sửa bằng hai cách khác nhau.

## Replication lag: replica luôn chậm hơn primary

Primary nhận mọi lệnh ghi và ghi chúng vào một log tuần tự (WAL ở PostgreSQL, binlog ở MySQL). Replica kéo log về và áp dụng lại đúng thứ tự. Mặc định primary báo commit thành công ngay, không chờ replica. Khoảng trễ từ lúc primary commit tới lúc replica có dữ liệu gọi là replication lag. Nó thường dưới một giây, nhưng một câu `UPDATE` vài triệu dòng có thể kéo nó lên hàng phút.

Có thể bắt primary chờ. MySQL bán đồng bộ (semi-sync) chờ một replica nhận được log, nhờ vậy primary chết cũng khó mất dữ liệu. Nhưng replica nhận được log chưa có nghĩa là đã áp dụng xong, nên người đổi tên vẫn có thể thấy tên cũ. PostgreSQL với `synchronous_commit = remote_apply` thì chờ tới khi standby áp dụng xong, và mọi lần commit đều chậm theo.

Replica nào cũng phải áp dụng lại mọi lệnh ghi, nên thêm replica không giúp gì khi bạn nghẽn ở phía ghi.

## Read-your-writes: đọc primary ngay sau khi ghi

```mermaid
flowchart LR
  App["Ứng dụng"] -->|"ghi"| P[("Primary")]
  App -->|"đọc thường"| R1[("Replica 1")]
  App -->|"đọc ngay sau khi ghi"| P
  P -->|"binlog / WAL, bất đồng bộ"| R1
  F{"Primary chết?"} -->|"promote"| R1
  F -.->|"fencing"| P
```

Lỗi đổi tên có ba cách sửa. Đơn giản nhất là API trả luôn hồ sơ vừa lưu, khỏi đọc lại. Khi còn những trang khác cũng hiện tên đó, hãy ghim người này vào primary vài giây sau mỗi lần ghi, tức là mọi lần đọc của họ trong khoảng đó đều đi primary. Chọn số giây dài hơn lag p99 vài lần. Mình chọn cách này trước vì không phải sửa từng câu truy vấn, nhưng nó sẽ sai khi lag dài hơn số giây đã chọn.

Cách chính xác nhất là nhớ vị trí trong log của lần ghi rồi chỉ đọc ở replica đã áp dụng tới đó. Trước đây phải tự theo dõi từng replica. PostgreSQL 19 có sẵn lệnh `WAIT FOR LSN '0/0306EE20'` chạy trên standby, chờ tới khi dữ liệu tới nơi rồi bạn đọc. Nhớ đặt `TIMEOUT`, vì mặc định nó chờ mãi.

## Chặn trùng email: dùng UNIQUE trên primary

Lỗi hai tài khoản trùng email thì ghim hay chờ cũng không hết. Giả sử lag bằng 0, hai request đăng ký chạy song song vẫn cùng đọc thấy "chưa có email này" rồi cùng ghi. Đọc để quyết định ghi thì phải nằm trong cùng transaction với lần ghi, trên primary, và database phải chặn được lần ghi thứ hai bằng ràng buộc `UNIQUE`, một câu `UPDATE` có điều kiện, hoặc khoá dòng. Tồn kho, số dư, lượt dùng mã giảm giá đều thuộc nhóm này.

## Tách đọc/ghi trong Spring Boot: AbstractRoutingDataSource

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
```

Thiếu `LazyConnectionDataSourceProxy` ở dòng cuối thì mọi thứ vẫn chạy, không báo lỗi, và mọi truy vấn vẫn đi primary. Lý do là Spring lấy connection ngay khi mở transaction, trước lúc cờ `readOnly` được đặt. Lớp bọc này đợi tới câu SQL đầu tiên mới lấy.

Không cần ghim thì khỏi viết class định tuyến: từ Spring 6.1.2, chính lớp bọc đó có `setReadOnlyDataSource(replica)`. Làm cách nào cũng nên bật log một lần để kiểm tra truy vấn đọc có sang replica thật không.

## Failover: fencing primary cũ rồi promote replica

Khi primary chết, phải chọn replica có log mới nhất để đưa lên thay. Trước đó phải chặn primary cũ không cho ghi nữa, việc này gọi là fencing. Bỏ qua bước này thì lúc mạng nối lại sẽ có hai primary cùng nhận ghi, dữ liệu tách thành hai nhánh và rất khó ghép. Patroni hay dịch vụ database của cloud làm sẵn chuỗi việc này, đừng tự viết script. Với replication bất đồng bộ, vài giao dịch cuối có thể mất, nên nói trước điều đó với phía nghiệp vụ.

Có replica rồi vẫn phải backup. Ai đó chạy `DELETE` quên `WHERE` thì replica làm theo chỉ sau vài mili giây.

## Bài tập

### Bài 1: Chọn primary hay replica cho ba API

Một primary, hai replica, lag p99 là 800 ms. (a) Trang "đơn hàng của tôi" ngay sau khi đặt. (b) Danh sách sản phẩm công khai. (c) API kiểm tra mã giảm giá còn lượt không trước khi áp vào đơn. AI đề xuất mọi `GET` đọc replica. Bạn chọn thế nào?

::::deep[Lời giải Bài 1]
(a) Ghim người dùng vào primary 3 tới 5 giây sau khi đặt, hoặc trả đơn vừa tạo ngay trong response.

(b) Đọc replica, thậm chí cache vài chục giây.

(c) Đây là đọc để quyết định ghi. Trừ lượt ngay trên primary: `UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, rồi xem số dòng bị sửa. Đọc ở replica thì sai cả khi lag bằng 0.
::::

### Bài 2: Lag của standby PostgreSQL lên 4 phút mỗi đêm

Đêm nào tới 1 giờ lag của standby PostgreSQL cũng lên 4 phút, trang lịch sử giao dịch thiếu dữ liệu, sáng ra lại bình thường. Cùng giờ đó có job chạy `UPDATE ledger SET archived = true WHERE created_at < now() - interval '1 year'` trong một transaction. Báo cáo chạy trên standby thỉnh thoảng còn bị huỷ với lỗi "canceling statement due to conflict with recovery". Chuyện gì đang xảy ra, và sửa sao?

::::deep[Lời giải Bài 2]
Job sửa hàng triệu dòng, sinh WAL nhanh hơn tốc độ standby áp dụng. Chia nó thành từng lô vài nghìn dòng, nghỉ giữa các lô, thấy lag vượt ngưỡng thì dừng chờ.

Báo cáo bị huỷ vì truy vấn dài xung đột với phần WAL đang cần áp dụng. Standby chờ tối đa `max_standby_streaming_delay` (mặc định 30 giây) rồi huỷ truy vấn. Dựng riêng một standby cho báo cáo với thời gian chờ dài hơn, hoặc bật `hot_standby_feedback` và chấp nhận primary phải giữ dòng cũ lâu hơn nên bảng phình ra.

Trang lịch sử thì ghim primary sau giao dịch mới, hoặc ghi rõ "dữ liệu tới lúc..." khi lag cao.
::::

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
