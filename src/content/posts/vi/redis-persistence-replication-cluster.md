---
title: "Redis: persistence, replication, Sentinel và Cluster"
description: "Redis giữ dữ liệu qua restart bằng RDB, AOF hay cả hai; replication bất đồng bộ mất gì khi failover; Sentinel bầu master mới ra sao; Cluster chia 16.384 hash slot, chuyển hướng MOVED/ASK và giới hạn lệnh nhiều key. Kèm cách chọn chế độ triển khai, và Redis 8 khác Valkey ở đâu."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [redis-persistence, aof, rdb, redis-replication, redis-sentinel, redis-cluster]
---

> Cụm bài **Redis**: [1. Redis bên trong: vì sao nhanh](/posts/redis-ben-trong-vi-sao-nhanh) · **2. Persistence, replication, Sentinel và Cluster** · [3. Chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te)

:::summary
```mermaid
flowchart LR
  W["Lệnh ghi"] --> P["Disk: RDB, AOF"]
  W --> R["Replica: bất đồng bộ"]
  P --> P2["Restart còn gì"]
  R --> R2["Failover mất gì"]
  R2 --> S["Sentinel hoặc Cluster"]
```

- RDB chụp cả dataset qua `fork()`: nạp nhanh, nhưng mất mọi thay đổi từ lần chụp cuối.
- AOF `everysec` (mặc định) mất tối đa ~1 giây khi cả máy chết; hybrid ghép đầu RDB, đuôi AOF.
- Replication bất đồng bộ: "OK" vẫn mất khi failover; `WAIT`, `min-replicas-to-write` chỉ thu hẹp rủi ro.
- Sentinel cần đa số để bầu leader nên tối thiểu 3; Cluster chia 16.384 slot, lệnh nhiều key phải cùng slot.
- Valkey là fork BSD của Redis 7.2.4, cùng giao thức; Redis 8.4 và Valkey 9.0 đều chuyển slot nguyên khối.

**Đọc tiếp nếu:** bạn sắp dùng Redis cho session, hàng đợi hay khoá, hoặc phải chọn giữa Sentinel và Cluster, Redis và Valkey.
:::

::::sheet
### RDB, AOF và hybrid
Redis chạy trên RAM nên cần **persistence**. RDB chụp cả dataset, **AOF** ghi từng lệnh, hybrid gộp cả hai (mặc định từ 5.0).

| Chế độ | Mất tối đa khi cả máy chết |
| --- | --- |
| RDB | Mọi thay đổi từ lần chụp cuối |
| AOF `everysec` (mặc định) | ~1 giây |
| AOF `always` | Gần như không |
| Hybrid | Như AOF, nạp nhanh như RDB |

### Fork và copy-on-write
`BGSAVE` gọi **`fork()`**: con ghi snapshot, cha vẫn phục vụ. Trang nào cha sửa sau fork mới bị copy (**copy-on-write**), xấu nhất bộ nhớ gần gấp đôi.

```mermaid
flowchart TD
  M["Tiến trình chính"] -->|fork| C["Tiến trình con"]
  M --> W["Ghi mới: trang bị copy"]
  C --> F["dump.rdb.tmp"]
  F -->|"rename nguyên tử"| R["dump.rdb"]
```

### Replication bất đồng bộ
Master trả **"OK" trước khi** replica nhận lệnh. Master chết ngay sau đó thì lệnh mất khi replica lên thay.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Master
  participant R as Replica
  C->>M: SET order:1 paid
  M-->>C: OK
  Note over M: chết trước khi gửi
  C->>R: GET order:1
  R-->>C: nil
```

### Sentinel tự động failover
Các tiến trình riêng giám sát master. **Quorum** đánh dấu master chết, nhưng bầu leader cần **đa số**, nên tối thiểu 3 sentinel.

- SDOWN: một sentinel thấy master im lặng
- ODOWN: đủ quorum đồng ý master chết
- Leader đưa replica tốt nhất lên master
- Client hỏi sentinel master hiện tại là ai

### Redis Cluster
Chia keyspace thành **16.384 slot** theo `CRC16(key) mod 16384`, mỗi master giữ một tập slot. Lệnh nhiều key chỉ chạy trong một slot.

| Khái niệm | Ý nghĩa |
| --- | --- |
| `MOVED` | Slot chuyển hẳn, cập nhật bảng |
| `ASK` | Slot đang chuyển, chỉ lần này |
| Hash tag `{34}` | Chỉ băm phần trong ngoặc |
| `CROSSSLOT` | Lỗi khi key khác slot |

### Ghi nhớ
- Cache thuần: tắt persistence; cần bền: AOF `everysec` + hybrid.
- `WAIT`, `min-replicas-to-write` chỉ thu hẹp khoảng có thể mất ghi.
- Vừa một máy thì Sentinel thường đủ; vượt thì Cluster.
- Không chế độ nào làm Redis không mất dữ liệu.
### Điểm phỏng vấn
- RDB và AOF? → Snapshot định kỳ so với log từng lệnh.
- Vì sao cần 3 sentinel? → Bầu leader cần đa số sentinel còn sống.
- MOVED và ASK? → Chuyển hẳn, cập nhật bảng; ASK chỉ một lần.
### Lỗi thường gặp
- `fork()` instance 50 GB: dừng hàng trăm ms, có thể OOM.
- Đọc từ replica cho read-your-writes: thấy dữ liệu cũ.
- `MGET` hai key khác slot mà không có hash tag.
::::

## 1. Vấn đề thật

Redis 3 GB giữ session và giỏ hàng: một master, hai replica, ba sentinel. 14:02 máy chạy master mất điện; 40 giây sau một replica lên thay. 1.200 giỏ hàng vừa nhận "OK" biến mất, và log ứng dụng không có lỗi nào.

## 2. Vì sao Redis vẫn mất dữ liệu

**Ý chính:** Redis trả lời từ RAM, rồi mới đẩy lệnh đi hai hướng: xuống disk và sang replica. Mỗi hướng có một khoảng trễ; lệnh nằm trong khoảng đó mất khi máy chết.

Hình dung: RDB là ảnh chụp cả căn phòng, AOF là cuốn nhật ký ghi từng việc; replica là người chép lại nhật ký, nhưng luôn chép chậm vài dòng.

```mermaid
flowchart LR
  C["Client"] -->|SET| M["Master: RAM"]
  M -->|"OK ngay"| C
  M -->|"write()"| PC["Page cache của OS"]
  PC -->|"fsync mỗi giây"| D[("Disk: AOF")]
  M -->|"stream bất đồng bộ"| R["Replica"]
