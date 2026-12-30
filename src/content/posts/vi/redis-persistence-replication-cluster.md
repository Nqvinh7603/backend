---
title: "Redis: persistence, replication, Sentinel và Cluster"
description: "Master mất điện, 40 giây sau replica lên thay, và 1.200 giỏ hàng đã nhận OK biến mất. Bài này lần theo chỗ dữ liệu có thể mất ở Redis, từ disk tới replica, rồi chọn RDB hay AOF, Sentinel hay Cluster."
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
Redis trả lời OK khi dữ liệu mới nằm trong RAM của master, còn ghi xuống disk và gửi sang replica là chuyện sau đó. Máy chết đúng khoảng này thì lệnh vừa ghi mất. AOF, `WAIT` và Sentinel làm khoảng đó ngắn lại nhưng không xoá được nó, nên thứ không được phép mất phải nằm trong database.
:::

::::sheet
### RDB, AOF và hybrid để ghi dữ liệu xuống disk
Redis giữ dữ liệu trong RAM nên cần **persistence**. RDB chụp toàn bộ dữ liệu, AOF ghi từng lệnh, hybrid kết hợp cả hai (mặc định từ 5.0).

| Chế độ | Mất tối đa khi cả máy chết |
| --- | --- |
| RDB | Mọi thay đổi từ lần chụp cuối |
| AOF `everysec` (mặc định) | Khoảng 1 giây |
| AOF `always` | Gần như không |
| Hybrid | Như AOF, nạp nhanh như RDB |

### BGSAVE dùng fork() và copy-on-write
`BGSAVE` gọi `fork()` để tiến trình con ghi snapshot. Trang nhớ bị sửa sau đó phải chép thêm một bản (**copy-on-write**), nên bộ nhớ có thể gần gấp đôi.

```mermaid
flowchart TD
  M["Tiến trình chính"] -->|fork| C["Tiến trình con"]
  M --> W["Ghi mới: trang bị copy"]
  C --> F["dump.rdb.tmp"]
  F -->|"rename nguyên tử"| R["dump.rdb"]
```

### Replication bất đồng bộ có thể làm mất lệnh ghi
Master trả OK trước khi replica nhận lệnh. Nếu master chết ngay lúc đó thì lệnh vừa ghi bị mất.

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

### Sentinel tự động failover khi master chết
Sentinel theo dõi master. Đủ **quorum** thì coi master đã chết, nhưng bầu leader cần quá nửa, nên phải có ít nhất 3 sentinel.

- SDOWN: một sentinel thấy master không trả lời
- ODOWN: đủ quorum đồng ý master đã chết
- Leader đưa replica phù hợp nhất lên thay
- Client hỏi sentinel để biết master hiện tại

### Redis Cluster chia dữ liệu theo hash slot
Mỗi key thuộc một trong 16.384 **hash slot** theo `CRC16(key) mod 16384`. Lệnh nhiều key chỉ chạy khi các key cùng slot.

| Khái niệm | Ý nghĩa |
| --- | --- |
| `MOVED` | Slot đã chuyển hẳn, cập nhật bảng slot |
| `ASK` | Slot đang chuyển, chỉ áp dụng lần này |
| Hash tag `{34}` | Chỉ phần trong ngoặc được băm |
| `CROSSSLOT` | Lỗi khi các key khác slot |

### Ghi nhớ
- Chỉ làm cache thì tắt persistence, cần bền thì bật AOF `everysec`.
- `WAIT`, `min-replicas-to-write` chỉ giảm số lệnh ghi có thể mất.
- Dữ liệu vừa một máy thì dùng Sentinel, lớn hơn thì dùng Cluster.
- Không chế độ nào đảm bảo Redis không mất dữ liệu.
### Điểm phỏng vấn
- RDB khác AOF thế nào? → RDB chụp định kỳ, AOF ghi từng lệnh.
- Vì sao cần 3 sentinel? → Bầu leader cần quá nửa tổng số sentinel.
- `MOVED` khác `ASK` thế nào? → `MOVED` là chuyển hẳn, `ASK` chỉ một lần.
### Lỗi thường gặp
- Gọi `fork()` ở instance 50 GB làm Redis dừng hàng trăm ms.
- Đọc từ replica ngay sau khi ghi nên thấy dữ liệu cũ.
- Gọi `MGET` hai key khác slot mà không có hash tag.
::::

Redis giữ session và giỏ hàng, một master, hai replica, ba sentinel. Lúc 14:02 máy chạy master mất điện, bốn mươi giây sau một replica lên thay đúng như thiết kế. Nhưng 1.200 giỏ hàng khách vừa thêm đã biến mất, dù ứng dụng nhận đủ 1.200 chữ OK và log không có lỗi nào.

## Replication bất đồng bộ làm mất lệnh ghi đã nhận OK

**Master trả OK trước khi gửi lệnh cho replica, nên master chết lúc đó là mất lệnh ghi client đã thấy OK.**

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

| Cấu hình | Tác dụng | Giới hạn |
| --- | --- | --- |
| `WAIT` | Biết lệnh đã tới replica chưa | Không huỷ được lệnh chưa tới |
| `min-replicas-to-write 1` | Master ngừng nhận ghi khi không replica nào theo kịp | Chỉ làm khoảng rủi ro hẹp lại |
| `readFrom` replica | Đọc danh mục, bảng xếp hạng | Trang khách vừa sửa phải đọc từ master |

