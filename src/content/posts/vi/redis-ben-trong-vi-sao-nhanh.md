---
title: "Redis bên trong: vì sao nhanh, lưu dữ liệu thế nào và xoá key hết hạn ra sao"
description: "Vì sao Redis chạy lệnh trên một luồng mà vẫn xử lý hàng trăm nghìn lệnh mỗi giây, và vì sao một lệnh KEYS * làm cả hệ thống đứng hình. Event loop, io-threads (làm lại ở Redis 8), encoding nhỏ gọn, hai cách xoá key hết hạn, chính sách eviction, Redis 8 và Valkey; cách duyệt code Redis do AI viết."
date: 2026-11-18
area: database
level: mid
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

**Đọc tiếp nếu:** bạn dùng Redis làm cache, khoá hay hàng đợi, hoặc sắp duyệt code AI viết có `keys()`, `HGETALL` hay TTL cố định.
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

## 1. Vấn đề thật

Redis cache 8 triệu key, p99 của `GET` là 0,4 ms. Job dọn session lúc 2 giờ sáng gọi `KEYS session:*`: Redis đứng 2,1 giây, 1.200 request timeout. CPU dưới 15%, log Redis không có lỗi.

## 2. Vì sao một lệnh chậm chặn tất cả

**Ý chính:** Redis chạy mọi lệnh lần lượt trên một luồng; nhanh vì mỗi lệnh thường O(1) trên RAM, và chậm cả hệ thống khi một lệnh không như vậy.

Hình dung một quầy thu ngân duy nhất rất nhanh: một khách thanh toán lâu là cả hàng đứng chờ.

```mermaid
flowchart LR
  C1[Client 1] --> E[epoll_wait]
  C2[Client 2] --> E
  C3[Client N] --> E
  E --> R[Đọc và parse lệnh]
  R --> X[Thực thi lệnh trên keyspace]
  X --> W[Ghi reply vào buffer]
  W --> S[Gửi reply về socket]
  S --> T[Timer: active expire, cron]
  T --> E
```

Không riêng Redis: event loop của Node.js, nginx cũng vậy, một callback chạy lâu là mọi request chờ.

| Lý do nhanh | Cái giá đi kèm |
| --- | --- |
| Dữ liệu ở RAM, không disk seek trên đường đọc | Dữ liệu phải vừa RAM, đầy thì evict hoặc từ chối ghi |
| Một luồng chạy lệnh: không lock, `INCR` nguyên tử sẵn | Một lệnh O(N) làm p99 của **mọi** client tăng |
| I/O multiplexing (`epoll`, `kqueue`): chỉ xử lý socket có dữ liệu | Muốn nhiều core chạy lệnh phải chia instance hoặc Cluster |
| Encoding gọn (listpack, intset) khi tập nhỏ | Vượt ngưỡng là bộ nhớ tăng vọt, không tự quay lại |

## 3. Mô hình tư duy

**Ý chính:** với mỗi lệnh, hỏi nó chạm bao nhiêu phần tử; với mỗi instance, hỏi mất key thì có sao không. Hai câu đó quyết định gần hết cấu hình.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `SCAN`, `HSCAN`, `SSCAN` theo lô | Cần duyệt nhiều key hoặc tập lớn | Cần ảnh chụp chính xác một thời điểm (SCAN có thể trả trùng) |
| Gom key nhỏ vào hash ≤ 512 field | Hàng triệu giá trị nhỏ cùng loại | Từng giá trị cần TTL riêng mà không dùng được `HEXPIRE` |
| TTL có jitter | Nạp cache theo lô | Key phải hết hạn đúng một thời điểm |
| `UNLINK`, `lazyfree-lazy-*` | Xoá value lớn | Cần bộ nhớ giải phóng ngay trong lệnh |
| io-threads | Rất nhiều kết nối, CPU luồng chính bị syscall ăn hết | Nút thắt là lệnh chậm hay big key |
| `allkeys-lru`/`allkeys-lfu` | Cache thuần, mất key chỉ là cache miss | Session, khoá, hàng đợi: dùng `noeviction` và tách instance |

## 4. Trong Java

**Ý chính:** với Spring Data Redis, hai sửa đổi đáng giá nhất là thay `keys()` bằng `scan()` theo lô và rải TTL.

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

`redis` là một `StringRedisTemplate`. Ngôn ngữ khác: Go (`go-redis`) có `Scan` trả iterator; Node.js (`ioredis`) có `scanStream`; Python (`redis-py`) có `scan_iter`. Số liệu trong bài đo bằng Docker, cấu hình mặc định, trên Redis 7.4 và Redis 8.x (image `redis:8`).

