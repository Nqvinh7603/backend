---
title: "Redis: chọn cấu trúc dữ liệu cho bài toán thật"
description: "Hash hay chuỗi JSON cho một object, giỏ hàng bằng hash, hàng đợi bằng list hay stream, set cho like và bạn chung, sorted set cho bảng xếp hạng, và case study hàng đợi trễ tự huỷ cuốc xe bằng ZSET: vì sao cách đọc rồi xoá cho ra 784 lần xử lý trùng trên 2.000 cuốc."
date: 2026-11-18
area: database
level: mid
kind: practice
series: backend-advanced
tags: [redis-data-structures, redis-hash, sorted-set, delay-queue, redis-streams, leaderboard]
---

> Cụm bài **Redis**: [1. Redis bên trong: vì sao nhanh](/posts/redis-ben-trong-vi-sao-nhanh) · [2. Persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster) · **3. Chọn cấu trúc dữ liệu cho bài toán thật**

Phần lớn code Redis trong dự án Java chỉ gọi `opsForValue().set(key, json)`, bỏ phí lý do chính để chọn Redis: cấu trúc dữ liệu có lệnh chạy nguyên tử ngay trên server. Bài này nói mỗi kiểu dùng khi nào, giới hạn ở đâu, và thiết kế hàng đợi trễ tự huỷ cuốc xe (lệnh chạy thử trên Redis 7.4). Encoding và lệnh O(N) ở [phần 1](/posts/redis-ben-trong-vi-sao-nhanh); hash tag và Cluster ở [phần 2](/posts/redis-persistence-replication-cluster).

:::summary
- Chọn đúng cấu trúc = một round-trip thay vì năm, và hết race condition.
- Hash: đọc/sửa từng field bằng một lệnh nguyên tử. Chuỗi JSON: khi luôn đọc/ghi cả object.
- List làm hàng đợi không có ack: `BRPOP` xong rồi crash là mất message. Cần ack thì dùng Stream.
- Set: like, khử trùng, bạn chung (`SINTER` trên tập lớn chặn cả Redis). Sorted set: bảng xếp hạng, hàng đợi trễ.
- Bẫy số 1: đọc rồi ghi/xoá ở hai lệnh riêng. Đo được 784 lần xử lý trùng trên 2.000 cuốc.
- Đánh đổi: Redis nhanh nhưng có thể mất dữ liệu; DB vẫn là nguồn sự thật.

**Hình dung:** Redis là hộp đồ nghề, mỗi kiểu dữ liệu là một dụng cụ. Nhét mọi thứ vào chuỗi JSON là chỉ dùng mỗi cái búa.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  A{"Bài toán là gì?"} -->|"Cache, đếm, lock"| B["String"]
  A -->|"Sửa từng field"| C["Hash"]
  A -->|"Hàng đợi không ack"| D["List"]
  A -->|"Cần ack"| E["Stream"]
  A -->|"Like, khử trùng"| F["Set"]
  A -->|"Xếp hạng, hàng đợi trễ"| G["Sorted set"]
  G --> H["Claim nguyên tử"]
  H --> I["DB vẫn là nguồn sự thật"]
```

::::sheet
### Hash hay chuỗi JSON
Chọn đúng cấu trúc là một round-trip thay vì năm, và hết race. Hay đọc/sửa **từng field** thì dùng **hash**; luôn đọc/ghi cả object thì chuỗi JSON.

| Nhu cầu | Chuỗi JSON | Hash |
| --- | --- | --- |
| Đọc username | `GET` cả chuỗi | `HGET` một field |
| Sửa age | đọc-sửa-ghi, có race | `HSET`, nguyên tử |
| Lấy hết | `GET`, một lệnh | `HGETALL` |

### String, List và Stream
**String** cho cache, bộ đếm, lock. **List** là hàng đợi không ack: `BRPOP` xong rồi crash là mất. Cần ack và nhiều nhóm consumer thì dùng **Stream**.

```bash
INCR rl:u1:202611181030   # bộ đếm rate limit
LPUSH queue job1          # List: không ack
XADD orders * id o1       # Stream
XREADGROUP GROUP billing c1 STREAMS orders >
XACK orders billing <id>  # xử lý xong mới ack
```

### Hash, Set và Sorted set
Mỗi kiểu là một dụng cụ cho một bài toán. Phép toán tập hợp trên tập lớn chặn cả Redis.

- **Hash**: giỏ hàng, `HINCRBY cart:{u1} p100 2`
- **Set**: like, khử trùng; `SINTER` tập lớn chặn luồng chính
- **Sorted set**: bảng xếp hạng, top N, hàng đợi trễ
- Bằng điểm thì ZSET xếp theo tên member

### Tự huỷ cuốc xe sau 10 phút
ZSET với member là `orderId`, score là thời điểm hết hạn. Worker phải **claim nguyên tử**: đọc rồi xoá ở hai lệnh riêng làm 784/2.000 cuốc bị huỷ trùng.

```mermaid
flowchart TD
  A["ZADD: score = now + 10 phút"] --> B["Worker: Lua ZRANGE + ZREM"]
  B --> C["UPDATE ... WHERE status = 'WAITING'"]
  C -->|1 dòng| D["Gửi thông báo qua outbox"]
  C -->|0 dòng| E["Tài xế đã nhận, bỏ qua"]
  F["Quét DB mỗi 5 phút"] -.->|lưới an toàn| C
