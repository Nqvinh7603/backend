---
title: "Redis bên trong: vì sao nhanh, lưu dữ liệu thế nào và xoá key hết hạn ra sao"
description: "Redis đơn luồng mà vẫn xử lý hàng trăm nghìn lệnh mỗi giây: event loop và I/O multiplexing, io-threads từ bản 6, keyspace là một hash table, encoding nhỏ gọn (listpack, intset, skiplist), SDS, và hai cơ chế xoá key hết hạn. Kèm so sánh với Memcached và những hiểu lầm hay gặp."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [redis, event-loop, io-multiplexing, redis-encoding, key-expiration, memcached]
---

> Cụm bài **Redis**: **1. Redis bên trong: vì sao nhanh** · [2. Persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster) · [3. Chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te)

"Redis đơn luồng thì sao nhanh được?" gần như luôn có trong phỏng vấn backend, và "vì chạy trên RAM" chỉ được nửa điểm. Bài này nói nửa còn lại: event loop, cách lưu key, cách dọn key hết hạn, và vì sao một lệnh `KEYS *` có thể làm cả hệ thống đứng hình. Độ bền và mở rộng ở [phần 2](/posts/redis-persistence-replication-cluster); sự cố cache (avalanche, hot key, big key, eviction) ở [bài sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration).

:::summary
- Nút thắt của Redis là mạng và bộ nhớ, không phải CPU: một `GET` tốn vài trăm ns CPU, một vòng mạng tốn 100–500 µs.
- Thực thi lệnh vẫn **một luồng** (kể cả Redis 7): không lock, mỗi lệnh tự nguyên tử. io-threads (bản 6) chỉ song song đọc/ghi socket.
- Bẫy số 1: một lệnh O(N) (`KEYS *`, `HGETALL` hash khổng lồ) chặn **mọi** client. Dùng `SCAN`.
- Tập nhỏ lưu nén (listpack, intset), vượt ngưỡng thì chuyển hẳn sang hashtable/skiplist: hash 513 field tốn gấp 5,6 lần hash 512 field.
- Key hết hạn bị xoá theo hai cách: thụ động khi có người đọc, chủ động bằng vòng lấy mẫu 10 lần/giây.
- Trade-off chính: cache thuần dùng `allkeys-lru/lfu`; dữ liệu không được mất dùng `noeviction` và tách instance.

**Hình dung:** Redis là một quầy thu ngân duy nhất cực nhanh. Không bao giờ có hai người tranh nhau một ngăn kéo, nhưng một khách thanh toán lâu thì cả hàng phải chờ.
:::

::::sheet
### Redis là gì
Kho **key-value trong RAM**, value có **kiểu** (string, list, hash, set, sorted set, stream) và lệnh chạy ngay trên server. Memcached chỉ lưu chuỗi byte, đa luồng.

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
**Thực thi lệnh vẫn một luồng**, kể cả Redis 7: không lock, mỗi lệnh tự nguyên tử. Cái giá: một lệnh chậm làm **mọi** client chờ.

- io-threads (bản 6): chỉ song song đọc, ghi socket, mặc định tắt.
- Persistence dùng tiến trình con qua `fork()`.
- `KEYS *`, `HGETALL` hash khổng lồ chặn tất cả: dùng `SCAN`.
- Muốn nhiều core: nhiều instance hoặc Redis Cluster.

### Nhỏ thì nén, lớn thì chuyển
Tập nhỏ lưu **listpack** (mảng byte liên tục, không con trỏ). Vượt ngưỡng là chuyển hẳn sang hashtable, không quay lại.