```

| Khoảng có thể mất | Mất khi | Thu hẹp bằng |
| --- | --- | --- |
| Từ lần chụp RDB cuối (vài phút) | Tiến trình hoặc máy chết, chỉ bật RDB | Bật AOF |
| Phần chưa `fsync` (~1 giây với `everysec`) | Cả máy chết; tiến trình chết thì không mất | `appendfsync always` (chậm) |
| Lệnh chưa tới replica | Master chết, replica lên thay | `WAIT`, `min-replicas-to-write` |

Lỗi này không riêng Redis: PostgreSQL với replica bất đồng bộ, Kafka `acks=1`, MongoDB `w: 1` có cùng khoảng hở khi failover.

## 3. Mô hình tư duy

**Ý chính:** hỏi hai câu theo thứ tự: mất thì dựng lại được không (chọn persistence), rồi dữ liệu và lượng ghi có vừa một máy không (chọn Sentinel hay Cluster).

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tắt persistence | Cache thuần, nạp lại từ DB được | Session, khoá, hàng đợi |
| RDB | Mất vài phút được: bảng xếp hạng, thống kê | Cần mất dưới 1 giây |
| AOF `everysec` + hybrid | Session, hàng đợi, khoá, bộ đếm hạn mức | Không được mất lệnh ghi nào |
| Sentinel | Vừa một máy (vài chục GB), cần failover tự động | Vượt một node |
| Cluster | Vượt một node, hoặc cần `fork()` nhanh | Cần lệnh nhiều key tuỳ ý |
| Redis làm nguồn sự thật | | Tiền, giữ ghế, đơn hàng: dùng database commit đồng bộ |

Ba quy tắc:

- Không chế độ nào làm Redis không mất dữ liệu: replication luôn bất đồng bộ.
- Vừa một máy thì Sentinel thường đủ; đừng mặc định Cluster.
- Redis hay Valkey không đổi hai câu trả lời trên; chỗ khác nhau ở mục 4.

## 4. Trong Redis, Valkey và Spring

**Ý chính:** cấu hình server quyết định mất bao nhiêu; code Java chỉ cần biết master ở đâu, đọc từ đâu, ghi nào phải chờ replica.

```java
// application.yml (Spring Boot, Lettuce):
//   spring.data.redis.sentinel.master: mymaster
//   spring.data.redis.sentinel.nodes: s1:26379,s2:26379,s3:26379
// Lettuce hỏi sentinel master hiện tại và tự chuyển khi failover.

@Bean
LettuceClientConfigurationBuilderCustomizer readFrom() {
    // Đọc replica cho danh mục, bảng xếp hạng; KHÔNG cho read-your-writes
    return builder -> builder.readFrom(ReadFrom.REPLICA_PREFERRED);
}

// Ghi quan trọng: chờ ít nhất 1 replica nhận, tối đa 100 ms
void markPaid(RedisCommands<String, String> redis, String orderId) {
    redis.set("order:" + orderId, "paid");
    long acked = redis.waitForReplication(1, 100);
    if (acked < 1) log.warn("order {} chưa tới replica", orderId); // vẫn có thể mất
}

// Cluster: key của cùng một user chung slot nhờ hash tag
String profile = "user_profile:{34}", session = "user_session:{34}";
```

Ngôn ngữ khác: Go `go-redis` có `NewFailoverClient` (Sentinel) và `NewClusterClient`; Node.js `ioredis` nhận `sentinels` hoặc `new Redis.Cluster`; Python `redis-py` có `Sentinel` và `RedisCluster`. Các client này nói chuyện được với Valkey; Valkey có thêm client riêng là GLIDE.

Redis 8 và Valkey 8/9 giữ chung RDB, AOF, Sentinel, Cluster của 7.2; khác biệt ở fold cuối mục.

::::deep[RDB: chụp nhanh toàn bộ, fork và copy-on-write]
Redis chạy trên RAM nên phải trả lời ba câu: **restart còn gì** (persistence), **máy chết thì sao** (replication, failover), **vượt một máy thì chia thế nào** (Cluster). Đọc trước [phần 1](/posts/redis-ben-trong-vi-sao-nhanh) nếu chưa rõ event loop đơn luồng và vai trò của `fork()`.

RDB chụp cả dataset định kỳ (mất vài phút), AOF ghi từng lệnh (mất ~1 giây), hybrid gộp cả hai; chọn theo vai trò của Redis.

`BGSAVE` `fork()` ra tiến trình con ghi snapshot, cha vẫn nhận lệnh; `SAVE` thì **chặn mọi lệnh**, gần như không dùng.

```mermaid
flowchart LR
  M[Tiến trình chính] -->|fork| C[Tiến trình con]
  M -->|tiếp tục nhận lệnh ghi| MEM[Trang bộ nhớ bị sửa được copy]
  C -->|đọc snapshot bộ nhớ tại lúc fork| F[dump.rdb.tmp]
  F -->|rename nguyên tử| R[dump.rdb]