```

### Thói quen tốt
Ít round-trip, không chạy việc dài trên server, key nào cũng kiểm soát được kích thước và TTL.

| Thói quen | Cách làm |
| --- | --- |
| Giảm round-trip | `MGET`, pipeline |
| Tránh big key | `--bigkeys`, xoá bằng `UNLINK` |
| Rải TTL cache | thêm jitter |
| Lệnh O(N) | cấm `KEYS` trên production |

### Ghi nhớ
- `INCR` rồi `EXPIRE` riêng: key có thể sống mãi.
- Pipeline không nguyên tử; cần thì `MULTI/EXEC` hoặc Lua.
- Redis nhanh nhưng có thể mất dữ liệu.
- DB vẫn là nguồn sự thật.
### Điểm phỏng vấn
- Hash hay chuỗi JSON? → Sửa từng field thì hash, cả object thì JSON.
- List làm hàng đợi thiếu gì? → Không ack, không nhiều nhóm consumer.
- Nhiều worker xử lý trùng ZSET? → Claim nguyên tử bằng Lua hoặc `ZREM` trả 1.
### Lỗi thường gặp
- Cache JSON rồi sửa một field kiểu đọc-sửa-ghi, mất cập nhật.
- `SINTER` hai tập triệu phần tử, mọi `GET` khác phải chờ.
- Để Redis là nơi duy nhất biết cuốc nào cần huỷ.
::::

## 1. Câu hỏi mở đầu: hash hay chuỗi JSON?

**Ý chính:** hay sửa từng field thì hash (mỗi lần sửa là một lệnh nguyên tử); luôn đọc/ghi cả object thì chuỗi JSON.

```bash
# Cách A: chuỗi JSON
SET user:1 '{"uid":1,"username":"vinh","email":"vinh@example.com","age":33}'