::::deep[Redis khác Memcached ở đâu, và hai hiểu lầm hay gặp]
| | Redis | Memcached |
| --- | --- | --- |
| Thực thi lệnh | Một luồng (thêm luồng I/O tuỳ chọn từ bản 6) | Đa luồng |
| Persistence, failover | RDB, AOF; replica, Sentinel, Cluster | Không có sẵn |
| Chia nhiều node | Redis Cluster (server biết slot) | Client tự băm (consistent hashing) |
| Giới hạn value | 512 MB cho string | Mặc định 1 MB mỗi item |

:::tradeoff[Redis hay Memcached cho cache]{level=mid}
- **Memcached**: cache chuỗi byte nhỏ, muốn tận dụng nhiều core một máy, chấp nhận mất sạch khi restart.
- **Redis**: cần cấu trúc dữ liệu, replica, failover, persistence; đổi lại phải hiểu eviction và cluster.
:::

- Value có kiểu và lệnh chạy trên server: thêm một phần tử vào list thì gửi `RPUSH`, không kéo cả list về app.
- Kiểu value gồm string, list, hash, set, sorted set, stream, bitmap, HyperLogLog, geo. Redis 8 gộp các module của Redis Stack vào bản open source: JSON, time series, kiểu xác suất (Bloom, Cuckoo, Count-min, Top-k, t-digest), query engine (`FT.*`), và thêm kiểu **vector set** (beta ở 8.0). Ngoài ra có transaction (`MULTI/EXEC`), script Lua và function, pub/sub, persistence, replication, cluster, và chính sách eviction (bỏ bớt key) khi đầy bộ nhớ. Memcached gần như không có tính năng thêm.
- Memcached đơn giản, ít thứ để cấu hình sai. Redis hợp khi cần đếm, xếp hạng, hàng đợi, set, hoặc một công cụ cho nhiều việc.
- Đội Java/Spring thường chọn Redis vì Spring Data Redis, Spring Cache, Redisson đều sẵn. Chọn Memcached ngày nay thường vì hệ thống cũ đã dùng nó.

:::pitfall[Hay gặp câu "Memcached không có cluster" và "Redis quá 16 GB thì chậm": cả hai đều cần sửa]{level=mid}
Memcached không có cluster **phía server**, nhưng từ lâu được chia nhiều node bằng consistent hashing ở client; Facebook chạy nó trên hàng nghìn server. "Không có cluster" chỉ nghĩa là không có replication và failover sẵn, không phải "không mở rộng được".

16 GB cũng không phải ngưỡng cứng của Redis. Instance quá to đau ở chỗ khác:

- `fork()` cho snapshot và rewrite AOF tốn thời gian và bộ nhớ copy-on-write (chép trang nhớ khi bị ghi).
- Khởi động lại hay đồng bộ replica mới mất nhiều phút.
- Một luồng chạy lệnh vẫn chỉ là một luồng.

Vì vậy người ta chia thành nhiều shard vừa phải, chứ không phải vì RAM vượt một con số.
:::
::::

::::deep[Lệnh O(N), "đơn luồng" chính xác là gì, luồng nền bio và io-threads]
`GET` trong RAM tốn vài trăm nano giây CPU, một vòng mạng trong data center 100–500 micro giây: thời gian nằm ở **mạng** và **syscall socket**. Event loop hỏi kernel "socket nào sẵn sàng" rồi xử lý từng cái, như người phục vụ chỉ đến bàn giơ tay. Một lệnh mất 200 ms là 200 ms mọi client khác đứng chờ.

:::pitfall[Một lệnh O(N) trên tập lớn chặn toàn bộ Redis, không chỉ client gọi nó]{level=mid}
`KEYS *`, `SMEMBERS` set triệu phần tử, `HGETALL` hash khổng lồ, `SUNION` hai tập lớn, `LRANGE 0 -1`, `FLUSHALL` đồng bộ, script Lua lặp lâu: mọi request khác (kể cả `GET` nhỏ) phải chờ, p99 nhảy vọt, client timeout hàng loạt.

Cách tránh: `SCAN`/`HSCAN`/`SSCAN`, chặn bằng ACL (`-@dangerous`), theo dõi `SLOWLOG GET` và `LATENCY DOCTOR`.
:::

| Thành phần | Luồng nào |
| --- | --- |
| Thực thi lệnh | **Một luồng**, kể cả Redis 8; đây là thứ đảm bảo nguyên tử |
| io-threads (6.0, viết lại ở 8.0) | Tuỳ chọn, mặc định tắt (`io-threads 1`); đọc/parse request, ghi reply |
| Persistence | **Tiến trình con**: `BGSAVE`, rewrite AOF gọi `fork()` ([phần 2](/posts/redis-persistence-replication-cluster)) |

Muốn nhiều core cho chạy lệnh: nhiều instance trên một máy (mỗi instance một shard) hoặc Redis Cluster.