```

**Copy-on-write**: chỉ trang cha sửa sau fork mới bị copy, xấu nhất bộ nhớ gần gấp đôi. Nạp nhanh, nhưng **mất mọi thay đổi từ lần chụp cuối**.

:::pitfall[`fork()` của một instance lớn chặn luồng chính, và copy-on-write có thể gây OOM]{level=senior}
`fork()` copy page table trên luồng chính, cỡ 10–20 ms mỗi GB: instance 50 GB dừng hàng trăm ms; `maxmemory` sát RAM thì OOM killer có thể giết Redis. Theo dõi `latest_fork_usec`, tắt Transparent Huge Pages, chừa 30–50% RAM.
:::

- `SAVE`: luồng chính tự ghi file tới khi xong; không dùng trên production. Lịch tự động theo `save`, mặc định Redis 7 `save 3600 1 300 100 60 10000`: chụp nếu 1 giờ có ≥1 thay đổi, 5 phút có 100, hoặc 1 phút có 10.000.
- `BGSAVE`: tiến trình con ghi snapshot từ bản sao bộ nhớ của nó. Cha và con dùng chung trang bộ nhớ; ghi càng nhiều lúc chụp, bộ nhớ càng tăng. RDB có thể mất vài phút dữ liệu.
- `fork()` copy bảng trang (page table).
- Ưu của RDB: file gọn, đọc tuần tự, không chạy lại lệnh, tiện backup và chuyển đi.
- 10–20 ms mỗi GB là số trên máy ảo; dừng xảy ra mỗi lần `BGSAVE` hay rewrite AOF. Lúc con ghi, trang cha sửa đều bị copy.
- `latest_fork_usec` nằm trong `INFO persistence`. Transparent Huge Pages làm copy-on-write copy cả trang 2 MB. Giữ mỗi instance vừa phải (vài chục GB trở xuống).
- Bẫy số 1 của persistence: `fork()` instance lớn chặn luồng chính hàng trăm ms, có thể OOM.
::::

::::deep[AOF: appendfsync, rewrite, multi-part AOF và khi disk chậm chặn luồng chính]
AOF (append-only file) ghi mọi lệnh ghi theo kiểu **chạy trước, log sau**; `appendfsync` quyết định mất bao nhiêu.

```mermaid
flowchart LR
  CMD[Lệnh ghi] --> EXE[Chạy trên bộ nhớ]
  EXE --> BUF[AOF buffer]
  BUF -->|write trước khi trả lời vòng sau| OS[Page cache của OS]
  OS -->|fsync theo appendfsync| DISK[(Disk)]
```

| `appendfsync` | Mất tối đa khi máy chết |
| --- | --- |
| `always` | Gần như không (vài lệnh trong vòng hiện tại) |
| `everysec` (mặc định) | ~1 giây, tới 2 giây nếu disk chậm |
| `no` | Vài chục giây |

Tiến trình chết thì phần đã `write()` vẫn còn trong page cache; chỉ khi **cả máy chết** phần chưa `fsync` mới mất.

- AOF là file chỉ ghi nối đuôi. `always`: fsync sau mỗi vòng event loop có lệnh ghi. `everysec`: fsync mỗi giây ở luồng nền. `no`: để OS tự flush (Linux thường ~30 giây).
- Tiến trình Redis chết (kill, crash): OS vẫn ghi page cache xuống. Cả máy chết: mất điện, kernel panic.
- Nhược của AOF: file to hơn RDB, nạp chậm hơn (chạy lại lệnh), và `always` hay disk nghẽn có thể làm chậm luồng chính.

Log **sau** khi chạy có hai lợi: không phải kiểm tra cú pháp trước (lệnh sai bị từ chối khi chạy nên không vào log), và việc ghi log không làm chậm chính lệnh đó. Cái giá: chết giữa lúc chạy xong và chưa log thì mất lệnh đó.

AOF lớn dần, nên Redis **rewrite** định kỳ (`BGREWRITEAOF`, tự động theo `auto-aof-rewrite-percentage 100` và `auto-aof-rewrite-min-size 64mb`): tiến trình con ghi lại trạng thái hiện tại bằng ít lệnh nhất (1.000 lần `INCR` thành một `SET`).

Từ Redis 7.0, AOF là **multi-part**: một file base, các file incr và một manifest, trong thư mục `appendonlydir` (đặt bằng `appenddirname`). Rewrite chỉ tạo base mới và mở incr mới, không còn phải giữ buffer rewrite trong bộ nhớ như trước. Valkey kế thừa nguyên cơ chế này. Redis 8.10 (7/2026) thêm họ lệnh `BACKUP` (`BACKUP START`, `BACKUP SEAL`, `BACKUP CLEANUP`) dựng trên multi-part AOF để backup không phải tạm tắt rewrite.

:::pitfall[Disk chậm làm AOF `everysec` chặn luồng chính, không chỉ mất 1 giây dữ liệu]{level=senior}
Với `everysec`, `fsync` chạy ở luồng nền. Nhưng nếu lần `fsync` trước chưa xong sau 2 giây (disk nghẽn, chung disk với rewrite AOF hay backup), luồng chính **chờ** ở lần `write()` tiếp, và log ghi "Asynchronous AOF fsync is taking too long (disk is busy?)". Lúc đó latency mọi lệnh tăng vọt.

Đặt AOF trên disk riêng, cân nhắc `no-appendfsync-on-rewrite yes` (chấp nhận mất nhiều hơn khi đang rewrite), và cảnh báo trên `aof_delayed_fsync` trong `INFO persistence`.
:::
::::

::::deep[Hybrid: RDB ở đầu, AOF ở cuối, và chọn persistence theo vai trò]
Khi rewrite AOF, base ghi ở **định dạng RDB**, lệnh mới nối tiếp dạng AOF (`aof-use-rdb-preamble`, mặc định `yes` từ 5.0).

:::tradeoff[Chọn chế độ persistence theo vai trò của Redis]{level=senior}
- **Cache thuần**: tắt cả hai (`save ""`, `appendonly no`) hoặc RDB thưa.
- **Mất vài phút chấp nhận được**: RDB.
- **Cần bền** (session, hàng đợi, khoá): AOF `everysec` + hybrid, cộng RDB để backup.
- **Không được mất lệnh ghi nào**: Redis sai công cụ, vì replication vẫn bất đồng bộ.
:::

- `aof-use-rdb-preamble` có từ Redis 4.0. Nạp nhanh gần như RDB, mất ít như AOF. Khởi động thì nạp phần RDB rồi chạy lại phần lệnh còn lại. Nhược: file không đọc được bằng mắt (đầu là nhị phân), và Redis trước 4.0 không đọc được; điều thứ hai nay gần như vô nghĩa.
- Cache thuần: mất thì nạp lại từ DB; RDB thưa để restart không bị "cache lạnh". Mất vài phút được: bảng xếp hạng tính lại được, thống kê. Cần bền còn gồm bộ đếm hạn mức; backup RDB đưa ra ngoài; mất tối đa ~1 giây khi cả máy chết.
- Không được mất lệnh ghi nào: kể cả `appendfsync always`, failover vẫn có thể mất dữ liệu. Dùng database commit đồng bộ, hoặc MemoryDB (ghi log đa vùng trước khi trả lời).
::::

::::deep[Replication: PSYNC, full sync, partial sync và bẫy backlog 1 MB]
Master stream lệnh ghi **bất đồng bộ** cho replica: được trải đọc và dự phòng nóng, đổi lại có thể mất ghi khi failover. Replica đồng bộ bằng `PSYNC`: lần đầu hoặc tụt quá xa thì full sync (gửi cả RDB), đứt ngắn thì partial sync từ backlog. Failover là việc của Sentinel hoặc Cluster.

1. Replica (tên cũ là slave, đổi từ 5.0) kết nối, gửi `PSYNC <replid> <offset>`.
2. Lần đầu hoặc tụt quá xa: **full sync**. Master tạo RDB và gửi; trong lúc đó gom lệnh mới vào buffer, gửi tiếp sau khi replica nạp xong. Từ Redis 7, mặc định `repl-diskless-sync yes`: stream thẳng qua socket, không ghi file.
3. Sau đó master **stream từng lệnh ghi**, bất đồng bộ.
4. Đứt ngắn: **partial sync**. **Replication backlog** là bộ đệm vòng chứa lệnh gần nhất (mặc định `repl-backlog-size 1mb`). Offset replica còn trong backlog thì chỉ gửi phần thiếu.

Redis 8.0 đổi cách full sync: snapshot và dòng lệnh mới chạy song song trên hai kết nối, phần lệnh tích luỹ được giữ ở replica thay vì master. Trong benchmark của Redis (10 GB dữ liệu, 25 GB thay đổi), full sync nhanh hơn 18% (101 so với 123 giây) và buffer đỉnh trên master giảm 35%. Valkey 8.0 có cơ chế tương tự tên **dual-channel replication**, bật bằng `dual-channel-replication-enabled yes` trên cả hai phía và cần `repl-diskless-sync`.

:::pitfall[Backlog replication 1 MB mặc định làm replica full sync lại mỗi lần mạng chập chờn]{level=senior}
Ghi 5 MB/giây thì backlog 1 MB chỉ giữ 0,2 giây lệnh. Replica mất kết nối 1 giây là rơi khỏi backlog, phải full sync: master `fork()`, gửi cả dataset qua mạng, replica xoá dữ liệu cũ và nạp lại.

Nếu lệnh tích luỹ trong lúc full sync vượt `client-output-buffer-limit replica` (mặc định 256 MB / 64 MB trong 60 giây), master cắt kết nối và full sync bắt đầu lại, không bao giờ xong. Đặt `repl-backlog-size` = lượng ghi mỗi giây × số giây mất kết nối muốn chịu (thường hàng trăm MB), và nới buffer replica.
:::
::::

::::deep[Bất đồng bộ nghĩa là có thể mất dữ liệu: WAIT, min-replicas và đọc từ replica]
Master trả "OK" **trước khi** replica nhận lệnh; master chết ngay sau đó thì lệnh mất dù client đã thấy thành công.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Master
  participant R as Replica
  C->>M: SET order:1 paid
  M-->>C: OK
  Note over M: master chết trước khi gửi lệnh
  Note over R: replica được bầu làm master mới
  C->>R: GET order:1
  R-->>C: nil
```

