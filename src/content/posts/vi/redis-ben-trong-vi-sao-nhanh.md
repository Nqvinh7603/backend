---
title: "Redis bên trong: vì sao nhanh, lưu dữ liệu thế nào và xoá key hết hạn ra sao"
description: "Một lệnh KEYS lúc 2 giờ sáng làm Redis đứng 2,1 giây và 1.200 request timeout, trong khi CPU chưa tới 15%. Bài này giải thích vì sao Redis chạy một luồng mà vẫn nhanh, dữ liệu nằm trong RAM ra sao, key hết hạn bị xoá lúc nào, và nên tránh những lệnh gì."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [redis, event-loop, io-multiplexing, redis-encoding, key-expiration, memcached, valkey]
---

> Cụm bài **Redis**: **1. Redis bên trong: vì sao nhanh** · [2. Persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster) · [3. Chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te)

:::summary
Redis chạy mọi lệnh lần lượt trên một luồng. Nó nhanh vì dữ liệu nằm sẵn trong RAM và mỗi lệnh thường rất ngắn, nên chỉ một lệnh dài như `KEYS *` là tất cả client phải chờ. Duyệt key thì dùng `SCAN`, xoá value lớn thì dùng `UNLINK`, và đừng cho hàng loạt key hết hạn cùng một lúc.
:::

::::sheet
### Redis và điểm khác Memcached
Redis là kho key-value trong RAM, value có nhiều kiểu (string, list, hash, set, sorted set, stream, từ Redis 8 thêm JSON, time series, vector set) và lệnh chạy ngay trên server. Memcached chỉ lưu chuỗi byte.

| | Redis | Memcached |
| --- | --- | --- |
| Chạy lệnh | Một luồng | Đa luồng |
| Kiểu dữ liệu | Nhiều kiểu | Chỉ chuỗi byte |
| Persistence, replica | RDB, AOF, Sentinel, Cluster | Không có sẵn |

### Vì sao Redis nhanh
Dữ liệu nằm sẵn trong RAM. Một lệnh `GET` tốn vài trăm ns CPU còn một vòng mạng mất 100–500 µs, nên một **event loop** phục vụ được mọi socket.

```mermaid
flowchart TD
  C["Hàng chục nghìn client"] --> E["epoll_wait: socket nào sẵn sàng"]
  E --> R["Đọc, parse lệnh"]
  R --> X["Thực thi trên keyspace, một luồng"]
  X --> W["Ghi reply về socket"]
  W --> S["serverCron 10 lần/giây"]
  S --> E
```

### Redis đơn luồng nghĩa là gì
Redis chạy mọi lệnh trên một luồng, kể cả Redis 8, nên mỗi lệnh đều nguyên tử mà không cần khoá. Đổi lại, một lệnh chậm làm mọi client phải chờ.

- **io-threads** chỉ đọc, ghi socket, mặc định tắt; Redis 8 đã viết lại phần này.
- RDB và AOF rewrite chạy trong tiến trình con tạo bằng `fork()`.
- `KEYS *`, `HGETALL` trên hash lớn chặn mọi lệnh khác; dùng `SCAN`, `HSCAN`.
- Muốn dùng nhiều core thì chạy nhiều instance hoặc Redis Cluster.

### Hash nhỏ lưu bằng listpack, hash lớn thành hashtable
Tập nhỏ lưu bằng **listpack**, một mảng byte liền nhau. Vượt ngưỡng thì nó thành hashtable và không quay lại.

```text
Redis 7.4: 512 field listpack 5,168 byte -> 513 field hashtable 28,816 byte (×5,6)
Redis 8.x: 512 field listpack 5,958 byte -> 513 field hashtable 23,445 byte (×3,9)
Ngưỡng: ≤ 512 field VÀ mỗi value ≤ 64 byte
Sorted set lớn: dict + skiplist, O(log N)
```

### Xoá key hết hạn và chọn maxmemory-policy
Redis xoá key hết hạn khi có lệnh chạm vào, và bằng một vòng lấy mẫu chạy 10 lần/giây. Khi chạm `maxmemory`, Redis làm theo **`maxmemory-policy`**.