| Redis chạm giới hạn vì | Ví dụ |
| --- | --- |
| Bộ nhớ | Không vừa RAM: evict hoặc OOM |
| Băng thông mạng | Value to × số lượt đọc (big key) |
| Một lệnh chậm | Lệnh O(N) trên tập lớn, script Lua dài |

- CPU chỉ thành nút thắt khi rất nhiều kết nối gửi lệnh nhỏ. Lúc đó phần tốn CPU lại là đọc/ghi socket, đúng thứ io-threads ở bản 6 sinh ra để gánh.
- Persistence (nếu bật) chạy ở tiến trình con hoặc ghi nối đuôi, nên không có disk seek trên đường đọc.
- Một luồng nghĩa là không race condition bên trong server; mỗi lệnh tự nguyên tử.
- Cuối mỗi vòng event loop là việc định kỳ `serverCron`, chạy với tần suất `hz` (mặc định 10 lần/giây): xoá key hết hạn chủ động, resize hash table, thống kê.

Hay gặp câu "sau bản 6.0 Redis không còn đơn luồng" hoặc "luồng chính chạy lệnh, các luồng khác lo persistence và network I/O". Ý đúng một phần; phần "persistence" cần sửa như bảng trên. Thêm vài chi tiết:

- **Luồng nền (bio)** có từ trước bản 6 rất lâu: đóng file, `fsync` AOF, giải phóng bộ nhớ của key bị xoá bằng `UNLINK` (lazyfree).
- **io-threads** có ích khi rất nhiều kết nối và CPU luồng chính bị syscall ăn hết. Redis 8.0 viết lại cơ chế này; Redis công bố thông lượng tới gấp đôi so với 7.2 khi bật 8 luồng I/O. Redis 8.4 mở rộng io-threads cho lệnh tìm kiếm (`FT.*`). Lệnh vẫn chạy trên một luồng chính.
- Valkey 8.0 cũng làm lại I/O đa luồng theo hướng riêng; hai bản không còn chung mã từ 7.2.
::::

::::deep[Redis 8, Valkey và chuyện giấy phép]
:::til[Redis 7.4 đổi giấy phép, Valkey ra đời, Redis 8 thêm AGPLv3]{level=senior}
Tháng 3/2024, từ bản 7.4 Redis chuyển từ BSD sang giấy phép kép RSALv2/SSPLv1, không còn là open source theo định nghĩa OSI. Linux Foundation cùng AWS, Google và nhiều công ty fork bản 7.2.4 thành **Valkey** (BSD). Tháng 5/2025, Redis 8 thêm lựa chọn **AGPLv3** (đã được OSI công nhận), đổi tên bản miễn phí thành Redis Open Source và gộp các module Redis Stack vào đó.

Người dùng thông thường gần như không bị ảnh hưởng. Nhưng khi chọn dịch vụ managed hay đóng gói Redis vào sản phẩm thì giấy phép là câu hỏi thật, và phỏng vấn senior đôi khi hỏi để xem bạn có theo dõi hệ sinh thái không.
:::

| | Redis 8.x | Valkey 9.x |
| --- | --- | --- |
| Giấy phép | RSALv2 / SSPLv1 / AGPLv3 (chọn một) | BSD 3-clause |
| Đứng sau | Redis Ltd. | Linux Foundation; AWS, Google, Oracle… |
| Điểm riêng | JSON, time series, query engine, vector set có sẵn | Valkey 9.0 (10/2025): TTL theo field của hash, di chuyển slot nguyên tử, nhiều database trong cluster mode |
| Managed | Redis Cloud | ElastiCache for Valkey, Memorystore for Valkey |

- Cả hai giữ tương thích giao thức RESP và lệnh lõi tới mức 7.2, nên Spring Data Redis, Lettuce, Jedis chạy được với cả hai. Tính năng mới của từng bên (vector set của Redis, nhiều database trong cluster của Valkey) thì không.
- Trước khi đổi bên, kiểm module đang dùng: Valkey có module JSON, Bloom và search riêng, không phải bản của Redis.
::::

::::deep[Keyspace, redisObject, encoding và bảng ngưỡng]
Mỗi database (mặc định 16, số 0–15; Redis Cluster chỉ dùng số 0) có một **dict** chính (key → value) và một **dict `expires`** (key → thời điểm hết hạn, ms) chỉ chứa key có TTL.

```mermaid
flowchart LR
  DB[redisDb] --> D[dict: key -> redisObject]
  DB --> EX[expires: key -> unix ms]
  D --> O1[redisObject type=hash encoding=listpack]
  D --> O2[redisObject type=string encoding=int]
  EX --> T1[1735689600000]
```

Tra key O(1) trung bình; hash table **rehash dần dần** nên không lần resize nào dừng server.

