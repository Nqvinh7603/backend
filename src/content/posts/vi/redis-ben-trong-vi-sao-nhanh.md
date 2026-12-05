---
title: "Redis bên trong: vì sao nhanh, lưu dữ liệu thế nào và xoá key hết hạn ra sao"
description: "Vì sao Redis chạy lệnh trên một luồng mà vẫn xử lý hàng trăm nghìn lệnh mỗi giây, và vì sao một lệnh KEYS * làm cả hệ thống đứng hình. Event loop, io-threads (làm lại ở Redis 8), encoding nhỏ gọn, hai cách xoá key hết hạn, chính sách eviction, Redis 8 và Valkey; cách duyệt code Redis do AI viết."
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
```mermaid
flowchart LR
  C["Mọi client"] --> L["Một luồng chạy lệnh"]
  L --> F["Lệnh O(1): mọi người nhanh"]
  L --> S["Lệnh O(N): mọi người chờ"]
```

- Nút thắt của Redis là mạng và bộ nhớ, không phải CPU: `GET` tốn vài trăm ns CPU, một vòng mạng 100–500 µs.
- Thực thi lệnh vẫn **một luồng**, kể cả Redis 8: không lock, mỗi lệnh tự nguyên tử. io-threads chỉ đọc/ghi socket.
- Bẫy số 1: một lệnh O(N) (`KEYS *`, `HGETALL` hash khổng lồ) chặn **mọi** client. Dùng `SCAN`.
- Tập nhỏ lưu nén (listpack, intset); vượt ngưỡng là chuyển hẳn sang hashtable, bộ nhớ tăng gấp 4–5 lần.
- Key hết hạn bị xoá khi có người đọc, hoặc bởi vòng lấy mẫu 10 lần/giây; nhiều key cùng TTL thì latency nhảy.

**Đọc tiếp nếu:** bạn sắp duyệt code AI viết có `keys()`, `HGETALL` hay TTL cố định.
:::

::::sheet
### Redis là gì
Kho **key-value trong RAM**, value có **kiểu** (string, list, hash, set, sorted set, stream; từ Redis 8 thêm JSON, time series, vector set) và lệnh chạy ngay trên server. Memcached chỉ lưu chuỗi byte, đa luồng.

| | Redis | Memcached |
| --- | --- | --- |
| Chạy lệnh | Một luồng | Đa luồng |
| Kiểu dữ liệu | Nhiều kiểu | Chỉ chuỗi byte |
| Persistence, replica | RDB, AOF, Sentinel, Cluster | Không có sẵn |

### Vì sao nhanh
Nút thắt là **mạng và bộ nhớ**, không phải CPU: một `GET` tốn vài trăm ns CPU, một vòng mạng 100–500 µs. Một **event loop** phục vụ mọi socket.

```mermaid
flowchart TD
  C["Hàng chục nghìn client"] --> E["epoll_wait: socket nào sẵn sàng"]
  E --> R["Đọc, parse lệnh"]
  R --> X["Thực thi trên keyspace, một luồng"]
  X --> W["Ghi reply về socket"]
  W --> S["serverCron 10 lần/giây"]
  S --> E
```

### Đơn luồng chính xác là gì
**Thực thi lệnh vẫn một luồng**, kể cả Redis 8: không lock, mỗi lệnh tự nguyên tử. Cái giá: một lệnh chậm làm **mọi** client chờ.

- io-threads: chỉ song song đọc, ghi socket, mặc định tắt; Redis 8 viết lại cơ chế này.
- Persistence dùng tiến trình con qua `fork()`.
- `KEYS *`, `HGETALL` hash khổng lồ chặn tất cả: dùng `SCAN`.
- Muốn nhiều core: nhiều instance hoặc Redis Cluster.

### Nhỏ thì nén, lớn thì chuyển
Tập nhỏ lưu **listpack** (mảng byte liên tục, không con trỏ). Vượt ngưỡng là chuyển hẳn sang hashtable, không quay lại.

```text
Redis 7.4: 512 field listpack 5,168 byte -> 513 field hashtable 28,816 byte (×5,6)
Redis 8.x: 512 field listpack 5,958 byte -> 513 field hashtable 23,445 byte (×3,9)
Ngưỡng: ≤ 512 field VÀ mỗi value ≤ 64 byte
Sorted set lớn: dict + skiplist, O(log N)
```