```text
512 field, listpack  -> 5,168 byte
513 field, hashtable -> 28,816 byte (×5,6)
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
- Redis 6 còn đơn luồng không? → Chạy lệnh vẫn một luồng; io-threads chỉ lo socket.
- Đầy bộ nhớ thì sao? → Mặc định `noeviction` từ chối ghi, đọc vẫn chạy.
### Lỗi thường gặp
- Chạy `KEYS *` trên production, chặn Redis hàng giây.
- Một field dài hơn 64 byte làm cả hash thành hashtable.
- Hàng loạt key cùng TTL hết hạn một lúc: latency nhảy, cache avalanche.
::::

Số liệu trong bài đo trên Redis 7.4 chạy bằng Docker, cấu hình mặc định.

## 1. Redis là gì, và khác Memcached ở đâu

**Ý chính:** value có **kiểu** và lệnh chạy ngay trên server; Memcached chỉ lưu chuỗi byte.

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

::::deep[Tính năng Redis, chọn Redis hay Memcached, và hai hiểu lầm hay gặp]
- Thêm một phần tử vào list thì gửi `RPUSH`, không kéo cả list về app.
- Kiểu value gồm string, list, hash, set, sorted set, stream, bitmap, HyperLogLog, geo. Ngoài ra có transaction (`MULTI/EXEC`), script Lua và function, pub/sub, persistence, replication, cluster, và chính sách eviction (bỏ bớt key) khi đầy bộ nhớ. Memcached gần như không có tính năng thêm.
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

## 2. Vì sao Redis nhanh

**Ý chính:** RAM, một luồng không lock, một event loop cho mọi socket; cái giá là một lệnh chậm làm chậm tất cả.

### 2.1. Nút thắt không phải là CPU

`GET` trong RAM tốn vài trăm nano giây CPU, một vòng mạng trong data center 100–500 micro giây: thời gian nằm ở **mạng** và **syscall socket**.

### 2.2. Bốn lý do

| Lý do | Được gì |
| --- | --- |
| Dữ liệu ở RAM | Không disk seek trên đường đọc |
| Một luồng chạy lệnh | Không lock, không context switch; `INCR` an toàn sẵn |
| I/O multiplexing | `epoll` (Linux) / `kqueue` (macOS/BSD): chỉ xử lý socket có dữ liệu |
| Cấu trúc tối ưu | listpack, intset khi nhỏ; hash table, skiplist khi lớn (mục 3) |

### 2.3. Event loop trông như thế nào

Hỏi kernel "socket nào sẵn sàng" rồi xử lý từng cái, như người phục vụ chỉ đến bàn giơ tay.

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

Một lệnh mất 200 ms là 200 ms mọi client khác đứng chờ.

:::pitfall[Một lệnh O(N) trên tập lớn chặn toàn bộ Redis, không chỉ client gọi nó]{level=mid}
`KEYS *`, `SMEMBERS` set triệu phần tử, `HGETALL` hash khổng lồ, `SUNION` hai tập lớn, `LRANGE 0 -1`, `FLUSHALL` đồng bộ, script Lua lặp lâu: mọi request khác (kể cả `GET` nhỏ) phải chờ, p99 nhảy vọt, client timeout hàng loạt.

Cách tránh: `SCAN`/`HSCAN`/`SSCAN`, chặn bằng ACL (`-@dangerous`), theo dõi `SLOWLOG GET` và `LATENCY DOCTOR`.
:::

### 2.4. "Đơn luồng" chính xác là gì

| Thành phần | Luồng nào |
| --- | --- |
| Thực thi lệnh | **Một luồng**, kể cả Redis 7; đây là thứ đảm bảo nguyên tử |
| io-threads (6.0) | Tuỳ chọn, mặc định tắt (`io-threads 1`); chỉ đọc/parse request, ghi reply |
| Persistence | **Tiến trình con**: `BGSAVE`, rewrite AOF gọi `fork()` ([phần 2](/posts/redis-persistence-replication-cluster)) |

Muốn nhiều core cho chạy lệnh: nhiều instance trên một máy (mỗi instance một shard) hoặc Redis Cluster.

::::deep[Giới hạn thật, luồng nền bio, io-threads và chuyện giấy phép Redis/Valkey]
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
- **io-threads** có ích khi rất nhiều kết nối và CPU luồng chính bị syscall ăn hết. Redis 8 làm lại cơ chế này để tận dụng nhiều core tốt hơn.

:::til[Redis 7.4 đổi giấy phép, và Valkey ra đời]{level=senior}
Tháng 3/2024, từ bản 7.4 Redis chuyển từ BSD sang giấy phép kép RSALv2/SSPLv1, không còn là open source theo định nghĩa OSI. Linux Foundation cùng AWS, Google và nhiều công ty fork bản 7.2.4 thành **Valkey** (BSD). Redis 8 (2025) thêm lựa chọn AGPLv3.

Người dùng thông thường gần như không bị ảnh hưởng. Nhưng khi chọn dịch vụ managed (ElastiCache, Memorystore) hay đóng gói Redis vào sản phẩm thì giấy phép là câu hỏi thật, và phỏng vấn senior đôi khi hỏi để xem bạn có theo dõi hệ sinh thái không.
:::
::::

## 3. Redis lưu dữ liệu thế nào

**Ý chính:** keyspace là hash table; mỗi value có kiểu và encoding, nhỏ thì nén, lớn thì chuyển.

### 3.1. Keyspace là một hash table

Mỗi database (mặc định 16, số 0–15; Cluster chỉ dùng số 0) có một **dict** chính (key → value) và một **dict `expires`** (key → thời điểm hết hạn, ms) chỉ chứa key có TTL.

```mermaid
flowchart LR
  DB[redisDb] --> D[dict: key -> redisObject]
  DB --> EX[expires: key -> unix ms]
  D --> O1[redisObject type=hash encoding=listpack]
  D --> O2[redisObject type=string encoding=int]
  EX --> T1[1735689600000]