- Value là một `redisObject` mang kiểu (string, list, hash...) và encoding; một kiểu có thể có nhiều encoding.
- Rehash dần: khi mở rộng, Redis giữ hai bảng song song, mỗi lệnh chuyển vài bucket sang bảng mới, không như khi một `HashMap` Java khổng lồ resize.
- **listpack** là mảng byte liên tục, không con trỏ: quét O(N), nhưng N nhỏ nằm gọn trong cache CPU nên nhanh và rất gọn. Giống một tờ giấy ghi danh sách ngắn: đọc lướt còn nhanh hơn tra mục lục.
- Số đo: hash 512 field (vẫn listpack) so với 513 field (đã sang hashtable), cùng nội dung ngắn. Redis 7.4: 5,168 → 28,816 byte, thêm **một** field mà bộ nhớ tăng **5,6 lần**. Redis 8.x (đo lại với field `f1..f513`, value `v1..v513`): 5,958 → 23,445 byte, gấp 3,9 lần; cùng dữ liệu đó trên 7.4 là 6,192 → 28,816. Bản 8 làm hashtable gọn hơn, nhưng bước nhảy vẫn lớn.
- Mẹo: thay 10 triệu key `user:{id}:status` bằng hash `user:status:{id / 1000}` mỗi hash ≤ 512 field. Gom key tiết kiệm vì mỗi key top-level tốn thêm overhead của dict entry, `redisObject` và chuỗi key.

:::pitfall[Một field dài hơn 64 byte làm cả hash chuyển sang hashtable]{level=mid}
Ngưỡng có hai điều kiện: số phần tử **và** độ dài mỗi value. Một field 65 byte là cả hash thành `hashtable`, không bao giờ tự quay lại kể cả khi xoá field đó. Kiểm tra bằng `OBJECT ENCODING` và `MEMORY USAGE` trên dữ liệu thật.
:::

Ví dụ field dài: một mô tả dài, một JSON nhỏ. Đừng nhét value dài vào hash dùng để tiết kiệm bộ nhớ.

Bảng dưới là những gì `OBJECT ENCODING` trả về. Ngưỡng đọc bằng `CONFIG GET` trên image Docker không kèm file cấu hình (7.4 và 8.x giống nhau ở các ngưỡng list, hash, set, sorted set); `redis.conf` hay dịch vụ managed có thể đặt khác, nên hãy kiểm tra trên instance của bạn.

| Kiểu | Khi nhỏ | Khi lớn | Ngưỡng mặc định |
| --- | --- | --- | --- |
| String | `int` (số nguyên), `embstr` | `raw` | 44 byte ở 7.4; ở 8.x thấp hơn (chuỗi 30 byte còn `embstr`, 40 byte đã `raw` trong lần đo) |
| List | `listpack` | `quicklist` (danh sách liên kết các listpack) | `list-max-listpack-size -2` (8 KB mỗi node) |
| Hash | `listpack` | `hashtable` | 512 field, value ≤ 64 byte |
| Set | `intset` (toàn số), `listpack` | `hashtable` | 512 số / 128 phần tử |
| Sorted set | `listpack` | `skiplist` + dict | 128 phần tử, value ≤ 64 byte |

Bản trước 7.0 dùng `ziplist`. Nó có lỗi "cascade update": sửa một phần tử có thể phải sửa dây chuyền các phần tử sau. listpack thay nó.
::::

::::deep[SDS và skiplist từ bên trong, và skiplist so với cây cân bằng]
- **SDS (Simple Dynamic String)** thay chuỗi C kết thúc bằng `\0`: header chứa độ dài và dung lượng, nên **binary safe** (lưu được cả byte `0`) và lấy độ dài O(1).
- Sorted set lớn dùng **hai** cấu trúc: dict (member → score) cho `ZSCORE` O(1), và **skiplist** theo score cho `ZRANGE`, `ZRANK` O(log N).

```text
tầng 2:  1 ----------------- 9 ----------------- 31
tầng 1:  1 ------ 4 ------- 9 ------ 18 ------- 31
tầng 0:  1 - 2 -- 4 -- 6 -- 9 - 13 - 18 - 25 -- 31
```

**Skiplist** là danh sách liên kết có nhiều tầng "đường cao tốc": tầng dưới chứa mọi phần tử theo thứ tự, mỗi tầng trên chứa một phần ngẫu nhiên của tầng dưới. Tìm kiếm đi từ tầng cao nhất, nhảy xa nhất có thể rồi xuống tầng.

**SDS chi tiết:**

