---
title: "Redis bên trong: vì sao nhanh, lưu dữ liệu thế nào và xoá key hết hạn ra sao"
description: "Redis đơn luồng mà vẫn xử lý hàng trăm nghìn lệnh mỗi giây: event loop và I/O multiplexing, io-threads từ bản 6, keyspace là một hash table, encoding nhỏ gọn (listpack, intset, skiplist), SDS, và hai cơ chế xoá key hết hạn. Kèm so sánh với Memcached và những chỗ slide nói chưa đúng."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [redis, event-loop, io-multiplexing, redis-encoding, key-expiration, memcached]
---

> Cụm bài **Redis**: **1. Redis bên trong: vì sao nhanh** · [2. Persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster) · [3. Chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te)

Phỏng vấn backend gần như luôn có câu "Redis đơn luồng thì sao nhanh được?". Trả lời "vì nó chạy trên RAM" chỉ được nửa điểm. Nửa còn lại nằm ở cách Redis tổ chức vòng lặp sự kiện, cách nó lưu key, và cách nó dọn key hết hạn mà không làm treo chính nó. Hiểu những thứ này cũng giải thích luôn vì sao một lệnh `KEYS *` hay `DEL` một key to có thể làm cả hệ thống đứng hình.

Bài này là phần 1 của cụm Redis. Phần 2 nói về độ bền dữ liệu và mở rộng (RDB, AOF, replication, Sentinel, Cluster); phần 3 nói về chọn cấu trúc dữ liệu cho bài toán thật. Các sự cố cache (avalanche, hot key, big key, eviction) đã có ở [bài sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration), nên ở đây chỉ nhắc khi cần.

Số liệu trong bài đo trên Redis 7.4 chạy bằng Docker, cấu hình mặc định.

## 1. Redis là gì, và khác Memcached ở đâu

Redis là một kho dữ liệu key-value **nằm trong bộ nhớ**, mã nguồn mở. Điểm làm nó khác một cái hash map trên mạng là value có **kiểu**: string, list, hash, set, sorted set, stream, bitmap, HyperLogLog, geo. Mỗi kiểu có lệnh riêng chạy ngay trên server, nên thay vì kéo cả list về app để thêm một phần tử, ta gửi `RPUSH`. Ngoài ra có transaction (`MULTI/EXEC`), script Lua và function, pub/sub, persistence, replication, cluster, và các chính sách eviction khi đầy bộ nhớ.

Memcached là đối thủ hay được đem ra so. Cả hai đều in-memory, có TTL, và rất nhanh. Khác nhau thật sự:

| | Redis | Memcached |
| --- | --- | --- |
| Mô hình thực thi lệnh | Một luồng chạy lệnh (thêm luồng I/O tuỳ chọn từ bản 6) | Đa luồng |
| Kiểu dữ liệu | Nhiều kiểu, thao tác trên server | Chỉ chuỗi byte |
| Persistence | RDB, AOF | Không |
| Replication, failover | Có (replica, Sentinel, Cluster) | Không có sẵn |
| Chia dữ liệu nhiều node | Redis Cluster (server biết slot) | Client tự băm (consistent hashing) |
| Giới hạn value | 512 MB cho string | Mặc định 1 MB mỗi item |
| Tính năng thêm | Lua, transaction, pub/sub, stream | Gần như không |

:::pitfall[Slide nói "Memcached không có cluster" và "Redis quá 16 GB thì chậm": cả hai đều cần sửa]{level=mid}
Memcached không có cluster **phía server**, nhưng từ lâu đã được chia nhiều node bằng consistent hashing ở client; Facebook chạy nó ở quy mô hàng nghìn server. Nên "không có cluster" không có nghĩa là "không mở rộng được", chỉ là không có replication và failover sẵn. Còn con số 16 GB không phải ngưỡng cứng của Redis. Thứ thật sự đau khi một instance quá to là: `fork()` cho snapshot và rewrite AOF tốn thời gian và bộ nhớ copy-on-write, khởi động lại hay đồng bộ replica mới mất nhiều phút, và một luồng chạy lệnh vẫn chỉ là một luồng. Đó là lý do người ta chia nhỏ (nhiều shard vừa phải) chứ không phải vì RAM vượt một con số.
:::