### Hết hạn và bộ nhớ đầy
Key hết hạn bị xoá **thụ động** khi có lệnh chạm vào, và **chủ động** bằng vòng lấy mẫu 10 lần/giây. Đầy `maxmemory` thì theo `maxmemory-policy`.

| Vai trò instance | Policy |
| --- | --- |
| Cache thuần | `allkeys-lru` hoặc `allkeys-lfu` |
| Session, khoá, hàng đợi | `noeviction`, tách instance |
| Trộn cả hai | Tránh; buộc thì `volatile-lru` |

### Ghi nhớ
- Mạng và RAM là nút thắt, không phải CPU.
- `INCR` nguyên tử sẵn vì chỉ một luồng chạy lệnh.
- Rải TTL bằng jitter để tránh hết hạn đồng loạt.
- Gom key nhỏ vào hash ≤ 512 field để tiết kiệm RAM.
### Điểm phỏng vấn
- Đơn luồng mà vẫn nhanh? → Dữ liệu ở RAM, không lock, epoll phục vụ nhiều socket.
- Redis 6 trở đi còn đơn luồng không? → Chạy lệnh vẫn một luồng; io-threads chỉ lo socket.
- Đầy bộ nhớ thì sao? → Mặc định `noeviction` từ chối ghi, đọc vẫn chạy.
### Lỗi thường gặp
- Chạy `KEYS *` trên production, chặn Redis hàng giây.
- Một field dài hơn 64 byte làm cả hash thành hashtable.
- Hàng loạt key cùng TTL hết hạn một lúc: latency nhảy, cache avalanche.
::::

## 1. Vấn đề

Redis cache 8 triệu key, p99 của `GET` là 0,4 ms. Job dọn session lúc 2 giờ sáng gọi `KEYS session:*`: Redis đứng 2,1 giây, 1.200 request timeout. CPU dưới 15%, log Redis không có lỗi.

## 2. Ý chính

Redis chạy mọi lệnh **lần lượt trên một luồng**. Như một quầy thu ngân duy nhất rất nhanh: một khách thanh toán lâu là cả hàng đứng chờ.

| Lý do nhanh | Cái giá đi kèm |
| --- | --- |
| Dữ liệu ở RAM | phải vừa RAM; đầy thì evict hoặc từ chối ghi |
| Một luồng chạy lệnh: không lock, `INCR` nguyên tử sẵn | một lệnh O(N) làm p99 của **mọi** client tăng |
| I/O multiplexing (`epoll`): chỉ xử lý socket có dữ liệu | muốn nhiều core chạy lệnh thì chia instance hoặc Cluster |
| Encoding gọn (listpack, intset) khi tập nhỏ | vượt ngưỡng là bộ nhớ tăng vọt, không tự quay lại |

**io-threads** (mặc định tắt) chỉ đọc/ghi socket; persistence chạy ở **tiến trình con** sau `fork()`; luồng nền lo `fsync` AOF và giải phóng bộ nhớ của `UNLINK`.

### 2.1 Dùng gì để tránh chặn?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `SCAN`, `HSCAN`, `SSCAN` theo lô | duyệt nhiều key hoặc tập lớn | cần ảnh chụp chính xác (SCAN có thể trả trùng) |
| Gom key nhỏ vào hash ≤ 512 field | hàng triệu giá trị nhỏ cùng loại | từng giá trị cần TTL riêng (trừ `HEXPIRE`) |
| TTL có jitter | nạp cache theo lô | key phải hết hạn đúng một thời điểm |
| `UNLINK`, `lazyfree-lazy-*` | xoá value lớn | cần bộ nhớ giải phóng ngay trong lệnh |
| `allkeys-lru`/`allkeys-lfu` | cache thuần: mất key chỉ là miss | session, khoá, hàng đợi: `noeviction`, tách instance |

Ngưỡng encoding của hash: tối đa 512 field **và** mỗi value ≤ 64 byte. Hash 512 field ngắn là 5 KB; thêm một field là 28 KB (Redis 7.4).

## 3. Trong Java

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

`redis` là `StringRedisTemplate`. Ngôn ngữ khác: Go `go-redis` có `Scan` iterator; Node.js `ioredis` có `scanStream`; Python `scan_iter`.