- **Binary safe**: lưu được byte `0`, nên string chứa được ảnh, protobuf, dữ liệu nén.
- **Lấy độ dài O(1)** (`STRLEN`) thay vì đếm đến `\0`.
- **Không tràn bộ đệm khi nối**: `APPEND` kiểm tra dung lượng và cấp phát thêm trước khi ghi. Nó cấp dư (gấp đôi khi còn nhỏ, thêm 1 MB khi đã lớn) để nối nhiều lần không phải realloc mỗi lần.
- `embstr` là tối ưu cho chuỗi ngắn: `redisObject` và SDS nằm trong **một** lần cấp phát liên tục (một cache line), thay vì hai.

**Skiplist chi tiết:** Redis dùng xác suất 1/4 để một node lên tầng trên, tối đa 32 tầng. Vì sao không dùng cây cân bằng? Skiplist đơn giản hơn để cài và debug, range query chỉ là đi tiếp ở tầng 0, và mỗi liên kết lưu thêm "span" để tính rank O(log N).

:::tradeoff[Skiplist hay cây cân bằng cho dữ liệu có thứ tự]{level=senior}
- **Skiplist**: cài đặt ngắn, insert/delete chỉ sửa con trỏ cục bộ (dễ làm lock-free, Java có `ConcurrentSkipListMap`), range scan tự nhiên. Đổi lại: độ phức tạp là kỳ vọng xác suất, không phải bảo đảm cứng, và mỗi node nhiều con trỏ.
- **Cây cân bằng** (red-black, AVL): O(log N) bảo đảm cứng, ít con trỏ hơn, nhưng xoay cây phức tạp, khó làm đồng thời.
- **B-tree**: thắng khi dữ liệu nằm trên đĩa hoặc cần tận dụng cache line (mỗi node nhiều key), nên database dùng B+tree cho index.
- Redis chọn skiplist vì đơn giản và cần rank theo vị trí; Java chọn red-black tree cho `TreeMap` và skiplist cho bản concurrent.
:::
::::

::::deep[Key hết hạn bị xoá thế nào: activeExpireCycle, thí nghiệm 20.000 key, replica]
`SET k v EX 60` ghi `k` vào dict chính và `k → now + 60000` vào `expires`. Lệnh chạm `k` thì Redis tra `expires`: không có thì key không TTL, đọc bình thường; có và đã quá hạn thì xoá rồi trả `nil`; chưa đến hạn thì đọc bình thường. Nếu chỉ dựa vào lần đọc, key "chết" mà không ai đọc sẽ chiếm RAM mãi, nên Redis kết hợp hai cách.

| Cách | Làm gì | Hạn chế |
| --- | --- | --- |
| Thụ động (lazy) | Xoá khi có lệnh chạm key | Không xoá được key không ai đọc |
| Chủ động (active) | `activeExpireCycle` lấy nhóm 20 key có TTL, xoá key hết hạn; > 25% hết hạn thì lặp | Tốn CPU |

Các bước của vòng chủ động (chạy mỗi vòng cron):

1. Lấy một nhóm key có TTL (mặc định 20 key) từ `expires`.
2. Xoá những key đã hết hạn trong nhóm.
3. Nếu hơn 25% số key lấy ra đã hết hạn (còn nhiều rác), lặp lại bước 1; nếu không, dừng chờ vòng sau.
4. Có giới hạn thời gian (khoảng 25% thời gian CPU mỗi vòng) để không chặn lệnh của client. Ngoài vòng "chậm" này còn có vòng "nhanh" tối đa 1 ms chạy trước mỗi lần quay lại event loop.

Ổn định, key đã hết hạn còn trong RAM dao động quanh 25%. Dọn mạnh hơn: tăng `active-expire-effort` (1–10, mặc định 1).

Thí nghiệm: ghi 20.000 key TTL 1 giây, không đọc lại key nào. Trên 7.4, sau 3 giây `DBSIZE` từ 20.004 xuống 4, `INFO stats` báo `expired_keys:20000` và `expire_cycle_cpu_milliseconds:11`. Chạy lại trên 8.x: cũng `expired_keys:20000` (8.x tách thêm `expired_keys_active:20000`), `expire_cycle_cpu_milliseconds:24`. Không ai đọc mà vẫn sạch, nhờ vòng chủ động.

:::pitfall[Hàng loạt key cùng TTL hết hạn cùng lúc làm vòng expire chiếm CPU và latency tăng]{level=mid}
Nạp 1 triệu key lúc 0h cùng `EX 3600` thì 1h tất cả cùng hết hạn: vòng chủ động thấy hơn 25% mẫu đã hết hạn nên chạy liên tục tới giới hạn thời gian, mỗi `DEL` sinh lệnh replication và có thể giải phóng bộ nhớ đồng bộ. Latency tăng đúng lúc cache trống và DB bị dồn tải (cache avalanche).

Sửa: jitter TTL (`3600 + random(0..300)`), bật `lazyfree-lazy-expire`. Xem [bài sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration).
:::