:::tradeoff[Redis hay Memcached cho cache]{level=mid}
- **Memcached**: cache thuần chuỗi byte, value nhỏ, cần tận dụng nhiều core trên một máy, chấp nhận mất sạch khi restart. Đơn giản, ít thứ để cấu hình sai.
- **Redis**: cần cấu trúc dữ liệu (đếm, xếp hạng, hàng đợi, set), cần replica và failover, cần persistence, hoặc muốn một công cụ cho nhiều việc. Đổi lại phải hiểu nhiều hơn: eviction, persistence, chế độ cluster.
- Hầu hết đội Java/Spring chọn Redis vì Spring Data Redis, Spring Cache, Redisson đều sẵn. Lý do chọn Memcached ngày nay thường là hệ thống cũ đã dùng nó.
:::

## 2. Vì sao Redis nhanh

### 2.1. Nút thắt không phải là CPU

Một lệnh `GET` trên hash table trong RAM tốn cỡ vài trăm nano giây CPU. Một vòng request qua mạng trong cùng data center tốn cỡ 100–500 micro giây. Tức là phần lớn thời gian của một request Redis nằm ở **mạng** và ở **syscall đọc/ghi socket**, không phải ở xử lý lệnh. Khi Redis chạm trần, nó thường chạm vì:

- **Bộ nhớ**: dữ liệu không vừa RAM, phải evict hoặc lỗi OOM.
- **Băng thông mạng**: value to nhân số lượt đọc vượt card mạng (big key).
- **Một lệnh chậm chặn tất cả**: lệnh O(N) trên tập lớn, script Lua dài.

CPU chỉ thành nút thắt khi có rất nhiều kết nối gửi lệnh nhỏ, và lúc đó phần tốn CPU lại chính là đọc/ghi socket, thứ mà io-threads ở bản 6 sinh ra để gánh.

### 2.2. Bốn lý do

1. **Dữ liệu ở RAM**: không có disk seek trên đường đọc. Persistence (nếu bật) chạy ở tiến trình con hoặc ghi nối đuôi.
2. **Một luồng chạy lệnh**: không cần lock cho cấu trúc dữ liệu, không có context switch giữa các luồng tranh nhau, không có race condition bên trong server. Mỗi lệnh là nguyên tử một cách tự nhiên, nên `INCR` an toàn mà không cần gì thêm.
3. **I/O multiplexing**: một luồng theo dõi hàng chục nghìn socket cùng lúc bằng `epoll` (Linux) hoặc `kqueue` (macOS/BSD), chỉ xử lý socket nào đã có dữ liệu.
4. **Cấu trúc dữ liệu được tối ưu**: tập nhỏ được lưu dạng nén liên tục trong bộ nhớ (listpack, intset), tập lớn chuyển sang cấu trúc có độ phức tạp tốt (hash table, skiplist). Mục 3 nói kỹ.

### 2.3. Event loop trông như thế nào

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

Mỗi vòng: hỏi kernel "socket nào sẵn sàng", đọc lệnh, chạy lệnh, xếp reply vào buffer, gửi đi, rồi chạy các việc định kỳ (`serverCron` với tần suất `hz`, mặc định 10 lần/giây: xoá key hết hạn chủ động, resize hash table, thống kê). Vì chỉ một luồng chạy lệnh, **mọi lệnh xếp hàng nối tiếp**. Một lệnh mất 200 ms là 200 ms mọi client khác đứng chờ.

:::pitfall[Một lệnh O(N) trên tập lớn chặn toàn bộ Redis, không chỉ client gọi nó]{level=mid}
`KEYS *`, `SMEMBERS` trên set triệu phần tử, `HGETALL` một hash khổng lồ, `SUNION` hai tập lớn, `LRANGE 0 -1`, `FLUSHALL` đồng bộ, hay một script Lua lặp lâu đều chạy trên luồng duy nhất. Trong lúc đó mọi request khác (kể cả `GET` nhỏ) chờ, latency p99 của cả hệ thống nhảy vọt và client có thể timeout hàng loạt. Dùng `SCAN`/`HSCAN`/`SSCAN` để duyệt từng phần, đổi tên lệnh nguy hiểm bằng ACL (`-@dangerous`), theo dõi `SLOWLOG GET` và `LATENCY DOCTOR`.
:::

### 2.4. "Đơn luồng" chính xác là gì

Slide nói "sau bản 6.0 Redis không còn đơn luồng: luồng chính chạy lệnh, các luồng khác lo persistence và network I/O". Ý đúng, nhưng cần nói chính xác hơn khi phỏng vấn:

- **Thực thi lệnh vẫn đơn luồng**, kể cả ở Redis 7. Đây là thứ đảm bảo tính nguyên tử của từng lệnh.
- **Luồng nền (bio)** có từ trước bản 6 rất lâu: đóng file, `fsync` AOF, giải phóng bộ nhớ của key bị xoá bằng `UNLINK` (lazyfree).
- **io-threads** (bản 6.0) là tuỳ chọn, mặc định tắt (`io-threads 1`). Bật lên, Redis dùng thêm luồng để đọc/parse request và ghi reply ra socket, còn chạy lệnh vẫn ở luồng chính. Có ích khi rất nhiều kết nối và CPU luồng chính bị syscall ăn hết. Redis 8 làm lại cơ chế này để tận dụng nhiều core tốt hơn.
- **Persistence không chạy bằng luồng mà bằng tiến trình con**: `BGSAVE` và rewrite AOF gọi `fork()`. Chi tiết ở [phần 2](/posts/redis-persistence-replication-cluster).

Muốn dùng hết nhiều core cho chạy lệnh, cách truyền thống là chạy nhiều instance Redis trên một máy (mỗi instance một shard), hoặc dùng Redis Cluster.

:::til[Redis 7.4 đổi giấy phép, và Valkey ra đời]{level=senior}
Tháng 3/2024, từ bản 7.4 Redis chuyển từ BSD sang giấy phép kép RSALv2/SSPLv1, không còn là open source theo định nghĩa OSI. Linux Foundation cùng AWS, Google và nhiều công ty fork bản 7.2.4 thành **Valkey** (BSD). Redis 8 (2025) thêm lựa chọn AGPLv3. Với người dùng thông thường gần như không đổi gì, nhưng khi chọn dịch vụ managed (ElastiCache, Memorystore) hay đóng gói Redis vào sản phẩm thì giấy phép là câu hỏi thật, và phỏng vấn senior đôi khi hỏi để xem bạn có theo dõi hệ sinh thái không.
:::

## 3. Redis lưu dữ liệu thế nào

### 3.1. Keyspace là một hash table

Mỗi database của Redis (mặc định có 16, đánh số 0–15, Cluster chỉ dùng số 0) có:

- một **dict** chính: key → value,
- một **dict `expires`**: key → thời điểm hết hạn (ms), chỉ chứa key có TTL.

```mermaid
flowchart LR
  DB[redisDb] --> D[dict: key -> redisObject]
  DB --> EX[expires: key -> unix ms]
  D --> O1[redisObject type=hash encoding=listpack]
  D --> O2[redisObject type=string encoding=int]
  EX --> T1[1735689600000]
```

Tra key là O(1) trung bình. Value là một `redisObject` mang **kiểu** (string, list, hash...) và **encoding** (cách lưu bên dưới). Cùng một kiểu có thể có nhiều encoding; Redis tự chuyển khi dữ liệu lớn lên.

Hash table của Redis **rehash dần dần**: khi mở rộng, nó giữ hai bảng song song và mỗi lệnh truy cập chuyển vài bucket sang bảng mới, nên không có một lần resize dừng cả server như khi một `HashMap` Java khổng lồ resize.

### 3.2. Encoding: nhỏ thì nén, lớn thì chuyển

Bảng dưới là những gì `OBJECT ENCODING` trả về trên Redis 7.4; ngưỡng đọc bằng `CONFIG GET` trên image Docker không kèm file cấu hình, nên hãy kiểm tra lại trên instance của bạn vì `redis.conf` hay dịch vụ managed có thể đặt khác:

| Kiểu | Khi nhỏ | Khi lớn | Ngưỡng mặc định (7.4) |
| --- | --- | --- | --- |
| String | `int` (số nguyên), `embstr` (≤ 44 byte) | `raw` | 44 byte |
| List | `listpack` | `quicklist` (danh sách liên kết các listpack) | `list-max-listpack-size -2` (8 KB mỗi node) |
| Hash | `listpack` | `hashtable` | 512 field, value ≤ 64 byte |
| Set | `intset` (toàn số), `listpack` | `hashtable` | 512 số / 128 phần tử |
| Sorted set | `listpack` | `skiplist` + dict | 128 phần tử, value ≤ 64 byte |

**listpack** là một mảng byte liên tục chứa các phần tử nối nhau, không có con trỏ. Tìm một field là quét tuyến tính O(N), nhưng với N nhỏ và dữ liệu nằm gọn trong cache CPU thì nhanh hơn hash table, và tốn ít bộ nhớ hơn nhiều. (Bản trước 7.0 dùng `ziplist`, có lỗi "cascade update" khi sửa một phần tử làm phải sửa dây chuyền các phần tử sau; listpack thay nó.)

Mình đo một hash 512 field (vẫn là listpack) và 513 field (đã chuyển sang hashtable) với cùng nội dung ngắn:

```text
512 field, listpack  -> MEMORY USAGE = 5,168 byte
513 field, hashtable -> MEMORY USAGE = 28,816 byte
```

Thêm **một** field làm bộ nhớ tăng **5,6 lần**. Đây là lý do một mẹo cổ điển vẫn hiệu quả: thay vì 10 triệu key `user:{id}:status`, gom thành các hash nhỏ `user:status:{id / 1000}` mỗi hash ≤ 512 field, tiết kiệm được rất nhiều bộ nhớ (mỗi key top-level tốn thêm overhead của dict entry, `redisObject`, chuỗi key).

:::pitfall[Một field dài hơn 64 byte làm cả hash chuyển sang hashtable]{level=mid}
Ngưỡng listpack có hai điều kiện: số phần tử **và** độ dài mỗi value. Chỉ cần ghi một field có value 65 byte (một mô tả dài, một JSON nhỏ) là cả hash chuyển sang `hashtable` và không bao giờ tự quay lại listpack kể cả khi xoá field đó. Nếu tính dung lượng dựa trên "hash nhỏ thì nén", hãy kiểm tra bằng `OBJECT ENCODING` và `MEMORY USAGE` trên dữ liệu thật, và đừng nhét value dài vào hash dùng để tiết kiệm bộ nhớ.
:::

### 3.3. SDS: chuỗi của Redis

Redis không dùng chuỗi C kết thúc bằng `\0` mà dùng **SDS (Simple Dynamic String)**: một header chứa độ dài đã dùng và dung lượng đã cấp phát, theo sau là các byte.

- **Binary safe**: lưu được byte `0`, nên string chứa được ảnh, protobuf, dữ liệu nén.
- **Lấy độ dài O(1)** (`STRLEN`) thay vì đếm đến `\0`.
- **Không tràn bộ đệm khi nối**: `APPEND` kiểm tra dung lượng và cấp phát thêm trước khi ghi. Cấp phát dư (gấp đôi khi còn nhỏ, thêm 1 MB khi đã lớn) để nối nhiều lần không phải realloc mỗi lần.

`embstr` là tối ưu cho chuỗi ngắn: `redisObject` và SDS nằm trong **một** lần cấp phát liên tục (một cache line), thay vì hai.

### 3.4. Skiplist cho sorted set

Sorted set lớn dùng **hai** cấu trúc cùng lúc: một dict (member → score) để `ZSCORE` O(1), và một **skiplist** sắp theo score để `ZRANGE`, `ZRANK` O(log N).

Skiplist là danh sách liên kết có nhiều tầng "đường cao tốc": tầng dưới cùng chứa mọi phần tử theo thứ tự, mỗi tầng trên chứa một phần ngẫu nhiên của tầng dưới (Redis dùng xác suất 1/4, tối đa 32 tầng). Tìm kiếm đi từ tầng cao nhất, nhảy xa nhất có thể rồi xuống tầng.

```text
tầng 2:  1 ----------------- 9 ----------------- 31
tầng 1:  1 ------ 4 ------- 9 ------ 18 ------- 31
tầng 0:  1 - 2 -- 4 -- 6 -- 9 - 13 - 18 - 25 -- 31
```

Vì sao không dùng cây cân bằng? Skiplist đơn giản hơn để cài và debug, range query chỉ là đi tiếp ở tầng 0, và mỗi liên kết lưu thêm "span" để tính rank O(log N).

:::tradeoff[Skiplist hay cây cân bằng cho dữ liệu có thứ tự]{level=senior}
- **Skiplist**: cài đặt ngắn, insert/delete chỉ sửa con trỏ cục bộ (dễ làm lock-free, Java có `ConcurrentSkipListMap`), range scan tự nhiên. Đổi lại: độ phức tạp là kỳ vọng xác suất chứ không phải bảo đảm cứng, và mỗi node nhiều con trỏ.
- **Cây cân bằng** (red-black, AVL): O(log N) bảo đảm cứng, ít con trỏ hơn, nhưng xoay cây phức tạp, khó làm đồng thời.
- **B-tree**: thắng khi dữ liệu nằm trên đĩa hoặc cần tận dụng cache line tốt (mỗi node nhiều key), là lý do database dùng B+tree cho index.
- Redis chọn skiplist vì đơn giản và vì cần rank theo vị trí; Java chọn red-black tree cho `TreeMap` và skiplist cho bản concurrent.
:::

## 4. Key hết hạn bị xoá như thế nào

### 4.1. Kiểm tra hết hạn

`SET k v EX 60` ghi `k` vào dict chính và ghi `k → now + 60000` vào dict `expires`. Khi một lệnh chạm vào `k`, Redis tra `expires`:

- không có trong `expires`: key không có TTL, đọc bình thường;
- có, và thời điểm hết hạn đã qua: key **đã hết hạn**, xoá rồi trả về như thể không tồn tại (`nil`);
- có, chưa đến hạn: đọc bình thường.

Nhưng nếu không ai đọc `k` nữa thì sao? Nếu chỉ dựa vào lần đọc, key "chết" vẫn chiếm RAM mãi. Vì vậy Redis kết hợp hai cách.

### 4.2. Xoá thụ động (lazy) và xoá chủ động (active)

**Thụ động**: như trên, xoá khi có người chạm vào. Rẻ, nhưng key không ai đọc sẽ không bao giờ bị xoá theo cách này.

**Chủ động**: trong mỗi vòng cron (`hz` mặc định 10 lần/giây), hàm `activeExpireCycle`:

1. Lấy một nhóm key có TTL (mặc định 20 key) từ `expires`.
2. Xoá những key đã hết hạn trong nhóm.
3. Nếu hơn 25% số key lấy ra đã hết hạn, nghĩa là còn nhiều rác, lặp lại bước 1; nếu không, dừng chờ vòng sau.
4. Có giới hạn thời gian (khoảng 25% thời gian CPU mỗi vòng) để không chặn lệnh của client. Ngoài vòng "chậm" này còn có vòng "nhanh" tối đa 1 ms chạy trước mỗi lần quay lại event loop.

Ngưỡng 25% có nghĩa là, ở trạng thái ổn định, tỷ lệ key đã hết hạn nhưng chưa bị xoá còn nằm trong bộ nhớ dao động quanh mức đó. Có thể đẩy mạnh hơn bằng `active-expire-effort` (1–10, mặc định 1), đổi lấy CPU.

Mình thử: ghi 20.000 key với TTL 1 giây, không đọc lại key nào. Sau 3 giây `DBSIZE` từ 20.004 xuống 4, `INFO stats` báo `expired_keys:20000` và `expire_cycle_cpu_milliseconds:11`. Không ai đọc mà vẫn sạch, nhờ vòng chủ động.

:::pitfall[Slide nói "key hết hạn được lưu trong ZSET" và "xoá thụ động là bất đồng bộ": cả hai không đúng với Redis]{level=mid}
Redis lưu thời điểm hết hạn của key trong một **dict** (`expires`), không phải sorted set. Thay đổi thật ở Redis 7.0 là vòng chủ động không còn lấy mẫu thuần ngẫu nhiên mà **duyệt dần các bucket** của `expires` theo con trỏ, nên không bỏ sót vùng nào. Cấu trúc sắp theo thời gian hết hạn (ebuckets) chỉ xuất hiện từ 7.4 cho **TTL của từng field trong hash** (`HEXPIRE`). Còn xoá thụ động mặc định là **đồng bộ** trên luồng chính; chỉ thành bất đồng bộ khi bật `lazyfree-lazy-expire yes` (mặc định `no` ở 7.4). Với value to, bật lazyfree để việc giải phóng bộ nhớ chạy ở luồng nền.
:::

### 4.3. Hết hạn trên replica và khi khởi động lại

- **Replica không tự xoá key hết hạn**. Nó chờ master gửi lệnh `DEL` (master sinh ra `DEL` khi xoá key hết hạn và ghi vào stream replication, AOF). Từ 3.2, khi đọc trên replica một key đã quá hạn, replica trả `nil` dù chưa xoá, nên client không thấy dữ liệu cũ; nhưng bộ nhớ chỉ giải phóng khi master gửi `DEL`.
- **TTL là thời điểm tuyệt đối** (unix ms): master bỏ qua key đã quá hạn khi nạp RDB, và chỉnh đồng hồ hệ thống làm key hết hạn sớm hay muộn tương ứng.

:::pitfall[Hàng loạt key cùng TTL hết hạn cùng lúc làm vòng expire chiếm CPU và latency tăng]{level=mid}
Nạp 1 triệu key lúc 0h với cùng `EX 3600` thì đến 1h tất cả cùng hết hạn. Vòng chủ động thấy hơn 25% mẫu đã hết hạn nên chạy liên tục tới giới hạn thời gian, mỗi `DEL` lại sinh lệnh replication và có thể giải phóng bộ nhớ đồng bộ. Latency tăng đúng lúc cache trống và DB bị dồn tải (cache avalanche). Rải TTL bằng jitter (`3600 + random(0..300)`), bật `lazyfree-lazy-expire`. Xem thêm [bài sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration).
:::