Hai công cụ giảm rủi ro chứ không loại bỏ:

| Công cụ | Làm gì |
| --- | --- |
| `WAIT numreplicas timeout` | Chặn tới khi ít nhất N replica đã nhận (chưa chắc fsync) |
| `min-replicas-to-write N` + `min-replicas-max-lag S` | Master **từ chối ghi** nếu ít hơn N replica trễ ≤ S giây |

- `WAIT` làm lệnh ghi "gần đồng bộ": client chặn tới khi lệnh ghi trước đó được N replica xác nhận. Timeout thì lệnh vẫn đã chạy trên master.
- `min-replicas-to-write` giới hạn khoảng thời gian có thể mất dữ liệu khi master bị cô lập (**split brain**: hai node cùng tưởng mình là master).

Replica có thể trễ vài ms tới vài giây: hợp với danh mục, bảng xếp hạng; sai cho **read-your-writes** (đọc lại ngay thứ mình vừa ghi). Lettuce chọn bằng `ReadFrom.REPLICA_PREFERRED` hoặc `ReadFrom.UPSTREAM`.
::::

::::deep[Sentinel: SDOWN, ODOWN, bầu leader và master cũ bị cô lập]
Các tiến trình riêng (thường 3 hoặc 5, trên máy khác nhau) giám sát master, tự đưa replica lên khi master chết, và chỉ cho client master hiện tại. Valkey có `valkey-sentinel` chạy cùng giao thức.

| Bước | Diễn ra thế nào |
| --- | --- |
| **SDOWN** | Một sentinel không thấy `PING` trả lời quá `down-after-milliseconds` |
| **ODOWN** | Đủ **quorum** đồng ý master chết |
| Bầu **leader** | Cần đa số tuyệt đối (kiểu Raft); leader promote replica tốt nhất |
| Service discovery | Client hỏi `SENTINEL get-master-addr-by-name mymaster` |

```mermaid
flowchart TB
  S1[Sentinel 1] -.giám sát.-> M[Master]
  S2[Sentinel 2] -.giám sát.-> M
  S3[Sentinel 3] -.giám sát.-> M
  M -->|replication| R1[Replica 1]
  M -->|replication| R2[Replica 2]
  APP[Ứng dụng] -->|hỏi master hiện tại| S1
  APP -->|đọc, ghi| M
```

Master mới lên sau vài giây tới vài chục giây; mọi lệnh ghi vẫn dồn vào **một master**.