| Vai trò instance | Policy |
| --- | --- |
| Cache thuần | `allkeys-lru` hoặc `allkeys-lfu` |
| Session, khoá, hàng đợi | `noeviction`, đặt ở instance riêng |
| Cache lẫn session | Nên tránh; bắt buộc thì `volatile-lru` |

### Ghi nhớ
- Redis thường nghẽn ở mạng và RAM, ít khi ở CPU.
- `INCR` nguyên tử vì chỉ một luồng chạy lệnh.
- Thêm jitter vào TTL để key không hết hạn cùng lúc.
- Gom giá trị nhỏ vào hash không quá 512 field để tiết kiệm RAM.
### Điểm phỏng vấn
- Vì sao một luồng mà vẫn nhanh? → Dữ liệu ở RAM, không cần khoá, epoll giúp phục vụ nhiều socket.
- Redis 6 trở đi còn đơn luồng không? → Lệnh vẫn chạy trên một luồng; io-threads chỉ đọc, ghi socket.
- Redis đầy bộ nhớ thì sao? → Mặc định là `noeviction`, Redis từ chối lệnh ghi nhưng vẫn cho đọc.
### Lỗi thường gặp
- Chạy `KEYS *` trên production và chặn Redis hàng giây.
- Để một value dài hơn 64 byte làm cả hash chuyển sang hashtable.
- Đặt cùng TTL cho hàng loạt key làm chúng hết hạn một lúc, gây cache avalanche.
::::

Redis của bạn giữ 8 triệu key, lệnh `GET` có p99 0,4 ms. Hai giờ sáng, job dọn session gọi `KEYS session:*`. Redis đứng im 2,1 giây, 1.200 request timeout. Mở biểu đồ ra xem thì CPU dưới 15%, log Redis không có lỗi nào.

Đọc số CPU trung bình ở đây rất dễ lạc hướng. Máy có nhiều core mà Redis chỉ dùng một để chạy lệnh, và core đó vừa bận suốt hai giây vì một lệnh.

## Redis chạy mọi lệnh trên một luồng

Mọi lệnh từ mọi client đi vào một luồng duy nhất, xong lệnh này mới tới lệnh kia. Nghe thì chậm, nhưng một lệnh `GET` chỉ tốn vài trăm nano giây CPU, còn một vòng đi về qua mạng mất 100 tới 500 micro giây. Thời gian chủ yếu nằm trên đường truyền. Redis dùng `epoll` để hệ điều hành báo socket nào vừa có dữ liệu, nên một luồng vẫn phục vụ được hàng chục nghìn kết nối mà không phải đứng chờ từng cái.

Chạy lần lượt còn có một lợi ích: không lệnh nào bị lệnh khác chen vào giữa. Hai request cùng `INCR` một key thì luôn ra hai số khác nhau, khỏi cần khoá.

Đổi lại, lệnh nào phải đi qua nhiều phần tử thì mọi lệnh đứng sau nó phải chờ. `KEYS` xem hết 8 triệu key. `HGETALL` trên một hash khổng lồ, `SMEMBERS` trên một set lớn hay `LRANGE 0 -1` cũng vậy. Bật io-threads không giúp được, vì các luồng đó chỉ lo đọc và ghi socket. Redis 8 viết lại phần này cho nhanh hơn, còn lệnh thì vẫn chạy trên một luồng. Valkey, nhánh BSD tách ra từ Redis 7.2.4 mà nhiều dịch vụ cloud đang dùng, cũng thế.

## Dùng SCAN và UNLINK thay cho KEYS và DEL

`SCAN` làm cùng việc với `KEYS` nhưng chia thành nhiều lượt ngắn, giữa hai lượt Redis phục vụ client khác. `UNLINK` gỡ key ra ngay rồi để luồng nền giải phóng bộ nhớ, nên xoá một value lớn không bắt các lệnh khác chờ như `DEL`.