## 5. Khi bộ nhớ đầy

Khi dữ liệu chạm `maxmemory`, Redis làm theo `maxmemory-policy`. Mặc định là `noeviction`: từ chối lệnh ghi với lỗi `OOM command not allowed`, đọc vẫn được. Các nhóm còn lại là random, TTL (bỏ key sắp hết hạn trước), LRU và LFU, mỗi nhóm có bản `allkeys-*` (xét mọi key) và `volatile-*` (chỉ key có TTL). LRU của Redis là **xấp xỉ**: lấy mẫu `maxmemory-samples` (mặc định 5) key rồi bỏ key cũ nhất, không giữ danh sách liên kết toàn cục. LFU dùng bộ đếm logarit 8 bit có suy giảm theo thời gian. Bảng đầy đủ, so sánh với W-TinyLFU của Caffeine, và bẫy `volatile-*` với key không TTL có ở [bài sự cố cache, mục 7](/posts/su-co-cache-avalanche-breakdown-penetration).

:::tradeoff[Chọn maxmemory-policy theo vai trò của instance]{level=mid}
- **Redis thuần cache**: `allkeys-lru` (truy cập theo thời gian gần) hoặc `allkeys-lfu` (có tập key nổi tiếng lâu dài, hay bị quét qua). Mất key chỉ là cache miss.
- **Redis giữ dữ liệu không được mất** (session, khoá, hàng đợi, bộ đếm hạn mức): `noeviction` và giám sát bộ nhớ. Thà lỗi ghi rõ ràng còn hơn âm thầm mất một khoá hay một job.
- **Trộn cả hai trên một instance**: tránh. Nếu buộc phải trộn, dùng `volatile-lru` và đảm bảo **mọi** key cache có TTL còn key dữ liệu thì không. Cách này dễ vỡ vì chỉ cần một đoạn code quên TTL.
- Đặt `maxmemory` thấp hơn RAM máy khoảng 25–40% nếu có persistence, để chừa chỗ cho copy-on-write khi `fork()`.
:::

## Bài tập

### Bài 1: ước lượng bộ nhớ cho 10 triệu cờ trạng thái

Đề: lưu trạng thái online/offline cho 10 triệu user (`user_id` là số liên tục). Cách A: 10 triệu key `online:{id}` giá trị `1`. Cách B: gom thành hash `online:{id / 500}` với field là `id % 500`. Cách C: một bitmap `SETBIT online {id} 1`. So sánh bộ nhớ và thao tác.

Lời giải:

- **A**: mỗi key top-level tốn khoảng 50–70 byte (dict entry, `redisObject`, SDS cho key, giá trị `int` dùng shared object), tổng cỡ 500–700 MB. Đơn giản, có TTL từng key.
- **B**: 20.000 hash, mỗi hash 500 field ngắn vẫn là listpack (dưới ngưỡng 512), mỗi field chỉ vài byte. Tổng cỡ 50–80 MB, giảm gần 10 lần. Mất TTL theo từng user (trừ khi dùng `HEXPIRE` từ 7.4), và hash không được vượt ngưỡng.
- **C**: 10 triệu bit = 1,25 MB. Nhỏ nhất, đếm bằng `BITCOUNT`, nhưng chỉ lưu được đúng 1 bit, không TTL, và `user_id` phải dày đặc (id thưa lớn thì bitmap phình theo id lớn nhất).

Cách kiểm chứng: nạp 100.000 phần tử mỗi cách rồi so `INFO memory` (`used_memory`) trước và sau, nhân lên. Đừng tin số ước lượng mà không đo, vì overhead phụ thuộc phiên bản và allocator (jemalloc).

### Bài 2: chẩn đoán Redis latency nhảy lên mỗi giờ

Đề: p99 của Redis bình thường 1 ms, nhưng đúng mỗi đầu giờ nhảy lên 80 ms trong vài giây. Liệt kê giả thuyết và cách kiểm tra.

Lời giải:

1. **Hàng loạt key hết hạn cùng lúc** (job nạp cache đầu giờ với TTL tròn 1 giờ). Kiểm tra `INFO stats` → `expired_keys` tăng vọt đúng thời điểm; sửa bằng jitter TTL và `lazyfree-lazy-expire yes`.
2. **Snapshot RDB** theo lịch (`save 3600 1`): `fork()` của tiến trình vài chục GB tốn hàng chục ms chặn luồng chính. Kiểm tra `INFO persistence` → `latest_fork_usec`; sửa bằng instance nhỏ hơn, tắt THP (transparent huge pages), hoặc chỉ snapshot trên replica.
3. **Job cron chạy lệnh O(N)** (báo cáo dùng `KEYS`, `SMEMBERS` lớn). Kiểm tra `SLOWLOG GET 20`; sửa bằng `SCAN`.
4. **Rewrite AOF** cũng `fork()`, và `fsync` bị nghẽn disk làm luồng chính chờ. Kiểm tra `aof_rewrite_in_progress`, log "Asynchronous AOF fsync is taking too long".