:::pitfall[Hai sentinel không bao giờ đủ để failover an toàn]{level=senior}
Bầu leader cần **đa số** sentinel đang sống, không chỉ quorum: 2 sentinel mất 1 máy thì còn 1/2, không failover được. Dùng ít nhất 3 sentinel trên 3 máy độc lập; `min-replicas-to-write 1` để master cũ bị cô lập tự ngừng nhận ghi.
:::

- SDOWN là subjectively down ("mình thấy nó chết"), ODOWN là objectively down. Lettuce, Jedis hỗ trợ service discovery sẵn và tự chuyển khi failover.
- Client không hard-code master. Nhược khác của Sentinel: vẫn bất đồng bộ (failover có thể mất ghi), thêm tiến trình phải vận hành, không mở rộng ghi hay dung lượng. Không failover được đúng lúc cần nhất.
- Thứ tự ưu tiên khi chọn replica: `replica-priority`, rồi offset replication lớn nhất (dữ liệu mới nhất), rồi run ID nhỏ nhất. Leader gửi `REPLICAOF NO ONE` cho replica được chọn, rồi cấu hình các replica còn lại theo master mới.
- Máy mất thường chính là máy chạy master và một sentinel. 3 máy có thể là 3 vùng sẵn sàng độc lập.
- Master cũ bị cô lập mà còn sống vẫn nhận ghi từ client cùng phía, và các ghi đó mất khi nó quay lại làm replica.
::::

::::deep[Redis Cluster: hash slot, gossip, vì sao 16.384 slot]
Cluster chia keyspace cho nhiều master, mỗi master có replica và tự failover không cần Sentinel; đổi lại, lệnh nhiều key cần mọi key cùng slot. Có **16.384 hash slot**; key thuộc slot `CRC16(key) mod 16384`, mỗi master giữ một tập slot.

```mermaid
flowchart TB
  K1["CRC16(key2) mod 16384 = 4998"] --> M1["Master 1: slot 0-5460"]
  K2["CRC16(key1) mod 16384 = 9189"] --> M2["Master 2: slot 5461-10922"]
  K3["CRC16(foo) mod 16384 = 12182"] --> M3["Master 3: slot 10923-16383"]
  M1 --> S1[Replica 1]
  M2 --> S2[Replica 2]
  M3 --> S3[Replica 3]
```

Node trao đổi trạng thái qua **cluster bus** (cổng dữ liệu + 10000) bằng **gossip**; master im lặng quá `cluster-node-timeout` thì replica của nó lên thay. Cần đa số master thấy master đó im lặng thì replica mới xin bầu. **Gossip**: mỗi node kể cho vài node khác ai sống, ai giữ slot nào, tin lan dần ra cả cụm.

**Vì sao 16.384 mà không phải 65.536** (CRC16 cho tới 65.536 giá trị)? Mỗi gói heartbeat mang bitmap slot của node gửi: 16.384 bit = 2 KB, 65.536 bit = 8 KB, quá nặng cho gói gửi liên tục. Cluster thiết kế cho tối đa ~1.000 master, nên 16.384 slot là đủ mịn. Valkey 9.0 công bố chạy được cụm tới 2.000 node.

**Vì sao slot mà không phải consistent hashing?** Slot cho phép **di chuyển từng slot** tường minh (resharding, cân bằng), và trạng thái "slot nào ở đâu" là một bảng nhỏ mọi node và client đều cache được.
::::

::::deep[MOVED, ASK và chuyển slot nguyên khối]
Node không giữ slot thì trả lời chuyển hướng:

| Trả lời | Nghĩa | Client làm gì |
| --- | --- | --- |
| `-MOVED 3999 10.0.0.2:6379` | Slot đã chuyển hẳn | **Cập nhật bảng slot** rồi gửi lại |
| `-ASK 3999 10.0.0.3:6379` | Slot đang chuyển dở | Gửi `ASKING` rồi lệnh tới node mới **một lần** |

Lettuce, Jedis `JedisCluster` tải bảng slot lúc khởi động bằng `CLUSTER SHARDS` nên gửi đúng node ngay từ đầu. Client gửi lệnh tới node bất kỳ; với `ASK`, key này đã sang node mới và client không cập nhật bảng.

Cách chuyển slot cũ đi từng key (`CLUSTER SETSLOT ... MIGRATING/IMPORTING`, `CLUSTER GETKEYSINSLOT`, `MIGRATE`): trong lúc chuyển, client gặp `ASK`, lệnh nhiều key gặp `TRYAGAIN`, key lớn làm latency giật. **Atomic slot migration** chép cả slot cùng dòng lệnh mới sang node đích như một lần replication, rồi trao quyền sở hữu một lần; client chỉ thấy `MOVED` ở cuối.

| | Redis | Valkey |
| --- | --- | --- |
| Có từ | 8.4 (11/2025) | 9.0 (10/2025) |
| Lệnh | `CLUSTER MIGRATION IMPORT <start> <end>` gửi tới node đích | `CLUSTER MIGRATESLOTS SLOTSRANGE <start> <end> NODE <id>` |
| Theo dõi, huỷ | `CLUSTER MIGRATION STATUS`, `CLUSTER MIGRATION CANCEL` | `CLUSTER GETSLOTMIGRATIONS`, `CLUSTER CANCELSLOTMIGRATIONS` |

Benchmark của Redis: chuyển một phần ba số slot của cụm 3 shard (~5 GB) mất 6,4 giây, so với 192–219 giây theo kiểu từng key.
::::

::::deep[Hash tag, hàm băm slot bằng Java và bẫy tag quá rộng]
`MGET`, `SUNION`, `RENAME`, `MULTI`, Lua chỉ chạy khi mọi key cùng slot, nếu không trả `CROSSSLOT Keys in request don't hash to the same slot`. **Hash tag** `{...}` chỉ băm phần trong ngoặc: `user_profile:34` (slot 11933) và `user_session:34` (12053) thêm `{34}` thì cùng slot 9745.

Hash tag là phần `{...}` không rỗng; không có tag thì hai key trên có thể ở hai node nên `MGET` lỗi. Transaction `MULTI` và script Lua cũng bị giới hạn này.