```java
// Sai: KEYS duyệt cả keyspace trên luồng chạy lệnh duy nhất
// Set<String> keys = redis.keys("session:*");

// Đúng: SCAN từng lô 500 key, xoá bằng UNLINK (giải phóng ở luồng nền)
var opts = ScanOptions.scanOptions().match("session:*").count(500).build();
try (Cursor<String> cursor = redis.scan(opts)) {
    List<String> batch = new ArrayList<>(500);
    while (cursor.hasNext()) {
        batch.add(cursor.next());
        if (batch.size() == 500) { redis.unlink(batch); batch.clear(); }
    }
    if (!batch.isEmpty()) redis.unlink(batch);
}

// TTL có jitter để 1 triệu key không hết hạn trong cùng một giây
Duration ttl = Duration.ofSeconds(3600 + ThreadLocalRandom.current().nextInt(300));
redis.opsForValue().set(key, json, ttl);
```

Ở đây `redis` là `StringRedisTemplate`. Tổng thời gian của job sẽ dài hơn trước, và như vậy không sao. Có hai điều cần nhớ về `SCAN`: nó có thể trả một key hai lần, và key thêm vào giữa chừng thì có thể bị sót. Dọn dẹp thì không ảnh hưởng, còn đếm chính xác thì đừng dùng.

Để người khác không lỡ tay gõ `KEYS` trên production, chặn nhóm lệnh nguy hiểm bằng ACL `-@dangerous` cho tài khoản của ứng dụng.

## Cách Redis xoá key hết hạn và lý do thêm jitter vào TTL

Phần cuối của đoạn code ở mục trên cộng thêm một khoảng ngẫu nhiên (jitter) vào TTL. Lý do nằm ở cách Redis dọn key hết hạn. Khi có lệnh chạm vào một key đã quá giờ, nó xoá key đó. Những key không ai đọc tới thì chờ một vòng quét chạy 10 lần mỗi giây, mỗi lần lấy mẫu một ít key có TTL để xoá.

Vòng quét này chạy trên chính luồng chạy lệnh. Một triệu key được nạp cùng lúc với cùng TTL sẽ hết hạn cùng lúc, vòng quét phải làm nhiều hơn hẳn và độ trễ nhảy lên. `SLOWLOG` không ghi gì, vì đó không phải lệnh của client. Muốn thấy thì đặt `latency-monitor-threshold` rồi gọi `LATENCY DOCTOR`.

## Hash quá 512 field chuyển từ listpack sang hashtable

Hash nhỏ được Redis lưu thành một dải byte liền nhau, gọi là listpack, gần như không tốn gì ngoài dữ liệu. Khi hash có hơn 512 field, hoặc có một value dài quá 64 byte, nó chuyển sang bảng băm thật và không quay lại nữa. Đo trên Redis 7.4, hash 512 field ngắn chiếm 5 KB, thêm một field thành 28 KB.

Vì vậy hàng triệu giá trị nhỏ cùng loại nên gom vào những hash dưới 512 field, thay vì mỗi giá trị một key. Còn nếu từng giá trị cần hạn riêng thì để key riêng cho dễ, hoặc dùng `HEXPIRE` có từ Redis 7.4.

## Chọn maxmemory-policy khi Redis đầy RAM

Mặc định, chạm `maxmemory` là Redis từ chối lệnh ghi. Với instance chỉ làm cache, mình đặt `allkeys-lru` hoặc `allkeys-lfu` để nó tự bỏ key ít dùng, mất key thì đọc lại từ database. Session, khoá và hàng đợi thì giữ `noeviction` và đặt ở một instance khác. Để chung với cache, một đợt nạp cache lớn có thể đẩy session của khách ra ngoài.

## Bài tập

### Bài 1: Review job xoá giỏ hàng bị bỏ quên trong Redis

Production có 3 triệu giỏ hàng, mỗi giỏ một hash. Đồng nghiệp gửi đoạn này nhờ bạn duyệt. Tìm chỗ sẽ gây lỗi và sửa.

```java
@Scheduled(cron = "0 0 * * * *")
void cleanAbandonedCarts() {
    Set<String> keys = redis.keys("cart:*");
    for (String key : keys) {
        Map<Object, Object> cart = redis.opsForHash().entries(key);
        if (isAbandoned(cart)) redis.delete(key);
    }
}
```

::::deep[Lời giải Bài 1]
`keys("cart:*")` duyệt cả keyspace, Redis đứng hàng giây. Thay bằng `scan()` với `count(500)`.