Bật `LATENCY MONITOR` (`CONFIG SET latency-monitor-threshold 10`) rồi `LATENCY DOCTOR` để Redis tự gom nguyên nhân.

## Câu hỏi phỏng vấn

### Junior

:::interview[Redis là gì và thường dùng vào việc gì?]{level=junior}
Kho key-value nằm trong RAM, value có kiểu (string, list, hash, set, sorted set, stream...) với lệnh chạy trên server. Dùng làm cache, lưu session, bộ đếm và rate limit, bảng xếp hạng, hàng đợi nhẹ, distributed lock. Có persistence và replication nhưng thường không dùng làm kho dữ liệu chính cho dữ liệu quan trọng.
:::

:::interview[Vì sao Redis đơn luồng mà vẫn nhanh?]{level=junior}
Dữ liệu ở RAM nên mỗi lệnh chỉ tốn vài trăm nano giây CPU; nút thắt là mạng và bộ nhớ chứ không phải CPU. Một luồng nghĩa là không có lock, không context switch, mỗi lệnh tự nhiên nguyên tử. I/O multiplexing (`epoll`) cho một luồng phục vụ hàng chục nghìn kết nối. Và cấu trúc dữ liệu được tối ưu (listpack cho tập nhỏ, skiplist, hash table rehash dần).
:::

:::interview[TTL của key hoạt động thế nào? Key hết hạn có bị xoá ngay không?]{level=junior}
Không xoá ngay. Redis ghi thời điểm hết hạn vào dict `expires`. Key bị xoá khi có lệnh chạm vào và thấy đã quá hạn (thụ động), hoặc khi vòng chủ động chạy 10 lần/giây lấy mẫu key có TTL và xoá key hết hạn, lặp lại nếu hơn 25% mẫu đã hết hạn. Người đọc không bao giờ thấy key quá hạn, nhưng bộ nhớ có thể chưa được giải phóng ngay.
:::

### Mid

:::interview[Redis 6 trở lên còn đơn luồng không?]{level=mid}
Thực thi lệnh vẫn đơn luồng. Từ trước bản 6 đã có luồng nền cho đóng file, fsync và giải phóng bộ nhớ (lazyfree). Bản 6 thêm io-threads tuỳ chọn (mặc định tắt) để đọc/parse request và ghi reply ra socket song song. Persistence dùng tiến trình con qua `fork()`, không phải luồng. Muốn dùng nhiều core để chạy lệnh thì chạy nhiều instance hoặc Cluster.
:::

:::interview[Encoding của một hash trong Redis là gì, và vì sao quan trọng?]{level=mid}
Hash nhỏ (mặc định ≤ 512 field ở 7.4 và mỗi value ≤ 64 byte) lưu dạng listpack: mảng byte liên tục, tra tuyến tính nhưng rất gọn. Vượt ngưỡng thì chuyển sang hashtable, bộ nhớ có thể tăng 5–6 lần (đo được 5 KB → 28 KB khi thêm field thứ 513) và không tự quay lại. Biết điều này để gom key nhỏ vào hash tiết kiệm bộ nhớ và tránh nhét value dài vào hash.
:::

:::interview[Vì sao `KEYS *` bị cấm trên production? Thay bằng gì?]{level=mid}
`KEYS` duyệt toàn bộ keyspace O(N) trên luồng chạy lệnh duy nhất, với hàng triệu key có thể chặn Redis hàng giây, mọi client khác timeout. Thay bằng `SCAN` với `MATCH` và `COUNT`: duyệt theo con trỏ từng phần, mỗi lần một ít, chấp nhận có thể thấy trùng hoặc bỏ lỡ key thay đổi trong lúc duyệt. Tốt hơn nữa là thiết kế để không phải tìm key theo pattern (giữ index trong một set).
:::

:::interview[Khi Redis đầy bộ nhớ thì chuyện gì xảy ra?]{level=mid}
Tuỳ `maxmemory-policy`. Mặc định `noeviction`: lệnh ghi bị từ chối với lỗi OOM, đọc vẫn chạy. Với `allkeys-lru/lfu` Redis bỏ key theo LRU/LFU xấp xỉ (lấy mẫu), với `volatile-*` chỉ bỏ key có TTL. Cache nên dùng `allkeys-*`; instance giữ dữ liệu không được mất (khoá, hàng đợi) nên `noeviction` và tách riêng.
:::

