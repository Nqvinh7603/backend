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
- Vì sao cần 3 sentinel? → Bầu leader cần đa số tính trên tổng số sentinel, kể cả máy đã chết.
- MOVED và ASK? → Chuyển hẳn, cập nhật bảng; ASK chỉ một lần.
### Lỗi thường gặp
- `fork()` instance 50 GB: dừng hàng trăm ms, có thể OOM.
- Đọc từ replica cho read-your-writes: thấy dữ liệu cũ.
- `MGET` hai key khác slot mà không có hash tag.
::::

Redis giữ session và giỏ hàng, chừng 3 GB, một master, hai replica, ba sentinel. Lúc 14:02 máy chạy master mất điện. Bốn mươi giây sau, một replica lên thay, đúng như thiết kế. Nhưng 1.200 giỏ hàng khách vừa thêm đã biến mất, dù ứng dụng nhận đủ 1.200 chữ OK và log không có lỗi nào.

## OK được gửi đi trước khi replica biết

Master sửa dữ liệu trong RAM, trả lời client, rồi mới gửi lệnh đó cho replica. Replica thường chỉ chậm vài mili giây, có khi mạng nghẽn thì chậm hơn nhiều. Master chết lúc nào thì những lệnh còn nằm trên đường mất lúc đó, và replica lên thay với những gì nó đã nhận.

Lệnh ghi nào quan trọng thì bạn chờ thêm một chút cho replica xác nhận:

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

`WAIT` giúp bạn biết lệnh đã tới nơi, chứ không huỷ được lệnh nếu nó chưa tới. Đặt thêm `min-replicas-to-write 1` để master ngừng nhận ghi khi không còn replica nào theo kịp. Cả hai làm khoảng rủi ro hẹp lại. Với tiền hay đơn hàng thì ghi vào database trước.

Đoạn `readFrom` ở trên cho đọc từ replica. Danh mục hay bảng xếp hạng thì được. Trang mà khách vừa sửa xong rồi xem lại thì đọc từ master, nếu không họ sẽ thấy bản cũ.

## Bật máy lên lại thì còn gì

Có hai cách ghi xuống disk. RDB chụp toàn bộ dữ liệu theo lịch, nạp lại nhanh, nhưng mọi thứ từ lần chụp cuối tới lúc chết thì mất. AOF ghi nối từng lệnh vào file, và với `appendfsync everysec` thì mất tối đa khoảng một giây khi cả máy chết. Phần nền của AOF mặc định là một bản RDB, các lệnh mới nối tiếp phía sau, nên lúc nạp cũng nhanh.

Instance nào chỉ làm cache, mất thì nạp lại từ database, mình tắt cả hai. Session, hàng đợi, bộ đếm hạn mức thì bật AOF `everysec`. Có người chọn `always` cho chắc, và mọi lệnh ghi chậm hẳn đi trong khi chuyện mất lệnh lúc replica lên thay vẫn y như cũ.

Cái giá của việc chụp nằm ở `fork()`. Redis tạo một tiến trình con để ghi file, và bước tạo này chặn luồng chính khoảng 10 tới 20 ms cho mỗi GB. Instance 50 GB đứng hình hàng trăm mili giây. Trong lúc con đang ghi, trang nhớ nào bị sửa phải chép thêm một bản, nên hãy chừa 30 tới 50% RAM trống và để mắt tới `latest_fork_usec`.

## Sentinel cần quá bán

Sentinel là những tiến trình đứng ngoài canh master. Đủ số phiếu cấu hình (quorum) đồng ý là master đã chết thì chúng bầu một sentinel đứng ra đưa replica lên. Lần bầu này cần quá bán tính trên tổng số sentinel, kể cả những con đã chết theo máy. Hai sentinel mà mất một thì không bao giờ đủ, nên phải có ba, trên ba máy khác nhau.

Có một cấu hình nhìn vô hại mà xoá sạch dữ liệu: master tắt persistence và được systemd tự bật lại. Nó chết rồi sống lại trong một giây với bộ nhớ trống, sentinel chưa kịp nhận ra. Replica nối vào, đồng bộ theo, và xoá luôn bản tốt của chính mình.

## Khi một máy không chứa nổi

Dữ liệu còn vừa một máy thì Sentinel là đủ và dễ vận hành hơn. Vượt quá thì dùng Cluster. Nó chia key vào 16.384 ô gọi là hash slot, mỗi master giữ một phần, và tự đưa replica lên mà không cần Sentinel.

Đổi lại, lệnh dùng nhiều key chỉ chạy khi các key ở cùng slot. Phần trong ngoặc nhọn quyết định slot, nên `user_profile:{34}` và `user_session:{34}` luôn nằm chung. Key không ở đúng node thì Redis trả `MOVED` hoặc `ASK`, Lettuce tự xử lý giúp bạn. Phần này của Valkey giống Redis, cùng giao thức và cùng số slot.

## Bài tập

### Bài 1: Cấu hình "HA đầy đủ, không mất session"

Hai máy, mỗi máy một Redis và một sentinel, với `sentinel monitor mymaster 10.0.0.1 6379 1`. Master đặt `save ""`, `appendonly no` "vì replica đã có dữ liệu", systemd để `Restart=always`. Chỗ nào hỏng, bạn chứng minh ra sao và sửa thế nào?

::::deep[Lời giải Bài 1]
Quorum 1 cho phép một sentinel kết luận master đã chết, nhưng bầu người đứng ra chuyển đổi cần quá bán của hai, tức là cả hai. Mất máy chạy master là mất luôn một sentinel, nên không có failover. Đứt mạng giữa hai máy cũng vậy.

Master không ghi disk mà tự bật lại thì trống trơn, replica đồng bộ theo và mất sạch.

Để chứng minh, dựng bằng docker-compose, ghi 10.000 session, `kill -9` master cho nó tự khởi động lại, 5 giây sau đếm `DBSIZE` trên replica. Rồi tắt hẳn máy master để thấy không ai lên thay.

Sửa: ba sentinel trên ba máy với quorum 2, master bật AOF `everysec`, thêm `min-replicas-to-write 1`.
::::

### Bài 2: Ba việc, ba cách đặt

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