:::pitfall[Hash tag quá rộng dồn cả dữ liệu vào một slot]{level=senior}
Hash tag để **gom vài key liên quan**, không phải để làm multi-key cho tiện. Tag theo thứ có rất nhiều key (`{tenant:big-customer}`, `{2026-11-18}`) dồn hàng triệu key và toàn bộ traffic vào **một slot trên một node**: node đó đầy bộ nhớ và quá tải trong khi node khác rảnh, và slot không chia nhỏ được. Chọn tag ở mức một thực thể (một user, một giỏ hàng, một chuyến bay); cần gom theo nhóm lớn thì thiết kế lại để khỏi cần lệnh nhiều key.
:::

Mình viết lại hàm băm của Redis bằng Java để kiểm tra:

```java
static int slot(String key) {
    int open = key.indexOf('{');
    if (open >= 0) {
        int close = key.indexOf('}', open + 1);
        if (close > open + 1) key = key.substring(open + 1, close); // chỉ băm phần trong {}
    }
    return crc16(key.getBytes(StandardCharsets.UTF_8)) & 16383;     // = mod 16384
}
```

```text
crc16("123456789") = 0x31C3     (đúng giá trị chuẩn CRC16-XMODEM trong tài liệu Redis)
foo                  -> 12182
user_profile:34      -> 11933
user_session:34      -> 12053
user_profile:{34}    -> 9745
user_session:{34}    -> 9745
{}user:34            -> 3665    (ngoặc rỗng: băm cả key)
```
::::

::::deep[Những thứ Cluster không cho]
Mở rộng được đọc, ghi lẫn dung lượng, nhưng Redis Cluster chỉ có database 0 (không `SELECT`; Valkey 9.0 cho nhiều database trong Cluster). Lệnh nhiều key chỉ trong một slot, `KEYS`/`SCAN` chỉ trên từng node, pub/sub phát tới mọi node (từ 7.0 có **sharded pub/sub** `SPUBLISH`).

- Mất vài tính năng của Redis một node; transaction, Lua cũng chỉ trong một slot; `SPUBLISH` giới hạn theo slot.
- Duyệt toàn bộ keyspace phải lặp `SCAN` qua mọi master.
- Client phải hỗ trợ cluster; vài thư viện cũ hoặc proxy không hỗ trợ.
- Vẫn bất đồng bộ (mất ghi khi failover), vận hành phức tạp hơn (resharding, cân bằng slot).
::::

::::deep[Chọn chế độ triển khai: trade-off chi tiết]
Chọn theo nhu cầu, không mặc định Cluster: vừa một máy thì Sentinel thường đủ.

| Chế độ | Khi nào |
| --- | --- |
| Một node (có thể kèm RDB) | Dev, cache phụ; không HA |
| Master + replica, failover thủ công | Dự phòng nóng, trải đọc, chịu vài phút gián đoạn |
| Sentinel | Dữ liệu vừa một máy (vài chục GB), cần failover tự động |
| Cluster | Dữ liệu hoặc lượng ghi vượt một node, hoặc muốn `fork()` nhanh |
| Managed (ElastiCache, Memorystore, Azure Cache) | Bớt phần lớn vận hành |

Cluster hay được khuyến nghị mặc định; mình nghĩ nên chọn theo nhu cầu. Cách tính "vừa một máy" (số lệnh mỗi giây, giới hạn ~32 GB mỗi instance) và chỗ Redis nằm giữa các tầng cache ở [Cache nhiều tầng và bộ đếm quy mô lớn](/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon).

:::tradeoff[Một node, master-replica, Sentinel hay Cluster]{level=senior}
- **Một node** (có thể kèm RDB): dev, cache phụ mất cũng không sao. Rẻ nhất, không HA.
- **Master + replica, failover thủ công**: muốn dự phòng nóng và trải đọc, chấp nhận vài phút gián đoạn khi chuyển tay.
- **Sentinel**: dữ liệu vừa một máy (vài chục GB), ghi vừa một luồng chạy lệnh, cần failover tự động. Giữ mọi lệnh nhiều key, `SELECT`, Lua tuỳ ý. Hợp với đa số hệ thống vừa và nhỏ.
- **Cluster**: dữ liệu hoặc lượng ghi vượt một node, hoặc muốn instance nhỏ để `fork()` nhanh. Phải thiết kế key với hash tag, chấp nhận giới hạn lệnh nhiều key.
- **Managed** (ElastiCache, Memorystore, Azure Cache): bớt phần lớn vận hành, nhưng vẫn phải hiểu các khái niệm trên để chọn cấu hình và đọc sự cố.
- Không chế độ nào biến Redis thành kho **không mất dữ liệu**: replication luôn bất đồng bộ.
:::
::::

::::deep[Redis 8 và Valkey: giống và khác ở persistence, replication, Cluster]
Tháng 3/2024 Redis chuyển từ BSD sang RSALv2/SSPLv1 từ bản 7.4; Linux Foundation fork bản 7.2.4 thành Valkey (BSD 3-clause). Redis 8.0 (5/2025) thêm lựa chọn AGPLv3. Chi tiết giấy phép ở [phần 1](/posts/redis-ben-trong-vi-sao-nhanh).

| | Redis 8.x | Valkey 8.x / 9.x |
| --- | --- | --- |
| Giấy phép | ≤ 7.2: BSD; 7.4: RSALv2/SSPLv1; từ 8.0: RSALv2, SSPLv1 hoặc AGPLv3 | BSD 3-clause |
| RDB, AOF, multi-part AOF, hybrid | Như mô tả ở trên | Giống (kế thừa từ 7.2) |
| Full sync | 8.0: snapshot và dòng lệnh chạy song song hai kết nối | 8.0: dual-channel replication (`dual-channel-replication-enabled`) |
| Sentinel | `redis-sentinel` | `valkey-sentinel`, cùng giao thức |
| Chuyển slot | Nguyên khối từ 8.4 | Nguyên khối từ 9.0 |
| Database trong Cluster | Chỉ db 0 | Nhiều db từ 9.0 |
| Module | 8.0 gộp Query Engine, JSON, time series và 5 cấu trúc xác suất vào bản chính | Module riêng (ví dụ Valkey Search) |