### Senior

:::interview[Thiết kế để Redis giữ latency p99 thấp ổn định. Bạn chú ý những gì?]{level=senior}
Không có lệnh O(N) trên tập lớn (dùng SCAN, giới hạn kích thước collection, kiểm soát bằng ACL); không có big key và dùng UNLINK/lazyfree; rải TTL để không hết hạn đồng loạt; instance vừa phải để `fork()` nhanh, tắt THP, chừa RAM cho copy-on-write; AOF `everysec` và disk riêng; pipeline/MGET thay vì nhiều round-trip; client timeout ngắn và pool hợp lý. Theo dõi SLOWLOG, LATENCY DOCTOR, `latest_fork_usec`, `expired_keys`, `evicted_keys`, `mem_fragmentation_ratio`.
:::

:::interview[Tại sao sorted set dùng skiplist thay vì cây cân bằng?]{level=senior}
Skiplist đơn giản hơn để cài và sửa, insert/delete chỉ đổi con trỏ cục bộ, range scan là đi tiếp ở tầng dưới, và thêm "span" ở mỗi liên kết là tính được rank O(log N). Độ phức tạp tương đương cây (kỳ vọng, không bảo đảm cứng). Sorted set dùng kèm một dict để `ZSCORE` O(1). Tập nhỏ (≤ 128 phần tử) dùng listpack cho gọn.
:::

:::interview[Một replica đọc thấy key đã hết hạn chưa? Bộ nhớ trên replica được giải phóng khi nào?]{level=senior}
Từ Redis 3.2, replica kiểm tra thời điểm hết hạn khi đọc và trả `nil` cho key đã quá hạn, nên client không thấy dữ liệu cũ. Nhưng replica không tự xoá; nó chờ master sinh lệnh `DEL` (khi master xoá thụ động hoặc chủ động) qua stream replication. Vì vậy bộ nhớ replica có thể cao hơn master một chút, và nếu đồng hồ giữa các máy lệch nhiều thì kết quả có thể khác nhau.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| in-memory | /ɪn ˈmeməri/ | nằm trong RAM | "Redis is an in-memory store, so the bottleneck is usually the network, not the CPU." |
| event loop | /ɪˈvent luːp/ | vòng lặp xử lý sự kiện | "A single event loop handles tens of thousands of connections." |
| I/O multiplexing | /ˌaɪ ˈəʊ ˈmʌltɪpleksɪŋ/ | một luồng theo dõi nhiều socket | "With epoll, one thread only touches the sockets that are ready." |
| context switch | /ˈkɒntekst swɪtʃ/ | chuyển ngữ cảnh giữa các luồng | "No locks and no context switches between worker threads." |
| atomic | /əˈtɒmɪk/ | nguyên tử, không bị xen ngang | "Every Redis command is atomic because commands run on one thread." |
| encoding | /ɪnˈkəʊdɪŋ/ | cách lưu bên dưới của một kiểu | "A small hash uses the listpack encoding and converts to a hash table past the threshold." |
| incremental rehashing | /ˌɪŋkrəˈmentl riːˈhæʃɪŋ/ | rehash dần dần | "Incremental rehashing avoids a long pause when the dictionary grows." |
| binary safe | /ˈbaɪnəri seɪf/ | lưu được mọi byte | "SDS strings are binary safe, so you can store compressed payloads." |
| skip list | /skɪp lɪst/ | danh sách nhiều tầng | "Sorted sets combine a skip list for ranges with a hash table for lookups." |
| lazy expiration | /ˈleɪzi ˌekspəˈreɪʃn/ | xoá khi bị truy cập | "Lazy expiration alone would leave keys nobody reads." |
| active expiration | /ˈæktɪv ˌekspəˈreɪʃn/ | xoá định kỳ chủ động | "The active expire cycle samples keys with a TTL ten times per second." |
| eviction policy | /ɪˈvɪkʃn ˈpɒləsi/ | chính sách bỏ key khi đầy | "For a pure cache I'd pick allkeys-lru or allkeys-lfu." |
| copy-on-write | /ˈkɒpi ɒn raɪt/ | chép trang bộ nhớ khi bị ghi | "Leave headroom for copy-on-write when the server forks for a snapshot." |
| tail latency | /teɪl ˈleɪtənsi/ | độ trễ ở phân vị cao (p99) | "One slow command shows up as tail latency for every client." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