# Cách B: hash
HSET user:1 uid 1 username vinh email vinh@example.com age 33
```

| Nhu cầu | Chuỗi JSON | Hash |
| --- | --- | --- |
| C1 đọc `username` | `GET` cả chuỗi, parse ở app | `HGET user:1 username` |
| C2 sửa `age` | `GET`, sửa, `SET`: 2 round-trip và **race** | `HSET user:1 age 34`: nguyên tử |
| C3 lấy hết | `GET`: một lệnh | `HGETALL` |
| Bộ nhớ (đo) | 136 byte | 112 byte (listpack) |

:::tradeoff[Lưu object bằng hash hay chuỗi JSON]{level=mid}
- **Hash**: đọc/sửa **từng field**, nhiều writer sửa field khác nhau, đếm trên field (`HINCRBY`). Chỉ một tầng, không lồng object.
- **Chuỗi JSON**: luôn đọc/ghi **cả object**, object lồng nhiều tầng, cache response đã serialize.
:::

:::pitfall[Cache object bằng JSON rồi sửa một field theo kiểu đọc-sửa-ghi làm mất cập nhật]{level=mid}
`GET` → parse → đổi `age` → `SET`: hai instance sửa `age` và `email` ghi đè nhau. Cache thì **xoá key** sau khi ghi DB ([cache-aside](/posts/cache-aside-va-invalidation)); nơi lưu chính thì `HSET` từng field.
:::

::::deep[Ba nhu cầu của object user, RedisJSON và khi nào chọn JSON]
- Object `{uid, username, email, age}` có ba nhu cầu: C1 chỉ đọc `username` (hiển thị ở header, gọi rất nhiều), C2 chỉ cập nhật `age`, C3 lấy toàn bộ object.
- Hash chỉ gửi vài byte cho C1; C3 bằng JSON deserialize thẳng thành object, còn hash phải map field về object. Với hash, mỗi `HSET` chỉ chạm field của nó.
- C2 quan trọng nhất: giữa hai round-trip của JSON, request khác chen vào và bên ghi sau đè mất thay đổi. Round-trip là một vòng gửi-nhận qua mạng. Nguyên tử nghĩa là chạy trọn vẹn, không ai chen vào giữa.
- Hash nhỏ còn gọn hơn nhờ listpack; value của hash là chuỗi.
- Chuỗi JSON: `SET ... EX` vừa ghi vừa đặt TTL nguyên tử.
- **RedisJSON** (module, có sẵn trong Redis Stack và Redis 8): lưu JSON có cấu trúc, `JSON.SET user:1 $.age 34` sửa một đường dẫn, `JSON.GET user:1 $.username` đọc một đường dẫn. Được cả hai, đổi lại phụ thuộc module.
- Với ba nhu cầu trên, chọn hash; nếu C3 chiếm 99% lượt gọi và object lồng nhau, chọn JSON.
- Lost update chỉ lộ ra khi tải cao. Với cache, xoá key để lần đọc sau nạp lại thay vì sửa; `WATCH/MULTI/EXEC` hoặc script Lua để đọc-sửa-ghi chạy nguyên tử trên server.
::::

## 2. String

**Ý chính:** cache, bộ đếm, session, lock; bẫy hay gặp là `INCR` rồi `EXPIRE` ở hai lệnh riêng.

| Dùng cho | Cách |
| --- | --- |
| Cache object, response | Đã serialize (JSON, protobuf, nén) |
| Bộ đếm | `INCR`, `INCRBY`, `INCRBYFLOAT` nguyên tử |
| Session dùng chung | Giữa nhiều instance |
| Distributed lock | `SET key token NX PX ttl`: đọc [bài review lock](/posts/redis-distributed-lock-review) trước |

Rate limiter cửa sổ cố định, 100 request mỗi phút mỗi user:

```bash
INCR rl:u1:202611181030       # trả 1 ở request đầu tiên của phút
EXPIRE rl:u1:202611181030 60  # app chỉ gọi khi INCR trả 1
```

:::pitfall[`INCR` rồi `EXPIRE` ở hai lệnh riêng có thể tạo key không bao giờ hết hạn]{level=mid}
App chết giữa hai lệnh thì key đếm sống mãi: user bị chặn vĩnh viễn khi chạm 100. Gộp bằng `MULTI/EXEC`, script Lua, hoặc từ Redis 7 `EXPIRE key ttl NX` trong cùng transaction.
:::

::::deep[SDS, giới hạn kích thước và ba cách làm nguyên tử]
- String cài bằng SDS, kiểu chuỗi riêng của Redis: binary safe, độ dài O(1), không tràn khi nối (xem phần 1). Tối đa 512 MB, nên giữ dưới 10 KB.
- Bộ đếm dùng cho lượt xem, số lần gọi API, sinh ID tăng dần. Spring Session dùng hash, ý tưởng giống nhau. Lock có rất nhiều bẫy, đừng tự viết trước khi đọc bài review.
- `INCR`/`EXPIRE` tách rời: app chết **hoặc mất kết nối** giữa hai lệnh; key theo ngày thì rò rỉ bộ nhớ dần. Ba cách làm nguyên tử:
  - Gửi cả hai trong một `MULTI/EXEC` (hoặc pipeline có transaction).
  - Script Lua: `local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c`.
  - Từ Redis 7: `EXPIRE key ttl NX` (chỉ đặt khi chưa có TTL), gửi kèm trong cùng transaction là đủ.
::::

## 3. List

**Ý chính:** list hợp với danh sách gần đây và hàng đợi đơn giản; không có ack và nhiều nhóm consumer thì dùng Stream.

Hai đầu O(1) (`LPUSH`, `RPUSH`, `LPOP`, `RPOP`), đọc khoảng bằng `LRANGE`. `BRPOP` xoá phần tử trước khi xử lý: consumer chết là mất message.

**Stream** (Redis 5) là log nối đuôi có ID tăng dần, thêm consumer group, pending entries list (message chưa `XACK`) và **`XAUTOCLAIM`** để nhận lại message bị bỏ dở.

```bash
XADD orders * id o1 amount 250000          # producer
XGROUP CREATE orders billing 0             # nhóm "billing"
XREADGROUP GROUP billing c1 COUNT 10 BLOCK 5000 STREAMS orders >
XACK orders billing 1794975683643-0        # xử lý xong mới ack
XPENDING orders billing                    # message đã giao nhưng chưa ack
```

:::tradeoff[List, Stream hay message broker thật]{level=mid}
| Chọn | Khi |
| --- | --- |
| List | Hàng đợi đơn giản, một nhóm consumer, mất vài job khi crash không sao |
| Stream | Cần ack, nhiều nhóm consumer, khối lượng vừa, đã có Redis |
| Kafka, RabbitMQ | Khối lượng lớn, giữ lâu trên disk, không được mất ([chọn message broker](/posts/message-broker-va-cach-chon)) |
:::

::::deep[List làm hàng đợi: bốn giới hạn, reliable queue và giới hạn của Stream]
List giữ chuỗi theo thứ tự chèn; bên dưới là quicklist (danh sách liên kết các listpack). Danh sách gần đây: 10 bài viết mới nhất bằng `LPUSH` + `LTRIM 0 9`; timeline đơn giản. Hàng đợi: producer `LPUSH`, consumer `BRPOP` (chặn chờ đến khi có phần tử).

Các giới hạn, nói rõ hơn:

- **Tối đa 2³² − 1 phần tử**: hiếm khi là vấn đề thật; list đã thành big key từ lâu trước đó.
- **Không có nhiều nhóm consumer**: phần tử bị pop là biến mất, chỉ một consumer nhận. Muốn hai dịch vụ (gửi email, cập nhật thống kê) cùng nhận một sự kiện thì phải tự đẩy vào hai list.
- **Không có ack** (xác nhận đã xử lý xong): consumer `BRPOP` xong rồi chết là mất message.
- **Thứ tự yếu khi nhiều consumer**: list giữ đúng thứ tự, nhưng ba consumer chạy song song thì thứ tự **hoàn thành** không còn được đảm bảo.

:::pitfall[`BRPOP` xong rồi crash là mất message vĩnh viễn]{level=mid}
`BRPOP` xoá phần tử khỏi list trước khi app xử lý. Instance bị kill, deploy hay OOM giữa lúc đó thì job biến mất, không ai biết.

Cách vá kinh điển là **reliable queue**: `BLMOVE queue processing RIGHT LEFT` chuyển nguyên tử phần tử sang list `processing`, xử lý xong mới `LREM processing 1 <job>`. Một job dọn dẹp đẩy lại phần tử nằm trong `processing` quá lâu. Nhưng đó là tự cài lại một nửa message broker; từ Redis 5, dùng **Stream** thay thế.
:::

Stream: mỗi consumer group nhận đủ mọi message, các consumer trong group chia nhau; đọc lại được lịch sử gần đây. Giới hạn: dữ liệu nằm trong RAM (phải `XTRIM`/`MAXLEN`), độ bền theo persistence và replication bất đồng bộ của Redis. List là lựa chọn nhẹ nhất (ví dụ gửi lại email marketing). Kafka, RabbitMQ hợp khi không được mất message đã xác nhận và cần hệ sinh thái (connector, schema registry).
::::

## 4. Hash

**Ý chính:** map field → value, mỗi thao tác field nguyên tử: hợp làm giỏ hàng `cart:{userId}`.

| Thao tác | Lệnh |
| --- | --- |
| Thêm sản phẩm | `HSET cart:{u1} p100 1` |
| Tăng số lượng | `HINCRBY cart:{u1} p100 2` (trả về 3) |
| Số dòng trong giỏ | `HLEN cart:{u1}` |
| Bỏ sản phẩm | `HDEL cart:{u1} p200` |
| Số lượng một sản phẩm | `HGET cart:{u1} p100` |
| Cả giỏ | `HGETALL cart:{u1}` |

User bấm "thêm" trên hai tab cùng lúc vẫn đúng, không cần lock.

::::deep[Ứng dụng khác của hash và giỏ hàng khi làm thật: TTL, giá, số lượng âm, hash tag]
- Encoding (cách Redis lưu bên dưới) là listpack khi nhỏ, hashtable khi lớn.
- Ứng dụng: object hay đọc/sửa theo field (mục 1); bộ đếm theo nhóm `HINCRBY stats:2026-11-18 api_calls 1`; giỏ hàng với field là mã sản phẩm, value là số lượng.
- **Đặt TTL cho cả giỏ** (`EXPIRE cart:{u1} 2592000`, 30 ngày) và gia hạn mỗi lần user sửa, để giỏ bị bỏ rơi tự dọn.
- **Không lưu giá trong giỏ**. Giá đọc từ catalog khi hiển thị và tính lại khi đặt hàng, nếu không user giữ giá cũ mãi.
- `HINCRBY` với số âm có thể đưa số lượng về 0 hoặc âm. Cần script Lua "giảm, nếu ≤ 0 thì xoá field" để giữ bất biến.
- Hash tag `{u1}` để các key khác của cùng user (`checkout:{u1}`) nằm cùng slot, nếu sau này cần thao tác chung trên Cluster.
::::

## 5. Set

**Ý chính:** tập không thứ tự, phần tử duy nhất: like, khử trùng, phép toán tập hợp; tập lớn thì chặn luồng chính.

| Bài toán | Lệnh |
| --- | --- |
| Khử trùng lặp | `SADD` trả 1 nếu mới, 0 nếu đã có |
| Like | `SADD likes:post:9 u1`, `SISMEMBER`, `SCARD` |
| Bạn chung | `SINTER followers:a followers:b`; chỉ đếm: `SINTERCARD 2 f:a f:b LIMIT 100` (7.0) |
| Bốc thăm | `SRANDMEMBER`, `SPOP` |

:::pitfall[`SINTER` hai tập follower triệu phần tử chặn Redis cho mọi người]{level=mid}
Hai set triệu phần tử là hàng trăm ms chặn luồng chính. Chỉ đếm (`SINTERCARD ... LIMIT`), giới hạn đầu vào, hoặc tính trước và cache.
:::

::::deep[Encoding, độ phức tạp và cách tránh SINTER chặn Redis]
- Encoding là `intset` khi toàn số nguyên nhỏ, `listpack` khi nhỏ, `hashtable` khi lớn.
- Khử trùng: đếm user duy nhất xem bài hôm nay, đánh dấu message đã xử lý. Gợi ý bạn bè `SDIFF`, gộp `SUNION`.
- Giới hạn: tối đa 2³² − 1 phần tử. `SINTER` xấu nhất là O(N × M) (N: kích thước tập nhỏ nhất, M: số tập); `SUNION`/`SDIFF` là O(tổng số phần tử).
- `SINTER` tính "bạn chung" cho tài khoản nổi tiếng chạy trên luồng chạy lệnh duy nhất, và kết quả (có thể hàng trăm nghìn phần tử) còn phải gửi qua mạng.
- Giới hạn tập đầu vào: chỉ lấy 1.000 người theo dõi gần nhất. Replica dành riêng cho phân tích.
- Số liệu ước lượng (đếm hàng triệu user duy nhất): HyperLogLog, 12 KB cho mọi kích thước, sai số 0,81%.
::::

## 6. Sorted set (ZSET)

**Ý chính:** mỗi phần tử có score và tập luôn sắp theo score, nên top N hay "mọi thứ đến hạn trước bây giờ" rất rẻ.

```bash
ZINCRBY lb:2026-11 50 alice          # cộng điểm
ZREVRANGE lb:2026-11 0 9 WITHSCORES  # top 10
ZREVRANK lb:2026-11 alice            # hạng của tôi (từ 0)
ZSCORE lb:2026-11 alice
```

Cùng score thì xếp theo thứ tự từ điển của member, không theo ai đạt trước. Muốn tie-break theo thời gian thì ghép timestamp vào score, và giữ score dưới 2⁵³.

::::deep[Cấu trúc bên dưới, ứng dụng, tie-break khi bằng điểm và giới hạn 2⁵³ của double]
- Score là số thực 64 bit. Bên dưới là skiplist + dict (listpack khi nhỏ); skiplist là danh sách liên kết nhiều tầng, cho tìm kiếm O(log N). Đọc theo khoảng hạng hoặc khoảng score là O(log N + M).
- Ứng dụng: bảng xếp hạng, top N, hàng đợi ưu tiên; **hàng đợi trễ** (score là thời điểm đến hạn, mục 8); rate limiter cửa sổ trượt (score là timestamp mỗi request, `ZREMRANGEBYSCORE` bỏ request cũ, `ZCARD` đếm); index phụ theo thời gian.
- Tie-break là quy tắc phân định khi bằng nhau.

Chạy thử với `alice 1500, bob 1500, carol 1800`: `ZREVRANGE` trả `carol, bob, alice`; `ZREVRANK` của bob là 1, alice là 2. Hai người bằng điểm được xếp theo thứ tự từ điển **ngược** của tên.

:::pitfall[Bằng điểm thì ZSET xếp theo tên, và ghép timestamp vào score có thể vượt độ chính xác của double]{level=mid}
Muốn "bằng điểm thì ai đạt trước xếp trên", phải mã hoá cả hai vào score, ví dụ `score = điểm × 10^10 + (9_999_999_999 − epochSecond)`.

Nhưng score là `double`, chỉ biểu diễn chính xác số nguyên tới 2⁵³ ≈ 9 × 10¹⁵. Công thức trên chỉ đúng khi điểm dưới khoảng 900.000; vượt quá thì hai người khác nhau có thể bị làm tròn về cùng score.

Cách xử lý: tính trước giới hạn điểm, dùng đơn vị thời gian thô hơn, hoặc giữ tie-break ở app (lấy dư vài phần tử ở ranh giới rồi sắp lại theo timestamp lưu trong hash).
:::
::::

## 7. Các kiểu ít gặp nhưng đáng biết

**Ý chính:** ngoài năm kiểu chính (và Stream ở mục 3), biết tên và bài toán là đủ.

| Kiểu | Dùng cho |
| --- | --- |
| Bitmap | Cờ theo ID số liên tục, điểm danh |
| HyperLogLog | Đếm duy nhất xấp xỉ, 12 KB |
| Geo | Tìm theo bán kính |
| Bitfield | Nhiều bộ đếm nhỏ trong một chuỗi |

::::deep[Lệnh ví dụ cho từng kiểu]
| Kiểu | Dùng cho | Ví dụ |
| --- | --- | --- |
| Bitmap | cờ theo ID số liên tục, điểm danh | `SETBIT login:2026-11-18 34 1`, `BITCOUNT` |
| HyperLogLog | đếm phần tử duy nhất xấp xỉ, 12 KB | `PFADD uv:home u1`, `PFCOUNT uv:home` |
| Geo | tìm theo bán kính | `GEOADD`, `GEOSEARCH ... BYRADIUS 2 km` |
| Stream | log/hàng đợi có consumer group và ack | mục 3 |
| Bitfield | nhiều bộ đếm nhỏ trong một chuỗi | `BITFIELD` |
::::

## 8. Case study: tự huỷ cuốc xe sau 10 phút

**Ý chính:** ZSET với member `orderId`, score là thời điểm hết hạn; worker phải claim nguyên tử, và lệnh huỷ trong DB phải có điều kiện.

### 8.1. Bài toán

10 phút không ai nhận thì tự huỷ; vài nghìn cuốc mỗi phút, nhiều instance, **không huỷ hai lần**, **không bỏ sót**.

### 8.2. Các lựa chọn

Chọn ZSET: nhanh, chia sẻ giữa instance; nếu tải cho phép, quét DB đơn giản hơn và nên xét trước.

::::deep[Ràng buộc chi tiết, bảng so sánh 5 cách làm hàng đợi trễ và lựa chọn cuối cùng]
Khách đặt cuốc; sau 10 phút không tài xế nào nhận thì hệ thống tự huỷ và báo "hiện chưa có tài xế". Huỷ trễ vài giây chấp nhận được. Huỷ hai lần nghĩa là gửi hai thông báo, hoàn tiền hai lần. ZSET đổi lại phải tự lo claim nguyên tử (nhận quyền xử lý), crash và idempotency (chạy nhiều lần vẫn như một lần).

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Quét DB mỗi giây `WHERE status = 'WAITING' AND created_at < now() - 10 phút` | Đơn giản, nguồn sự thật duy nhất | Tải DB đều đặn, cần index, nhiều instance cùng quét phải khoá (`SKIP LOCKED`) |
| Key Redis TTL 10 phút + keyspace notification khi hết hạn | Không phải quét | Notification là pub/sub **không đảm bảo**: subscriber mất kết nối là mất sự kiện; key hết hạn có thể trễ |
| `@Scheduled`/timer trong bộ nhớ từng instance | Không cần hạ tầng | Mất hết khi restart, không chia việc giữa instance |
| Message broker có delay (RabbitMQ delayed exchange, SQS delay tối đa 15 phút) | Đúng bài, có ack | Thêm hạ tầng; Kafka không có delay sẵn |
| **ZSET**: member là `orderId`, score là thời điểm hết hạn | Nhanh, chia sẻ giữa instance, lấy theo thời gian O(log N) | Phải tự lo claim nguyên tử, crash, idempotency |

:::tradeoff[Hàng đợi trễ: ZSET trên Redis, quét DB hay broker có delay]{level=senior}
- **Quét DB** (`SELECT ... FOR UPDATE SKIP LOCKED` theo index `(status, expires_at)`): một nguồn sự thật, không mất gì, đủ cho vài nghìn việc mỗi phút. Chọn trước nếu tải cho phép.
- **ZSET**: độ trễ thấp, nhẹ cho DB, chia việc giữa instance tự nhiên. Phải có claim nguyên tử, visibility timeout, handler idempotent, và lưới an toàn quét DB thưa vì Redis có thể mất dữ liệu.
- **Broker có delay** (RabbitMQ delayed message, SQS, Pulsar): có ack và retry sẵn; thêm hạ tầng, và huỷ một message đã lên lịch thường khó (nên handler vẫn phải kiểm tra trạng thái).
- Với bài toán gọi xe, mình chọn ZSET + `UPDATE ... WHERE status = 'WAITING'` + quét DB mỗi 5 phút làm lưới an toàn.
:::
::::

### 8.3. Thiết kế bằng ZSET

```bash
ZADD order:pending-timeout 1794976290000 order-o1   # score = now + 10 phút (ms)
ZREM order:pending-timeout order-o1                 # tài xế nhận cuốc: gỡ khỏi hàng đợi
```

Worker lấy cuốc có score ≤ bây giờ rồi huỷ. Cách viết đầu tiên ai cũng nghĩ ra:

```java
List<String> due = redis.zrangeByScore(KEY, "-inf", now, 0, 50); // 1. đọc các cuốc đến hạn
redis.zrem(KEY, due.toArray(String[]::new));                     // 2. xoá
due.forEach(this::cancelOrder);                                  // 3. huỷ
```

Bốn worker cùng đọc trước khi ai kịp xoá sẽ nhận cùng danh sách. Đo 2.000 cuốc hết hạn rải trong 1 giây, 4 worker, Jedis 5.2 trên Redis 7.4:

```text
naive  processed=2000 distinct, duplicates=784, left=0
atomic processed=2000 distinct, duplicates=0, left=0
```

**784 cuốc bị huỷ hơn một lần.** Bản `atomic` gộp đọc và xoá vào một script Lua:

```java
static final String CLAIM = """
    local due = redis.call('ZRANGE', KEYS[1], '-inf', ARGV[1], 'BYSCORE', 'LIMIT', 0, ARGV[2])
    if #due > 0 then redis.call('ZREM', KEYS[1], unpack(due)) end
    return due
    """;