::::deep[Hết hạn key, Redis 8 và Valkey]
- **Hết hạn**: key có TTL nằm trong dict `expires`. Xoá **lazy** khi có lệnh chạm tới, và **chủ động** bởi vòng `serverCron` (mặc định `hz 10`) lấy mẫu key có TTL. Hàng triệu key cùng TTL hết hạn một lúc là vòng chủ động làm việc nặng, latency nhảy; `SLOWLOG` không thấy vì đó không phải lệnh client.
- **Chẩn đoán**: `SLOWLOG GET`, `LATENCY DOCTOR` (sau `CONFIG SET latency-monitor-threshold 10`), `INFO persistence` → `latest_fork_usec`. Chặn lệnh nguy hiểm bằng ACL `-@dangerous`.
- **Instance quá to** không chậm vì một ngưỡng RAM, mà vì `fork()` và đồng bộ replica mất lâu. Chia nhiều shard vừa phải.
- **Redis 8** gộp JSON, time series, kiểu xác suất, query engine vào bản chính và thêm giấy phép AGPLv3. **Valkey** (fork BSD từ 7.2.4, Linux Foundation) có trên ElastiCache, Memorystore. Cả hai tương thích lệnh lõi tới 7.2; tính năng mới của từng bên thì không.
- **Memcached** đa luồng, chỉ chuỗi byte, không persistence và failover sẵn; chia node bằng consistent hashing ở client.
::::

## 4. Làm việc với AI

**Giao cho AI:** đổi `keys()` sang `scan()`, viết script nạp dữ liệu thử để đo `MEMORY USAGE`, đọc output `INFO`.

**Tự kiểm:**

- [ ] Không có `keys()`, `KEYS *`, `FLUSHALL` đồng bộ trong code chạy production.
- [ ] Không `HGETALL`, `SMEMBERS`, `LRANGE 0 -1` trên tập có thể lớn.
- [ ] TTL nạp theo lô có jitter; xoá value lớn bằng `UNLINK`.
- [ ] Cache và dữ liệu không được mất (khoá, session) không chung một instance với `allkeys-lru`.

## 5. Bài tập

### Bài 1: Duyệt job dọn giỏ hàng "nhẹ, mỗi giờ một lần"

Production có 3 triệu giỏ hàng, mỗi giỏ một hash. Tìm lỗi và sửa.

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
- `keys("cart:*")` duyệt cả keyspace trên luồng duy nhất: Redis đứng hàng giây. Thay bằng `scan()` với `count(500)`.
- `entries()` là `HGETALL`: giỏ lớn thì chậm. Chỉ cần thời điểm cập nhật thì `HGET` một field; tốt hơn là TTL trượt (gia hạn mỗi lần sửa) để Redis tự dọn, khỏi cần job.
- `delete` là `DEL` đồng bộ: đổi sang `unlink`.
- Job chạy đúng đầu giờ trên mọi instance: cần khoá phân tán hoặc chỉ một instance chạy.
- Chứng minh: nạp 1 triệu key thử, chạy job, xem `SLOWLOG GET` và `LATENCY LATEST`.
::::

### Bài 2: Đọc sự cố latency mỗi đầu giờ

p99 bình thường 1 ms, đúng mỗi đầu giờ nhảy lên 80 ms vài giây. `INFO stats` lúc 10:00:02: `expired_keys` tăng 900.000 so với một phút trước; `SLOWLOG GET` trống. Nguyên nhân khả dĩ nhất, việc trong 15 phút, giả thuyết nào cần loại?

::::deep[Lời giải Bài 2]
- **Khả dĩ nhất:** job nạp cache đầu giờ đặt TTL tròn 1 giờ, 900.000 key hết hạn cùng lúc; slowlog trống vì expire không phải lệnh client. **15 phút:** `CONFIG SET lazyfree-lazy-expire yes`; sửa gốc bằng jitter TTL.
- **Loại trừ:** snapshot RDB theo lịch (`fork()` chặn luồng chính): xem `latest_fork_usec`. Rewrite AOF và `fsync` nghẽn disk: xem log "Asynchronous AOF fsync is taking too long". Lệnh O(N) từ cron: đã loại vì slowlog trống.
::::

## Tóm tắt

- Một luồng chạy lệnh: nhanh vì lệnh O(1), chậm cả hệ khi có lệnh O(N).
- Dùng `SCAN` thay `KEYS`, `UNLINK` thay `DEL` cho value lớn.
- Encoding gọn chỉ dưới ngưỡng; vượt là bộ nhớ tăng vọt.
- TTL có jitter để không hết hạn hàng loạt.
- Cache và dữ liệu không được mất tách instance, khác chính sách evict.

Đọc tiếp: [Phần 2: Persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster).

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