`entries()` là `HGETALL`, kéo cả giỏ về chỉ để xem lần sửa cuối. Đọc một field bằng `HGET` là đủ. Tốt hơn nữa là đặt TTL cho giỏ và gia hạn mỗi lần khách sửa, khi đó Redis tự dọn và bạn bỏ luôn được job này.

`delete` là `DEL`, đổi sang `unlink`. Ngoài ra job chạy đúng đầu giờ trên mọi instance của service, nên cần chọn một instance chạy hoặc dùng khoá phân tán.

Để chứng minh, nạp 1 triệu key thử, chạy job rồi xem `SLOWLOG GET` và `LATENCY LATEST`.
::::

### Bài 2: Redis tăng độ trễ vào mỗi đầu giờ

p99 bình thường 1 ms, đúng mỗi đầu giờ nhảy lên 80 ms trong vài giây. `INFO stats` lúc 10:00:02 cho thấy `expired_keys` tăng 900.000 so với một phút trước, `SLOWLOG GET` trống. Nguyên nhân nào hợp lý nhất, 15 phút tới bạn làm gì, và cần loại những giả thuyết nào?

::::deep[Lời giải Bài 2]
Hợp lý nhất là một job nạp cache lúc đầu giờ với TTL tròn 1 giờ, nên 900.000 key cùng hết hạn. Slowlog trống khớp với điều đó, vì xoá key hết hạn không phải lệnh của client.

Trong 15 phút, chạy `CONFIG SET lazyfree-lazy-expire yes` để phần giải phóng bộ nhớ sang luồng nền. Sửa gốc là cộng thêm một khoảng ngẫu nhiên vào TTL.

Cần loại hai giả thuyết. Snapshot RDB theo lịch thì xem `latest_fork_usec`, vì `fork()` chặn luồng chính. Ghi AOF nghẽn ở disk thì tìm trong log dòng "Asynchronous AOF fsync is taking too long". Lệnh O(N) từ một cron nào đó thì slowlog trống đã loại giúp bạn.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| in-memory | /ɪn ˈmeməri/ | nằm trong RAM | "Redis is an in-memory store, so the bottleneck is usually the network, not the CPU." |
| event loop | /ɪˈvent luːp/ | vòng lặp xử lý sự kiện | "A single event loop handles tens of thousands of connections." |
| I/O multiplexing | /ˌaɪ ˈəʊ ˈmʌltɪpleksɪŋ/ | một luồng theo dõi nhiều socket | "With epoll, one thread only touches the sockets that are ready." |
| atomic | /əˈtɒmɪk/ | nguyên tử, không bị xen ngang | "Every Redis command is atomic because commands run on one thread." |
| encoding | /ɪnˈkəʊdɪŋ/ | cách lưu bên dưới của một kiểu | "A small hash uses the listpack encoding and converts to a hash table past the threshold." |
| incremental rehashing | /ˌɪŋkrəˈmentl riːˈhæʃɪŋ/ | rehash dần dần | "Incremental rehashing avoids a long pause when the dictionary grows." |
| skip list | /skɪp lɪst/ | danh sách nhiều tầng | "Sorted sets combine a skip list for ranges with a hash table for lookups." |
| lazy expiration | /ˈleɪzi ˌekspəˈreɪʃn/ | xoá khi bị truy cập | "Lazy expiration alone would leave keys nobody reads." |
| active expiration | /ˈæktɪv ˌekspəˈreɪʃn/ | xoá định kỳ chủ động | "The active expire cycle samples keys with a TTL ten times per second." |
| eviction policy | /ɪˈvɪkʃn ˈpɒləsi/ | chính sách bỏ key khi đầy | "For a pure cache I'd pick allkeys-lru or allkeys-lfu." |
| copy-on-write | /ˈkɒpi ɒn raɪt/ | chép trang bộ nhớ khi bị ghi | "Leave headroom for copy-on-write when the server forks for a snapshot." |
| tail latency | /teɪl ˈleɪtənsi/ | độ trễ ở phân vị cao (p99) | "One slow command shows up as tail latency for every client." |
| fork (of a project) | /fɔːrk/ | nhánh tách ra thành dự án riêng | "Valkey is a BSD-licensed fork of Redis 7.2." |