:::pitfall[Hay gặp câu "key hết hạn được lưu trong ZSET" và "xoá thụ động là bất đồng bộ": cả hai không đúng với Redis]{level=mid}
Redis lưu thời điểm hết hạn trong một **dict** (`expires`), không phải sorted set. Thay đổi thật ở Redis 7.0 là vòng chủ động không còn lấy mẫu thuần ngẫu nhiên mà **duyệt dần các bucket** của `expires` theo con trỏ, nên không bỏ sót vùng nào. Cấu trúc sắp theo thời gian hết hạn (ebuckets) chỉ có từ 7.4, cho **TTL của từng field trong hash** (`HEXPIRE`); Redis 8.0 thêm `HGETEX`, `HSETEX`, `HGETDEL` dựa trên nó.

Xoá thụ động mặc định là **đồng bộ** trên luồng chính; chỉ bất đồng bộ khi bật `lazyfree-lazy-expire yes` (mặc định vẫn `no` ở 7.4 và 8.x). Với value to, bật lazyfree để việc giải phóng bộ nhớ chạy ở luồng nền.
:::

**Hết hạn trên replica và khi khởi động lại.**

- **Replica không tự xoá key hết hạn.** Master xoá key thì sinh lệnh `DEL` và ghi vào stream replication, AOF; replica chờ lệnh đó. Từ 3.2, đọc trên replica một key đã quá hạn thì nhận `nil` dù chưa xoá, nên client không thấy dữ liệu cũ; nhưng bộ nhớ chỉ được giải phóng khi `DEL` tới.
- **TTL là thời điểm tuyệt đối** (unix ms): master bỏ qua key đã quá hạn khi nạp RDB, và chỉnh đồng hồ hệ thống làm key hết hạn sớm hay muộn tương ứng.
::::

::::deep[Khi bộ nhớ đầy: maxmemory-policy, trộn instance và copy-on-write]
Chạm `maxmemory` thì Redis làm theo `maxmemory-policy`; mặc định `noeviction` từ chối ghi (`OOM command not allowed`), đọc vẫn được.

| Policy | Bỏ key nào |
| --- | --- |
| `allkeys-*` / `volatile-*` | Mọi key / chỉ key có TTL (nhóm TTL bỏ key sắp hết hạn trước) |
| LRU | **Xấp xỉ**: lấy mẫu `maxmemory-samples` (mặc định 5) key, bỏ key cũ nhất |
| LFU | Bộ đếm logarit 8 bit, giảm dần theo thời gian |

:::tradeoff[Chọn maxmemory-policy theo vai trò của instance]{level=mid}
- **Cache thuần**: `allkeys-lru` hoặc `allkeys-lfu`; mất key chỉ là cache miss.
- **Dữ liệu không được mất** (session, khoá, hàng đợi, bộ đếm hạn mức): `noeviction` và giám sát bộ nhớ.
- **Trộn**: tránh; buộc thì `volatile-lru`, mọi key cache có TTL còn key dữ liệu thì không.
:::

- Các policy khác bỏ bớt key theo random, TTL, LRU hoặc LFU; mỗi nhóm có bản `allkeys-*` (xét mọi key) và `volatile-*` (chỉ key có TTL).
- LRU (bỏ key lâu không dùng nhất) của Redis không giữ danh sách liên kết toàn cục. LFU là bỏ key ít dùng nhất.
- `allkeys-lru` hợp truy cập theo thời gian gần; `allkeys-lfu` hợp khi có tập key nổi tiếng lâu dài, hay bị quét qua.
- Dữ liệu không được mất: thà lỗi ghi rõ ràng còn hơn âm thầm mất một khoá hay một job.
- Trộn bằng `volatile-lru` dễ vỡ, vì chỉ cần một đoạn code quên TTL.
- Có persistence thì đặt `maxmemory` thấp hơn RAM máy khoảng 25–40%, chừa chỗ cho copy-on-write khi `fork()`.
- Bảng đầy đủ, so sánh với W-TinyLFU của Caffeine, và bẫy `volatile-*` với key không TTL có ở [bài sự cố cache, mục 7](/posts/su-co-cache-avalanche-breakdown-penetration).
::::

## 5. Làm việc với AI

**Ý chính:** code Redis AI viết chạy tốt với 100 key trên máy dev; bạn phải tự kiểm độ phức tạp từng lệnh trên dữ liệu thật và lúc TTL, bộ nhớ chạm ngưỡng.

**Giao cho AI:** script nạp 100.000 key thử để đo `MEMORY USAGE`, tóm tắt `INFO`, `SLOWLOG GET`, `LATENCY DOCTOR`, chuyển `keys()` sang `scan()` theo lô.

**Tự kiểm trong code AI viết:**

