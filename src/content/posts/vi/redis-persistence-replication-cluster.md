---
title: "Redis: persistence, replication, Sentinel và Cluster"
description: "Redis giữ dữ liệu qua restart bằng RDB, AOF hay cả hai; replication bất đồng bộ mất gì khi failover; Sentinel bầu master mới ra sao; Cluster chia 16.384 hash slot, chuyển hướng MOVED/ASK và giới hạn lệnh nhiều key. Kèm cách chọn chế độ triển khai, và Redis 8 khác Valkey ở đâu."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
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
- Valkey là fork BSD của Redis 7.2.4, cùng giao thức; khác biệt chỉ ở tính năng mới.

**Đọc tiếp nếu:** bạn sắp dùng Redis cho session, hàng đợi hay khoá.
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

## 1. Vấn đề

Redis 3 GB giữ session và giỏ hàng: một master, hai replica, ba sentinel. 14:02 máy chạy master mất điện; 40 giây sau một replica lên thay. 1.200 giỏ hàng vừa nhận "OK" biến mất, và log ứng dụng không có lỗi nào.

## 2. Ý chính

Redis trả lời từ RAM, **rồi** mới đẩy lệnh xuống disk và sang replica; lệnh nằm trong khoảng trễ đó mất khi máy chết. **RDB** là ảnh chụp cả căn phòng, **AOF** là cuốn nhật ký ghi từng việc; **replica** chép lại nhật ký nhưng luôn chậm vài dòng.

| Khoảng có thể mất | Mất khi | Thu hẹp bằng |
| --- | --- | --- |
| Từ lần chụp RDB cuối (vài phút) | tiến trình hoặc máy chết, chỉ bật RDB | bật AOF |
| Phần chưa `fsync` (~1 giây với `everysec`) | cả máy chết; tiến trình chết thì không mất | `appendfsync always` (chậm) |
| Lệnh chưa tới replica | master chết, replica lên thay | `WAIT`, `min-replicas-to-write` |

### 2.1 Chọn gì?

Hỏi: mất thì dựng lại được không (persistence), rồi có vừa một máy không (Sentinel hay Cluster).

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tắt persistence | cache thuần, nạp lại từ DB được | session, khoá, hàng đợi |
| RDB | mất vài phút được: bảng xếp hạng, thống kê | cần mất dưới 1 giây |
| AOF `everysec` + hybrid | session, hàng đợi, khoá, bộ đếm hạn mức | không được mất lệnh ghi nào: dùng database |
| **Sentinel** (3 node, quorum 2) | vừa một máy, cần failover tự động | vượt một node |
| **Cluster** | vượt một node, hoặc cần `fork()` nhanh trên shard nhỏ | cần lệnh nhiều key tuỳ ý |

**Cluster** chia keyspace thành 16.384 hash slot (`CRC16(key) mod 16384`), mỗi master giữ một phần, tự failover không cần Sentinel. Lệnh nhiều key phải cùng slot: dùng **hash tag** `{34}`. Client như Lettuce tự xử lý chuyển hướng `MOVED`, `ASK`.

## 3. Trong Java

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

Ngôn ngữ khác: Go `go-redis` có `NewFailoverClient` và `NewClusterClient`; Node.js `ioredis` nhận `sentinels` hoặc `new Redis.Cluster`.

::::deep[fork, AOF chặn luồng chính, backlog và Sentinel]
- **`fork()`** cho `BGSAVE` và rewrite AOF copy page table trên luồng chính, cỡ 10–20 ms mỗi GB: instance 50 GB dừng hàng trăm ms. Copy-on-write xấu nhất gần gấp đôi bộ nhớ; `maxmemory` sát RAM thì OOM killer có thể giết Redis. Tắt Transparent Huge Pages, chừa 30–50% RAM, theo dõi `latest_fork_usec`.
- **AOF `everysec` trên disk chậm**: lần `fsync` trước chưa xong sau 2 giây thì luồng chính chờ ở `write()` tiếp; log "Asynchronous AOF fsync is taking too long". Đặt AOF trên disk riêng, cảnh báo theo `aof_delayed_fsync`.
- **Replication**: replica đồng bộ bằng `PSYNC`; đứt ngắn thì partial sync từ **backlog** (mặc định `repl-backlog-size 1mb`), tụt quá xa thì full sync (master `fork()`, gửi cả dataset). Ghi 5 MB/giây thì backlog 1 MB chỉ giữ 0,2 giây.
- **Sentinel**: một sentinel thấy master im là SDOWN; đủ `quorum` đồng ý là ODOWN; bầu leader cần **đa số** sentinel đang sống, nên 2 sentinel là không failover được khi mất một máy.
- **Master không persistence + tự restart** (systemd `Restart=always`): master bật lại với dataset rỗng nhanh tới mức sentinel chưa kịp đánh dấu chết, replica đồng bộ theo và **xoá sạch** dữ liệu của chính chúng.
- **Redis 8** đổi full sync sang hai kênh song song; **Valkey 8+** có dual-channel replication. Redis 8.4 và Valkey 9.0 đều chuyển slot theo cách nguyên tử (atomic slot migration).
::::