Chuyển sang Valkey: từ Redis ≤ 7.2 thì chép file RDB hoặc cho Valkey `REPLICAOF` Redis rồi `REPLICAOF NO ONE`; Cluster thì thêm node Valkey làm replica rồi `CLUSTER FAILOVER`. Tài liệu Valkey ghi rõ file dữ liệu của Redis 7.4 trở đi **không tương thích**, nên từ Redis 7.4+ hay 8 phải dùng cách khác (ví dụ chép theo key bằng công cụ ngoài).
::::

## 5. Làm việc với AI

**Ý chính:** cấu hình AI viết chạy ngay trên máy dev; bạn tự kiểm mất bao nhiêu khi một máy chết hoặc mạng chập chờn.

**Giao cho AI:** sinh `redis.conf`, `sentinel.conf`, docker-compose cho 1 master, 2 replica, 3 sentinel. Viết test chaos bằng Testcontainers: kill master, cắt mạng replica 30 giây. Tóm tắt `INFO replication`.

**Tự kiểm trong cấu hình AI viết:**

- [ ] Ít nhất 3 sentinel trên 3 máy khác nhau.
- [ ] Master tắt persistence thì không được tự restart (master rỗng sẽ xoá sạch replica).
- [ ] Session, khoá không chạy với `appendonly no`.
- [ ] `repl-backlog-size` = lượng ghi mỗi giây × số giây đứt mạng muốn chịu.
- [ ] `ReadFrom.REPLICA_PREFERRED` không nằm trên luồng read-your-writes.
- [ ] Hash tag ở mức một thực thể, không theo tenant hay theo ngày.
- [ ] Lệnh đúng bản: `CLUSTER MIGRATION` chỉ có ở Redis 8.4+, `CLUSTER MIGRATESLOTS` ở Valkey 9.0+.

**Prompt mẫu:**