@SuppressWarnings("unchecked")
List<String> claimDue(long nowMs, int batch) {
    return (List<String>) redis.eval(CLAIM, List.of(KEY), List.of(String.valueOf(nowMs), String.valueOf(batch)));
}
```

:::pitfall[Đọc rồi xoá ZSET ở hai lệnh riêng làm nhiều worker xử lý trùng]{level=mid}
Claim nguyên tử bằng Lua, hoặc chỉ xử lý phần tử mà `ZREM` của chính mình trả 1.
:::

::::deep[Hai cách claim không cần Lua]
- Sau `ZRANGEBYSCORE`, gọi `ZREM` **từng** member, chỉ xử lý member nào `ZREM` trả 1 (ai xoá được thì người đó sở hữu). Đúng, nhưng mỗi cuốc một round-trip.
- `ZPOPMIN` cũng nguyên tử, nhưng lấy cả phần tử chưa đến hạn nếu không kiểm tra score.
- `ZRANGEBYSCORE` rồi `ZREM` không kiểm tra kết quả là check-then-act: kiểm tra rồi mới làm, ở hai bước rời nhau. Thử với 4 worker và 2.000 phần tử: 784 phần tử bị xử lý hơn một lần.
::::

### 8.4. Những gì còn có thể hỏng

| Lỗ hổng | Cách vá |
| --- | --- |
| 1. Crash sau claim: cuốc nằm `WAITING` mãi | Visibility timeout: chuyển sang ZSET `processing` (score = bây giờ + 60 giây); hoặc quét DB mỗi 5 phút tìm cuốc `WAITING` quá 11 phút |
| 2. Tài xế nhận đúng lúc worker huỷ | DB là nguồn sự thật: `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`; 0 dòng thì bỏ qua |

::::deep[Chi tiết hai lỗ hổng và bốn chỗ hỏng còn lại: thông báo trùng, lệch đồng hồ, mất dữ liệu Redis, ZSET khổng lồ]
Claim nguyên tử mới chặn được xử lý trùng. Với lỗ hổng 1, phần tử đã rời ZSET; claim chuyển sang `processing` thay vì xoá hẳn, xong việc mới `ZREM processing`, một job đẩy lại phần tử quá hạn. Với lỗ hổng 2, `ZREM` của luồng nhận và claim của worker đua nhau; 0 dòng bị ảnh hưởng nghĩa là tài xế đã nhận trước. Lệnh nhận cuốc có điều kiện ngược lại, nên handler **idempotent** dù chạy trùng.

3. **Thông báo gửi hai lần**: chỉ gửi sau khi `UPDATE` thành công (số dòng = 1), tốt nhất qua outbox để không mất khi crash giữa chừng.
4. **Đồng hồ các instance lệch nhau**: worker dùng giờ máy mình để so score. Lệch vài trăm ms chỉ làm huỷ sớm/muộn chút; lệch lớn thì dùng `TIME` của Redis làm mốc chung.
5. **Mất dữ liệu Redis** (failover bất đồng bộ, flush nhầm): lưới an toàn quét DB ở bước 1 cũng cứu trường hợp này. Đây là lý do Redis không nên là nơi duy nhất biết "cuốc nào cần huỷ".
6. **Một ZSET khổng lồ trên Cluster** là một key trên một node. Nếu hàng triệu phần tử, chia thành nhiều key theo bucket (`order:pending-timeout:{0..15}` theo hash của orderId), mỗi worker quét các bucket.

Khi timer bị đặt lại liên tục (1 triệu thiết bị gửi heartbeat, ~333K lần mỗi giây), mỗi lần là một round trip tới Redis.
::::

## 9. Thói quen tốt khi dùng Redis

**Ý chính:** ít round-trip, không chạy việc dài trên server, key nào cũng có kích thước và TTL được kiểm soát.

| Thói quen | Cách làm |
| --- | --- |
| Giảm round-trip | `MGET`/`MSET`, `HMGET`, **pipeline**: 100 `GET` tuần tự với RTT 0,5 ms là 50 ms, pipeline khoảng 1 ms |
| Không chạy việc dài | Lua lặp lớn, lệnh O(N) ([phần 1](/posts/redis-ben-trong-vi-sao-nhanh)) |
| TTL cache | Ngắn, rải bằng jitter ([sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration)) |
| Tránh big key | String > 10 KB, collection > 5.000 phần tử; xoá bằng `UNLINK` |
| Biết giới hạn node | ~50K SET/giây, 80K GET/giây không pipeline; ≤ 32 GB mỗi instance |

::::deep[Chi tiết thói quen và bảng độ phức tạp của các lệnh hay dùng]
- Lệnh O(N) trên tập lớn: xem mục 5.
- Pipeline là gửi nhiều lệnh, không chờ trả lời từng cái. Pipeline không nguyên tử; cần nguyên tử thì `MULTI/EXEC` hoặc Lua.
- Tìm big key bằng `redis-cli --bigkeys`, `--memkeys`, `MEMORY USAGE`; xoá bằng `UNLINK` thay vì `DEL` ([mục big key](/posts/su-co-cache-avalanche-breakdown-penetration)).
- Con số giới hạn node và case study bộ đếm 1 triệu QPS ở [Cache nhiều tầng và bộ đếm quy mô lớn](/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon).
- **Chọn đúng cấu trúc** thay vì nhét mọi thứ vào chuỗi JSON.
- **Hash tag** cho nhóm key cần thao tác chung trên Cluster ([phần 2](/posts/redis-persistence-replication-cluster)).
- **Biết độ phức tạp của lệnh** trước khi dùng; tài liệu Redis ghi rõ cho từng lệnh.
- **Đặt tên key có cấu trúc**: `service:entity:{id}:field`, ngắn vừa đủ, dễ tìm và dễ phân quyền bằng ACL theo prefix.

| Lệnh | Độ phức tạp | Ghi chú |
| --- | --- | --- |
| `GET`, `SET`, `HGET`, `SADD`, `SISMEMBER` | O(1) | an toàn |
| `ZADD`, `ZRANK`, `ZREM` | O(log N) | an toàn |
| `ZRANGE ... LIMIT`, `LRANGE` nhỏ | O(log N + M) | M nhỏ thì an toàn |
| `HGETALL`, `SMEMBERS`, `LRANGE 0 -1` | O(N) | chỉ dùng khi biết N nhỏ |
| `SINTER`, `SUNION`, `SORT` | O(N·M) hoặc hơn | cẩn thận trên tập lớn |
| `KEYS`, `FLUSHALL` (đồng bộ) | O(N toàn keyspace) | cấm trên production |
::::

## Bài tập

### Bài 1: bảng xếp hạng tháng có tie-break

**Đề:** game có bảng xếp hạng theo tháng. Cần top 10, hạng của người chơi hiện tại, và khi bằng điểm thì ai đạt điểm đó trước xếp trên. Điểm tối đa 100.000. Bảng tháng cũ giữ 3 tháng rồi xoá.

::::deep[Lời giải Bài 1: score ghép điểm và timestamp, cộng điểm bằng Lua]
- Key `lb:{2026-11}`, member là `playerId`. Score = `điểm × 10^10 + (9_999_999_999 − epochSecond lúc đạt điểm)`. Với điểm ≤ 100.000, score tối đa khoảng 10¹⁵ + 10¹⁰ < 2⁵³, nên double vẫn chính xác.
- Cộng điểm không dùng được `ZINCRBY` (vì phải cập nhật cả phần timestamp), nên dùng Lua: đọc score cũ, tách điểm (`math.floor(score / 1e10)`), cộng điểm mới, ghép timestamp hiện tại, `ZADD`. Chạy nguyên tử trên server.
- Top 10: `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`, rồi app tách điểm ra để hiển thị. Hạng của tôi: `ZREVRANK` + 1.
- Dọn dẹp: `EXPIREAT lb:{2026-11}` đặt vào cuối tháng thứ 3 sau đó. Nếu một tháng có hàng chục triệu người chơi, key này là big key: cân nhắc chỉ giữ top 10.000 bằng `ZREMRANGEBYRANK lb 0 -10001` định kỳ và lưu điểm đầy đủ ở DB.
::::

### Bài 2: distributed lock cho hai request đặt cùng một ghế

**Đề:** hai request cùng lúc đặt ghế A34_S012C trên chuyến FA634; dùng Redis lock để chỉ một request được xử lý, không cần cài DB và logic đặt chỗ.

Lời giải đầy đủ có code Java chạy được nằm ở [bài review distributed lock, bài tập 3](/posts/redis-distributed-lock-review).

::::deep[Lời giải Bài 2: các điểm chính]
Code dùng Jedis, `SET NX PX` + mở khoá bằng Lua so token; chạy 200 vòng × 8 request đều chỉ một request đặt được.

- Khoá theo đúng tài nguyên: `lock:seat:FA634:A34_S012C`.
- Token ngẫu nhiên, mở khoá có so token.
- Kiểm tra lại trạng thái ghế **sau khi** có khoá.
- Trong hệ thống thật, câu lệnh có điều kiện trong DB vẫn là hàng rào cuối cùng.
::::

## Ghi nhớ

- [ ] Sửa từng field bằng `HSET`, không đọc-sửa-ghi chuỗi JSON.
- [ ] Gộp `INCR` và `EXPIRE` thành một thao tác nguyên tử.
- [ ] Biết khi nào List đủ, khi nào cần Stream hoặc broker thật.
- [ ] Claim nguyên tử cho hàng đợi trễ bằng ZSET (784/2.000 nếu không).
- [ ] Vá hai lỗ hổng sau claim: crash sau claim, đua với tài xế.
- [ ] Biết lệnh nào O(N) trở lên và vì sao nó chặn mọi client.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| round-trip | /ˈraʊnd trɪp/ | một vòng gửi-nhận qua mạng | "A hash lets us update one field in a single round-trip." |
| lost update | /lɒst ˈʌpdeɪt/ | cập nhật bị ghi đè mất | "Read-modify-write on a JSON blob causes lost updates under concurrency." |
| tie-break | /ˈtaɪ breɪk/ | quy tắc phân định khi bằng nhau | "We encode the timestamp into the score as a tie-break." |
| claim | /kleɪm/ | nhận quyền xử lý | "Workers claim due items atomically with a Lua script." |
| visibility timeout | /ˌvɪzəˈbɪləti ˈtaɪmaʊt/ | thời hạn trước khi việc được giao lại | "If a worker dies, the item reappears after the visibility timeout." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần như một lần | "The cancel handler is idempotent thanks to a conditional update." |
| consumer group | /kənˈsjuːmə ɡruːp/ | nhóm consumer chia nhau message | "Streams give us consumer groups and acknowledgements." |
| pipeline | /ˈpaɪplaɪn/ | gửi nhiều lệnh một lượt | "Pipelining cut the latency of the batch from fifty milliseconds to one." |