## 4. Làm việc với AI

**Giao cho AI:** docker-compose dựng Sentinel hoặc Cluster để thử failover, script đo `latest_fork_usec`, cấu hình Lettuce.

**Tự kiểm:**

- [ ] Persistence khớp vai trò: cache, session, hàng đợi không chung một instance.
- [ ] Ít nhất 3 sentinel trên 3 máy; không master tắt persistence mà tự restart.
- [ ] `repl-backlog-size` ≥ lượng ghi mỗi giây × thời gian đứt mạng dự kiến.
- [ ] Đọc từ replica không dùng cho read-your-writes.

## 5. Bài tập

### Bài 1: Duyệt cấu hình "HA đầy đủ, không mất session"

Hai máy, mỗi máy một Redis và một sentinel: `sentinel monitor mymaster 10.0.0.1 6379 1`. Master đặt `save ""`, `appendonly no` "vì replica đã có dữ liệu", systemd `Restart=always`. Tìm lỗi, cách chứng minh, sửa.

::::deep[Lời giải Bài 1]
- **Hai sentinel**: quorum 1 đánh dấu được ODOWN, nhưng bầu leader cần đa số sentinel đang sống. Mất máy master là mất luôn một sentinel, còn 1/2: không failover. Đứt mạng giữa hai máy cũng vậy.
- **Master không persistence + tự restart**: Redis chết, systemd bật lại với dataset rỗng, replica đồng bộ theo và xoá sạch dữ liệu.
- **Chứng minh**: docker-compose, ghi 10.000 session, `kill -9` master để nó tự khởi động lại, đếm `DBSIZE` trên replica sau 5 giây. Tắt hẳn máy master để thấy không có failover.
- **Sửa**: 3 sentinel trên 3 máy, quorum 2; master AOF `everysec` + hybrid; thêm `min-replicas-to-write 1`.
::::

### Bài 2: Chọn cho ba Redis

(a) Cache tìm chuyến bay 8 GB. (b) Session 2 triệu user, 3 GB, mất thì đăng nhập lại. (c) Giữ ghế tạm 10 phút, 200 MB, mất thì có thể bán trùng ghế. AI đề xuất "một Cluster 6 node cho cả ba, `appendfsync always`". Sai ở đâu, chọn gì?

::::deep[Lời giải Bài 2]
- Trộn ba vai trò: eviction của cache đẩy cả session ra ngoài; `always` làm chậm mọi lệnh mà vẫn mất ghi khi failover; 11 GB vừa một máy nên chưa cần Cluster.
- **(a) Cache**: không persistence hoặc RDB thưa, `allkeys-lru`, master + replica; có chống stampede khi khởi động lại.
- **(b) Session**: AOF `everysec` + hybrid, `noeviction`, Sentinel 3 node.
- **(c) Giữ ghế**: Redis không nên là nguồn sự thật. Ghế giữ trong database bằng câu lệnh có điều kiện; Redis chỉ làm lớp chắn nhanh phía trước.
::::

## Tóm tắt

- RDB mất vài phút, AOF `everysec` mất ~1 giây; hybrid nạp nhanh mà mất ít.
- Replication bất đồng bộ: "OK" vẫn có thể mất khi failover.
- Sentinel tối thiểu 3; Cluster chia 16.384 slot, lệnh nhiều key cần hash tag.
- `fork()` instance lớn chặn luồng chính; giữ mỗi instance vừa phải.
- Dữ liệu không được mất thuộc về database, không thuộc Redis.

Đọc tiếp: [Phần 3: Chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te).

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