```text
Đây là redis.conf, sentinel.conf và cấu hình Lettuce của service session (3 GB, 4.000 ghi/giây).
1. Với từng sự cố: tiến trình Redis chết, máy chạy master chết, mạng giữa master và replica đứt 30 giây,
   ước lượng số lệnh ghi có thể mất và giải thích vì sao.
2. Chỉ ra cấu hình nào khiến failover không chạy hoặc replica full sync lặp lại.
3. Ghi rõ đang giả định Redis hay Valkey, bản nào; lệnh nào chỉ có ở một bên.
Chưa sửa cấu hình cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán, không luyện gõ: duyệt cấu hình AI viết, chọn trong đề xuất, đọc sự cố.

### Bài 1: Duyệt cấu hình HA AI viết

AI sinh cấu hình Redis giữ session, mô tả "HA đầy đủ, không mất session". Hai máy, mỗi máy một Redis và một sentinel: `sentinel monitor mymaster 10.0.0.1 6379 1`. Master đặt `save ""`, `appendonly no` "vì replica đã có dữ liệu", systemd `Restart=always`. Tìm lỗi, cách chứng minh, cách sửa.

::::deep[Lời giải Bài 1]
- **Hai sentinel**: quorum 1 đánh dấu được ODOWN, nhưng bầu leader cần đa số sentinel đang sống. Mất máy chạy master là mất luôn một sentinel, còn 1/2: không failover. Đứt mạng giữa hai máy cũng vậy: không bên nào đủ đa số.
- **Master không persistence + tự restart**: Redis chết, systemd bật lại ngay với dataset rỗng, nhanh tới mức sentinel chưa kịp đánh dấu chết. Hai replica đồng bộ theo master rỗng và **xoá sạch** dữ liệu của chính chúng. Tài liệu replication của Redis cảnh báo đúng tình huống này.
- Chứng minh: chạy docker-compose, ghi 10.000 session, `kill -9` tiến trình master và để nó tự khởi động lại; đếm `DBSIZE` trên replica sau 5 giây. Tắt hẳn máy master để thấy không có failover.
- Sửa: 3 sentinel trên 3 máy, quorum 2; master bật AOF `everysec` + hybrid; nếu buộc phải tắt persistence trên master thì bỏ tự restart; thêm `min-replicas-to-write 1`.
::::

### Bài 2: Chọn trong đề xuất của AI cho ba Redis

Hệ thống đặt vé cần ba Redis. (a) Cache tìm chuyến bay, 8 GB. (b) Session của 2 triệu user, 3 GB, mất thì user đăng nhập lại. (c) Giữ ghế tạm 10 phút, 200 MB, mất thì có thể bán trùng ghế.

AI đề xuất "một Cluster 6 node cho cả ba, `appendfsync always`". Chọn persistence, HA, eviction cho từng cái; đề xuất sai ở đâu?

::::deep[Lời giải Bài 2]
Đề xuất của AI trộn ba vai trò vào một chỗ. Eviction của cache sẽ đẩy cả session ra ngoài. `always` làm chậm mọi lệnh mà vẫn mất ghi khi failover. 11 GB vừa một máy nên chưa cần Cluster.

- **(a) Cache tìm kiếm**: không persistence (hoặc RDB thưa để tránh cache lạnh), `allkeys-lru`, Sentinel hoặc một master + replica. Mất hết chỉ làm DB nóng lên một lúc; nên có cơ chế chống stampede khi khởi động lại.
- **(b) Session**: AOF `everysec` + hybrid, `noeviction` (không được tự bỏ session để nhường chỗ), Sentinel 3 node. Mất 1 giây session mới khi máy chết là chấp nhận được (user đăng nhập lại).
- **(c) Giữ ghế**: Redis **không nên** là nguồn sự thật. Ghế phải được giữ trong database bằng câu lệnh có điều kiện hoặc `SELECT ... FOR UPDATE` (xem [giữ ghế đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi)); Redis chỉ làm lớp chắn nhanh phía trước hoặc bộ hẹn giờ hết hạn. Lý do: failover bất đồng bộ có thể làm mất một bản ghi giữ ghế vừa ghi, và hai người cùng mua một ghế. Nếu vẫn dùng Redis, tách instance riêng, `noeviction`, AOF, `min-replicas-to-write 1`, và DB vẫn kiểm tra lần cuối.
::::

### Bài 3: Đọc sự cố replica full sync lặp lại

Master ghi trung bình 8 MB/giây lệnh replication, cao điểm 20 MB/giây. Mạng sang replica ở vùng khác có lúc chập chờn tới 30 giây. Sau đó log master lặp vài phút: `Unable to partial resync with replica ... for lack of backlog`, `Starting BGSAVE for SYNC`, `scheduled to be closed ASAP for overcoming of output buffer limits`; `latest_fork_usec` 600.000. Chẩn đoán, làm gì trong 15 phút, đặt `repl-backlog-size` bao nhiêu?

::::deep[Lời giải Bài 3]
Chẩn đoán: backlog mặc định quá nhỏ nên mỗi lần đứt mạng replica phải full sync; trong lúc full sync, lệnh tích luỹ vượt `client-output-buffer-limit replica`, master cắt kết nối và full sync bắt đầu lại. Mỗi vòng lại `fork()` (600 ms dừng luồng chính).

15 phút tới: `CONFIG SET client-output-buffer-limit "replica 0 0 0"` hoặc một mức đủ lớn để full sync đang chạy xong được, rồi tăng backlog bằng `CONFIG SET repl-backlog-size`.

Kích thước: để partial sync vẫn được sau 30 giây ở cao điểm cần 20 MB × 30 = 600 MB, cộng biên an toàn thành khoảng 1 GB. Backlog chỉ cấp phát một lần trên master (dùng chung cho mọi replica) nên 1 GB là chi phí chấp nhận được so với một lần full sync dataset hàng chục GB.

Đồng thời nới `client-output-buffer-limit replica` để full sync (nếu vẫn xảy ra) không bị cắt giữa chừng, và theo dõi `master_repl_offset` so với offset của replica để cảnh báo trễ. Lên Redis 8 hoặc bật dual-channel replication trên Valkey 8+ giúp phần lệnh tích luỹ nằm ở replica thay vì master, nhưng không thay được backlog đủ lớn.
::::

::::deep[Tham khảo]
- [Redis: giấy phép theo phiên bản](https://redis.io/legal/licenses/)
- [Redis Open Source 8.0 release notes](https://redis.io/docs/latest/operate/oss_and_stack/stack-with-enterprise/release-notes/redisce/redisos-8.0-release-notes/)
- [Redis 8.0-M03: cơ chế replication mới](https://redis.io/blog/redis-8-0-m03-is-out-even-more-performance-new-features/)
- [Redis persistence (multi-part AOF, `BACKUP`)](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis replication](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/)
- [Atomic slot migration trong Redis 8.4](https://redis.io/blog/atomic-slot-migration/)
- [Linux Foundation công bố Valkey](https://www.linuxfoundation.org/press/linux-foundation-launches-open-source-valkey-community)
- [Valkey replication (dual-channel)](https://valkey.io/topics/replication/)
- [Giới thiệu Valkey 9.0](https://valkey.io/blog/introducing-valkey-9/)
- [Valkey 9.0: atomic slot migration](https://valkey.io/blog/atomic-slot-migration/)
- [Chuyển từ Redis sang Valkey](https://valkey.io/topics/migration/)
::::

## Ghi nhớ

- [ ] Nói được RDB, AOF `always`/`everysec`/`no`, hybrid mất bao nhiêu khi tiến trình chết, khi cả máy chết.
- [ ] `fork()` chặn luồng chính và làm bộ nhớ tăng; biết cách giảm.
- [ ] Lệnh đã trả "OK" vẫn mất khi failover; `WAIT`/`min-replicas-to-write` chỉ thu hẹp rủi ro.
- [ ] Cần ít nhất 3 sentinel; quorum khác đa số.
- [ ] Phân biệt MOVED với ASK, dùng hash tag ở mức một thực thể.
- [ ] Vừa một máy thì Sentinel; vượt một máy thì Cluster.
- [ ] Nói được Redis 8 khác Valkey ở đâu; file của Redis 7.4+ không chép thẳng sang Valkey.
- [ ] Duyệt cấu hình AI sinh: số sentinel, persistence của master, backlog, hash tag.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| snapshot | /ˈsnæpʃɒt/ | ảnh chụp dữ liệu tại một thời điểm | "RDB takes a point-in-time snapshot in a forked child process." |
| append-only file | /əˈpend ˈəʊnli faɪl/ | file chỉ ghi nối đuôi | "The append-only file is fsynced once per second by default." |
| fsync | /ˈef sɪŋk/ | ép dữ liệu xuống disk | "Losing the process is fine; losing the machine loses what wasn't fsynced." |
| copy-on-write | /ˈkɒpi ɒn raɪt/ | chép trang khi bị ghi | "Heavy writes during a snapshot inflate memory through copy-on-write." |
| replication backlog | /ˌreplɪˈkeɪʃn ˈbæklɒɡ/ | bộ đệm lệnh để đồng bộ một phần | "A bigger backlog turns a full resync into a partial one." |
| failover | /ˈfeɪləʊvə/ | chuyển sang node dự phòng | "Sentinel promotes the most up-to-date replica during failover." |
| quorum | /ˈkwɔːrəm/ | số phiếu tối thiểu để đồng ý | "Quorum marks the master down, but electing a leader needs a majority." |
| split brain | /splɪt breɪn/ | hai node cùng tưởng mình là master | "min-replicas-to-write limits writes lost to a split brain." |
| hash slot | /hæʃ slɒt/ | ô băm của Cluster | "Every key maps to one of 16,384 hash slots." |
| resharding | /riːˈʃɑːdɪŋ/ | chia lại dữ liệu giữa các node | "During resharding, clients may get ASK redirects." |
| hash tag | /hæʃ tæɡ/ | phần `{}` quyết định slot | "We use a hash tag per user so multi-key commands work." |
| gossip protocol | /ˈɡɒsɪp ˈprəʊtəkɒl/ | giao thức lan truyền trạng thái | "Cluster nodes exchange health and slot ownership over a gossip protocol." |