```

Tra key O(1) trung bình; hash table **rehash dần dần** nên không lần resize nào dừng server.

### 3.2. Encoding: nhỏ thì nén, lớn thì chuyển

**listpack** là mảng byte liên tục, không con trỏ: quét O(N), nhưng N nhỏ nằm gọn trong cache CPU nên nhanh và rất gọn.

```text
512 field, listpack  -> MEMORY USAGE = 5,168 byte
513 field, hashtable -> MEMORY USAGE = 28,816 byte
```

Thêm **một** field, bộ nhớ tăng **5,6 lần**. Mẹo: thay 10 triệu key `user:{id}:status` bằng hash `user:status:{id / 1000}` mỗi hash ≤ 512 field.

:::pitfall[Một field dài hơn 64 byte làm cả hash chuyển sang hashtable]{level=mid}
Ngưỡng có hai điều kiện: số phần tử **và** độ dài mỗi value. Một field 65 byte là cả hash thành `hashtable`, không bao giờ tự quay lại kể cả khi xoá field đó. Kiểm tra bằng `OBJECT ENCODING` và `MEMORY USAGE` trên dữ liệu thật.
:::

::::deep[redisObject, rehash dần, và bảng encoding Redis 7.4]
- Value là một `redisObject` mang kiểu (string, list, hash...) và encoding; một kiểu có thể có nhiều encoding.
- Rehash dần: khi mở rộng, Redis giữ hai bảng song song, mỗi lệnh chuyển vài bucket sang bảng mới, không như khi một `HashMap` Java khổng lồ resize.
- listpack giống một tờ giấy ghi danh sách ngắn: đọc lướt còn nhanh hơn tra mục lục. Số đo trên là hash 512 field (vẫn listpack) so với 513 field (đã sang hashtable), cùng nội dung ngắn.
- Gom key tiết kiệm vì mỗi key top-level tốn thêm overhead của dict entry, `redisObject` và chuỗi key.
- Ví dụ field dài: một mô tả dài, một JSON nhỏ. Đừng nhét value dài vào hash dùng để tiết kiệm bộ nhớ.

Bảng dưới là những gì `OBJECT ENCODING` trả về trên Redis 7.4. Ngưỡng đọc bằng `CONFIG GET` trên image Docker không kèm file cấu hình; `redis.conf` hay dịch vụ managed có thể đặt khác, nên hãy kiểm tra trên instance của bạn.

| Kiểu | Khi nhỏ | Khi lớn | Ngưỡng mặc định (7.4) |
| --- | --- | --- | --- |
| String | `int` (số nguyên), `embstr` (≤ 44 byte) | `raw` | 44 byte |
| List | `listpack` | `quicklist` (danh sách liên kết các listpack) | `list-max-listpack-size -2` (8 KB mỗi node) |
| Hash | `listpack` | `hashtable` | 512 field, value ≤ 64 byte |
| Set | `intset` (toàn số), `listpack` | `hashtable` | 512 số / 128 phần tử |
| Sorted set | `listpack` | `skiplist` + dict | 128 phần tử, value ≤ 64 byte |

Bản trước 7.0 dùng `ziplist`. Nó có lỗi "cascade update": sửa một phần tử có thể phải sửa dây chuyền các phần tử sau. listpack thay nó.
::::

### 3.3. SDS và skiplist (3.4)

- **SDS (Simple Dynamic String)** thay chuỗi C kết thúc bằng `\0`: header chứa độ dài và dung lượng, nên **binary safe** (lưu được cả byte `0`) và lấy độ dài O(1).
- Sorted set lớn dùng **hai** cấu trúc: dict (member → score) cho `ZSCORE` O(1), và **skiplist** theo score cho `ZRANGE`, `ZRANK` O(log N).

```text
tầng 2:  1 ----------------- 9 ----------------- 31
tầng 1:  1 ------ 4 ------- 9 ------ 18 ------- 31
tầng 0:  1 - 2 -- 4 -- 6 -- 9 - 13 - 18 - 25 -- 31
```

::::deep[SDS và skiplist từ bên trong, và skiplist so với cây cân bằng]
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

## 4. Key hết hạn bị xoá như thế nào

**Ý chính:** không xoá đúng lúc hết hạn: xoá thụ động khi bị chạm, chủ động bằng vòng lấy mẫu 10 lần/giây.

`SET k v EX 60` ghi `k` vào dict chính và `k → now + 60000` vào `expires`. Lệnh chạm `k` thì Redis tra `expires`: quá hạn thì xoá và trả `nil`.

| Cách | Làm gì | Hạn chế |
| --- | --- | --- |
| Thụ động (lazy) | Xoá khi có lệnh chạm key | Không xoá được key không ai đọc |
| Chủ động (active) | `activeExpireCycle` lấy nhóm 20 key có TTL, xoá key hết hạn; > 25% hết hạn thì lặp | Tốn CPU |

Ổn định, key đã hết hạn còn trong RAM dao động quanh 25%. Dọn mạnh hơn: tăng `active-expire-effort` (1–10, mặc định 1).

:::pitfall[Hàng loạt key cùng TTL hết hạn cùng lúc làm vòng expire chiếm CPU và latency tăng]{level=mid}
Nạp 1 triệu key lúc 0h cùng `EX 3600` thì 1h tất cả cùng hết hạn: vòng chủ động chạy liên tục, mỗi `DEL` sinh lệnh replication, latency tăng đúng lúc cache trống (cache avalanche).

Sửa: jitter TTL (`3600 + random(0..300)`), bật `lazyfree-lazy-expire`. Xem [bài sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration).
:::

::::deep[activeExpireCycle chi tiết, thí nghiệm 20.000 key, replica và hai hiểu lầm hay gặp]
**4.1. Kiểm tra hết hạn.**

Tra `expires`: không có thì key không TTL, đọc bình thường; có và đã quá hạn thì xoá rồi trả về như thể không tồn tại (`nil`); có, chưa đến hạn thì đọc bình thường. Nếu chỉ dựa vào lần đọc, key "chết" mà không ai đọc sẽ chiếm RAM mãi, nên Redis kết hợp hai cách.

**4.2. Xoá thụ động (lazy) và xoá chủ động (active).**

Các bước của vòng chủ động (chạy mỗi vòng cron):

1. Lấy một nhóm key có TTL (mặc định 20 key) từ `expires`.
2. Xoá những key đã hết hạn trong nhóm.
3. Nếu hơn 25% số key lấy ra đã hết hạn (còn nhiều rác), lặp lại bước 1; nếu không, dừng chờ vòng sau.
4. Có giới hạn thời gian (khoảng 25% thời gian CPU mỗi vòng) để không chặn lệnh của client. Ngoài vòng "chậm" này còn có vòng "nhanh" tối đa 1 ms chạy trước mỗi lần quay lại event loop.

Thí nghiệm: ghi 20.000 key TTL 1 giây, không đọc lại key nào. Sau 3 giây `DBSIZE` từ 20.004 xuống 4, `INFO stats` báo `expired_keys:20000` và `expire_cycle_cpu_milliseconds:11`. Không ai đọc mà vẫn sạch, nhờ vòng chủ động.

:::pitfall[Hay gặp câu "key hết hạn được lưu trong ZSET" và "xoá thụ động là bất đồng bộ": cả hai không đúng với Redis]{level=mid}
Redis lưu thời điểm hết hạn trong một **dict** (`expires`), không phải sorted set. Thay đổi thật ở Redis 7.0 là vòng chủ động không còn lấy mẫu thuần ngẫu nhiên mà **duyệt dần các bucket** của `expires` theo con trỏ, nên không bỏ sót vùng nào. Cấu trúc sắp theo thời gian hết hạn (ebuckets) chỉ có từ 7.4, cho **TTL của từng field trong hash** (`HEXPIRE`).

Xoá thụ động mặc định là **đồng bộ** trên luồng chính; chỉ bất đồng bộ khi bật `lazyfree-lazy-expire yes` (mặc định `no` ở 7.4). Với value to, bật lazyfree để việc giải phóng bộ nhớ chạy ở luồng nền.
:::

**4.3. Hết hạn trên replica và khi khởi động lại.**

- **Replica không tự xoá key hết hạn.** Master xoá key thì sinh lệnh `DEL` và ghi vào stream replication, AOF; replica chờ lệnh đó. Từ 3.2, đọc trên replica một key đã quá hạn thì nhận `nil` dù chưa xoá, nên client không thấy dữ liệu cũ; nhưng bộ nhớ chỉ được giải phóng khi `DEL` tới.
- **TTL là thời điểm tuyệt đối** (unix ms): master bỏ qua key đã quá hạn khi nạp RDB, và chỉnh đồng hồ hệ thống làm key hết hạn sớm hay muộn tương ứng.

Avalanche: vòng chủ động thấy hơn 25% mẫu đã hết hạn nên chạy liên tục tới giới hạn thời gian; mỗi `DEL` có thể giải phóng bộ nhớ đồng bộ. Latency tăng đúng lúc DB bị dồn tải.
::::

## 5. Khi bộ nhớ đầy

**Ý chính:** chạm `maxmemory` thì làm theo `maxmemory-policy`; mặc định `noeviction` từ chối ghi (`OOM command not allowed`), đọc vẫn được.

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

::::deep[Chi tiết policy, trộn instance và copy-on-write]
- Các policy khác bỏ bớt key theo random, TTL, LRU hoặc LFU; mỗi nhóm có bản `allkeys-*` (xét mọi key) và `volatile-*` (chỉ key có TTL).
- LRU (bỏ key lâu không dùng nhất) của Redis không giữ danh sách liên kết toàn cục. LFU là bỏ key ít dùng nhất.
- `allkeys-lru` hợp truy cập theo thời gian gần; `allkeys-lfu` hợp khi có tập key nổi tiếng lâu dài, hay bị quét qua.
- Dữ liệu không được mất: thà lỗi ghi rõ ràng còn hơn âm thầm mất một khoá hay một job.
- Trộn bằng `volatile-lru` dễ vỡ, vì chỉ cần một đoạn code quên TTL.
- Có persistence thì đặt `maxmemory` thấp hơn RAM máy khoảng 25–40%, chừa chỗ cho copy-on-write khi `fork()`.
- Bảng đầy đủ, so sánh với W-TinyLFU của Caffeine, và bẫy `volatile-*` với key không TTL có ở [bài sự cố cache, mục 7](/posts/su-co-cache-avalanche-breakdown-penetration).
::::

## Bài tập

### Bài 1: ước lượng bộ nhớ cho 10 triệu cờ trạng thái

Đề: lưu trạng thái online/offline cho 10 triệu user (`user_id` là số liên tục). Cách A: 10 triệu key `online:{id}` giá trị `1`. Cách B: gom thành hash `online:{id / 500}` với field là `id % 500`. Cách C: một bitmap `SETBIT online {id} 1`. So sánh bộ nhớ và thao tác.

::::deep[Lời giải Bài 1: so sánh ba cách lưu]
- **A**: mỗi key top-level tốn khoảng 50–70 byte (dict entry, `redisObject`, SDS cho key, giá trị `int` dùng shared object), tổng cỡ 500–700 MB. Đơn giản, có TTL từng key.
- **B**: 20.000 hash, mỗi hash 500 field ngắn vẫn là listpack (dưới ngưỡng 512), mỗi field chỉ vài byte. Tổng cỡ 50–80 MB, giảm gần 10 lần. Mất TTL theo từng user (trừ khi dùng `HEXPIRE` từ 7.4), và hash không được vượt ngưỡng.
- **C**: 10 triệu bit = 1,25 MB. Nhỏ nhất, đếm bằng `BITCOUNT`, nhưng chỉ lưu đúng 1 bit, không TTL, và `user_id` phải dày đặc (id thưa lớn thì bitmap phình theo id lớn nhất).

Cách kiểm chứng: nạp 100.000 phần tử mỗi cách, so `INFO memory` (`used_memory`) trước và sau, rồi nhân lên. Đừng tin số ước lượng mà không đo, vì overhead phụ thuộc phiên bản và allocator (jemalloc).
::::

### Bài 2: chẩn đoán Redis latency nhảy lên mỗi giờ

Đề: p99 của Redis bình thường 1 ms, nhưng đúng mỗi đầu giờ nhảy lên 80 ms trong vài giây. Liệt kê giả thuyết và cách kiểm tra.

::::deep[Lời giải Bài 2: bốn giả thuyết và cách kiểm tra]
1. **Hàng loạt key hết hạn cùng lúc** (job nạp cache đầu giờ với TTL tròn 1 giờ). Kiểm tra `INFO stats` → `expired_keys` tăng vọt đúng thời điểm; sửa bằng jitter TTL và `lazyfree-lazy-expire yes`.
2. **Snapshot RDB** theo lịch (`save 3600 1`): `fork()` của tiến trình vài chục GB tốn hàng chục ms chặn luồng chính. Kiểm tra `INFO persistence` → `latest_fork_usec`; sửa bằng instance nhỏ hơn, tắt THP (transparent huge pages), hoặc chỉ snapshot trên replica.
3. **Job cron chạy lệnh O(N)** (báo cáo dùng `KEYS`, `SMEMBERS` lớn). Kiểm tra `SLOWLOG GET 20`; sửa bằng `SCAN`.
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