- [ ] Không có `KEYS`, `SMEMBERS`, `HGETALL`, `LRANGE 0 -1` trên tập lớn: `grep -nE "keys\(|members\(|entries\("`.
- [ ] TTL nạp theo lô có jitter, không phải một hằng số.
- [ ] Xoá value lớn bằng `UNLINK`, không bằng `DEL`.
- [ ] Hash dùng để tiết kiệm bộ nhớ giữ ≤ 512 field và value ≤ 64 byte; có lệnh `OBJECT ENCODING` chứng minh.
- [ ] Instance chứa session, khoá, hàng đợi đặt `noeviction`, không dùng chung với cache `allkeys-*`.
- [ ] Chạy trên Redis Cluster thì `SCAN` chạy trên từng node, lệnh nhiều key dùng hash tag `{...}`.
- [ ] Tính năng riêng của Redis 8 hay Valkey (vector set, `HGETEX`) có trên bản production.

**Prompt mẫu:**

```text
Đoạn code Spring Data Redis dưới đây chạy trên Redis 8, 8 triệu key, p99 mục tiêu 1 ms.
1. Liệt kê mọi lệnh Redis nó gửi và độ phức tạp của từng lệnh theo kích thước dữ liệu thật.
2. Chỉ ra lệnh nào có thể chặn luồng chạy lệnh quá 10 ms, kèm số phần tử ước tính.
3. Chỉ ra key nào có TTL giống nhau và có thể hết hạn cùng lúc.
4. Đề xuất bản sửa dùng SCAN theo lô, UNLINK và TTL có jitter.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt code AI viết, chọn trong ba đề xuất của AI, đọc một sự cố latency.

### Bài 1: Duyệt job dọn giỏ hàng AI viết

AI sinh job dưới đây, mô tả "nhẹ, mỗi giờ chạy một lần". Production có 3 triệu giỏ hàng, mỗi giỏ một hash. Tìm lỗi và sửa.

```java
@Scheduled(cron = "0 0 * * * *")
void cleanAbandonedCarts() {
    Set<String> keys = redis.keys("cart:*");
    for (String key : keys) {
        Map<Object, Object> cart = redis.opsForHash().entries(key);
        if (isAbandoned(cart)) redis.delete(key);
    }
    redis.opsForValue().set("carts:cleaned-at", now(), Duration.ofHours(1));
}
```

::::deep[Lời giải Bài 1]
- `keys("cart:*")` duyệt cả keyspace trên luồng chạy lệnh duy nhất: với hàng triệu key, Redis đứng hàng giây, mọi client timeout. Thay bằng `scan()` với `match("cart:*")` và `count(500)`.
- `entries()` là `HGETALL`: giỏ lớn thì chậm và tốn băng thông. Chỉ cần thời điểm cập nhật thì đọc một field bằng `HGET`, hoặc tốt hơn là đặt TTL trượt cho giỏ (gia hạn mỗi lần sửa) để Redis tự dọn, không cần job.
- `delete` là `DEL`, giải phóng đồng bộ: đổi sang `unlink`.
- Job chạy đúng mỗi đầu giờ trên mọi instance của service: thêm khoá phân tán hoặc chỉ một instance chạy, và rải thời điểm.
- Cách chứng minh: nạp 1 triệu key thử, chạy job, xem `SLOWLOG GET` và `LATENCY LATEST`.
::::

### Bài 2: Chọn trong ba đề xuất lưu 10 triệu cờ trạng thái

Cần lưu online/offline cho 10 triệu user (`user_id` là số liên tục). AI đưa ba cách. A: 10 triệu key `online:{id}` giá trị `1`. B: gom thành hash `online:{id / 500}` với field là `id % 500`. C: một bitmap `SETBIT online {id} 1`. Chọn cách nào, loại cách nào, vì sao?

::::deep[Lời giải Bài 2: so sánh ba cách lưu]
- **A**: mỗi key top-level tốn khoảng 50–70 byte (dict entry, `redisObject`, SDS cho key, giá trị `int` dùng shared object), tổng cỡ 500–700 MB. Đơn giản, có TTL từng key.
- **B**: 20.000 hash, mỗi hash 500 field ngắn vẫn là listpack (dưới ngưỡng 512), mỗi field chỉ vài byte. Tổng cỡ 50–80 MB, giảm gần 10 lần. Mất TTL theo từng user (trừ khi dùng `HEXPIRE` từ 7.4), và hash không được vượt ngưỡng.
- **C**: 10 triệu bit = 1,25 MB. Nhỏ nhất, đếm bằng `BITCOUNT`, nhưng chỉ lưu đúng 1 bit, không TTL, và `user_id` phải dày đặc (id thưa lớn thì bitmap phình theo id lớn nhất).

Chọn C nếu chỉ cần cờ và id dày đặc; B nếu cần thêm vài byte mỗi user hoặc TTL theo field; A chỉ khi số user nhỏ. Cách kiểm chứng: nạp 100.000 phần tử mỗi cách, so `INFO memory` (`used_memory`) trước và sau, rồi nhân lên. Đừng tin số ước lượng mà không đo, vì overhead phụ thuộc phiên bản (bản 8 làm hashtable gọn hơn 7.4) và allocator (jemalloc).
::::

### Bài 3: Đọc một sự cố latency mỗi đầu giờ

p99 của Redis bình thường 1 ms, nhưng đúng mỗi đầu giờ nhảy lên 80 ms trong vài giây. `INFO stats` lúc 10:00:02 cho thấy `expired_keys` tăng 900.000 so với một phút trước; `SLOWLOG GET` trống. Nguyên nhân nào khả dĩ nhất, bạn làm gì trong 15 phút tới, và còn giả thuyết nào cần loại?

::::deep[Lời giải Bài 3: bốn giả thuyết và cách kiểm tra]
1. **Hàng loạt key hết hạn cùng lúc** (job nạp cache đầu giờ với TTL tròn 1 giờ): khớp với `expired_keys` tăng vọt và slowlog trống (expire không phải lệnh client). 15 phút tới: bật `lazyfree-lazy-expire yes` bằng `CONFIG SET`; sửa gốc bằng jitter TTL trong job nạp.
2. **Snapshot RDB** theo lịch (`save 3600 1`): `fork()` của tiến trình vài chục GB tốn hàng chục ms chặn luồng chính. Kiểm tra `INFO persistence` → `latest_fork_usec`; sửa bằng instance nhỏ hơn, tắt THP (transparent huge pages), hoặc chỉ snapshot trên replica.
3. **Job cron chạy lệnh O(N)** (báo cáo dùng `KEYS`, `SMEMBERS` lớn). Kiểm tra `SLOWLOG GET 20`; sửa bằng `SCAN`. Ở đây slowlog trống nên loại.
4. **Rewrite AOF** cũng `fork()`, và `fsync` bị nghẽn disk làm luồng chính chờ. Kiểm tra `aof_rewrite_in_progress`, log "Asynchronous AOF fsync is taking too long".

Bật `LATENCY MONITOR` (`CONFIG SET latency-monitor-threshold 10`) rồi `LATENCY DOCTOR` để Redis tự gom nguyên nhân.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao nút thắt của Redis là mạng và bộ nhớ, không phải CPU.
- [ ] Nói chính xác cái gì đơn luồng (chạy lệnh) và cái gì không (io-threads, luồng bio, `fork()`).
- [ ] Biết vì sao một lệnh O(N) làm chậm mọi client, và dùng `SCAN` thay `KEYS *`.
- [ ] Giải thích được listpack và vì sao vượt ngưỡng làm bộ nhớ tăng vọt.
- [ ] Mô tả được hai cách xoá key hết hạn, và rải TTL bằng jitter.
- [ ] Biết khi nào chọn `allkeys-*` hay `noeviction`.
- [ ] Nêu được khác biệt giấy phép và tính năng giữa Redis 8 và Valkey khi chọn bản cho production.
- [ ] Duyệt code Redis AI viết theo checklist ở mục 5, đòi số đo trên dữ liệu cỡ thật.

## Tham khảo

- [Redis 8 is now GA](https://redis.io/blog/redis-8-ga/) và [Redis Open Source 8.0 release notes](https://redis.io/docs/latest/operate/oss_and_stack/stack-with-enterprise/release-notes/redisce/redisos-8.0-release-notes/)
- [Redis is open source again (AGPLv3)](https://redis.io/blog/agplv3/)
- [Redis Open Source 8.4 release notes](https://redis.io/docs/latest/operate/oss_and_stack/stack-with-enterprise/release-notes/redisce/redisos-8.4-release-notes/)
- [Valkey 9.0 (Linux Foundation)](https://www.linuxfoundation.org/press/valkey-9.0-delivers-performance-and-resiliency-for-real-time-workloads)
- [Linux Foundation ra mắt Valkey](https://www.linuxfoundation.org/press/linux-foundation-launches-open-source-valkey-community): fork từ Redis 7.2.4, BSD 3-clause, AWS, Google Cloud, Oracle đứng sau
- [Valkey 8.0 GA](https://valkey.io/blog/valkey-8-ga/): đổi cách dùng thread
- Dịch vụ managed: [Redis Cloud](https://redis.io/cloud/), [Amazon ElastiCache (Valkey, Redis OSS, Memcached)](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/WhatIs.html), [Memorystore for Valkey](https://cloud.google.com/memorystore/docs/valkey/product-overview)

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