Với tiền hay đơn hàng thì ghi vào database trước.

## RDB và AOF: dữ liệu còn lại sau khi Redis khởi động lại

**RDB mất mọi thứ từ lần chụp cuối, AOF `everysec` mất tối đa khoảng một giây khi cả máy chết.**

| Dữ liệu trong Redis | Nên đặt |
| --- | --- |
| Chỉ là cache, nạp lại được từ database | Tắt cả hai |
| Session, hàng đợi, bộ đếm hạn mức | AOF `everysec` |

RDB chụp toàn bộ theo lịch, AOF ghi nối từng lệnh, phần nền mặc định là một bản RDB nên nạp lại cũng nhanh. Chọn `always` thì ghi chậm hẳn, mà failover vẫn mất lệnh.

Việc chụp tốn kém ở `fork()`, bước tạo tiến trình con để ghi file:

- Chặn luồng chính khoảng 10 tới 20 ms mỗi GB. Instance 50 GB có thể dừng hàng trăm mili giây, nên theo dõi `latest_fork_usec`.
- Trang nhớ bị sửa lúc đang ghi phải chép thêm một bản, nên chừa 30 tới 50% RAM.

## Sentinel cần ít nhất ba tiến trình để failover

**Bầu sentinel đứng ra failover cần quá nửa tổng số, kể cả con đã chết, nên phải có ba trên ba máy khác nhau.**

1. Đủ số phiếu cấu hình (quorum) đồng ý là master đã chết.
2. Các sentinel bầu một con đứng ra. Có hai mà mất một thì không bao giờ đủ phiếu.
3. Con được bầu đưa một replica lên làm master.

Đừng để systemd tự bật lại một master đã tắt persistence. Nó sống lại với bộ nhớ trống trước khi sentinel nhận ra, và replica đồng bộ theo rồi xoá bản tốt của mình.

## Redis Cluster chia dữ liệu ra nhiều máy theo hash slot

**Dữ liệu còn vừa một máy thì dùng Sentinel. Cluster chứa được nhiều hơn nhưng hạn chế lệnh dùng nhiều key.**

| | Sentinel | Cluster |
| --- | --- | --- |
| Dữ liệu | Vừa một máy | Chia vào 16.384 hash slot, mỗi master giữ một phần |
| Failover | Sentinel lo | Tự đưa replica lên |
| Lệnh nhiều key | Bình thường | Chỉ khi các key cùng slot |

Phần trong ngoặc nhọn quyết định slot, nên `user_profile:{34}` và `user_session:{34}` luôn nằm chung. Hỏi sai node thì Redis trả `MOVED` hoặc `ASK`, Lettuce tự xử lý.

## Bài tập

### Bài 1: Hai sentinel và master tắt persistence

Hai máy, mỗi máy một Redis và một sentinel, với `sentinel monitor mymaster 10.0.0.1 6379 1`. Master đặt `save ""`, `appendonly no` "vì replica đã có dữ liệu", systemd để `Restart=always`. Chỗ nào hỏng, bạn chứng minh ra sao và sửa thế nào?

::::deep[Lời giải Bài 1]
Quorum 1 cho phép một sentinel kết luận master đã chết, nhưng bầu người đứng ra chuyển đổi cần quá bán của hai, tức là cả hai. Mất máy chạy master là mất luôn một sentinel, nên không có failover. Đứt mạng giữa hai máy cũng vậy.

Master không ghi disk mà tự bật lại thì trống trơn, replica đồng bộ theo và mất sạch.

Để chứng minh, dựng bằng docker-compose, ghi 10.000 session, `kill -9` master cho nó tự khởi động lại, 5 giây sau đếm `DBSIZE` trên replica. Rồi tắt hẳn máy master để thấy không ai lên thay.

Sửa: ba sentinel trên ba máy với quorum 2, master bật AOF `everysec`, thêm `min-replicas-to-write 1`.
::::

### Bài 2: Chọn persistence và HA cho cache, session, giữ ghế

(a) Cache kết quả tìm chuyến bay, 8 GB. (b) Session của 2 triệu người, 3 GB, mất thì họ đăng nhập lại. (c) Giữ ghế tạm 10 phút, 200 MB, mất thì có thể bán trùng ghế. AI đề xuất "một Cluster 6 node cho cả ba, `appendfsync always`". Bạn chọn gì?

::::deep[Lời giải Bài 2]
Để chung thì lúc đầy bộ nhớ, cache đẩy cả session ra ngoài. `always` làm chậm mọi lệnh ghi mà vẫn mất dữ liệu khi failover. Cả ba cộng lại 11 GB, một máy chứa được, chưa cần Cluster.

(a) Không ghi disk, `allkeys-lru`, một master một replica. Chuẩn bị trước cho lúc nó khởi động lại trống trơn, vì khi đó mọi lượt tìm đổ thẳng xuống database.

(b) AOF `everysec`, `noeviction`, ba sentinel.

(c) Giữ ghế bằng câu lệnh có điều kiện trong database. Redis chỉ đứng trước để chặn bớt người bấm vào ghế đã có chủ.
::::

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
