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

Phần lớn code Redis trong dự án Java chỉ dùng `opsForValue().set(key, json)`. Nó chạy, nhưng bỏ phí lý do chính để chọn Redis: các cấu trúc dữ liệu có lệnh chạy ngay trên server, nguyên tử, không phải kéo dữ liệu về app rồi ghi ngược lại. Chọn đúng cấu trúc thường là khác biệt giữa một round-trip và năm round-trip, giữa đúng và có race condition.

Bài này đi qua từng kiểu với câu hỏi "dùng khi nào, giới hạn ở đâu", rồi giải trọn một case study: hàng đợi trễ tự huỷ cuốc xe. Nền tảng về encoding và vì sao lệnh O(N) nguy hiểm ở [phần 1](/posts/redis-ben-trong-vi-sao-nhanh); hash tag và Cluster ở [phần 2](/posts/redis-persistence-replication-cluster). Lệnh được chạy thử trên Redis 7.4.

## 1. Câu hỏi mở đầu: hash hay chuỗi JSON?

Một object user `{uid, username, email, age}`. Ba nhu cầu:

- C1: chỉ đọc `username` (hiển thị tên ở header, gọi rất nhiều).
- C2: chỉ cập nhật `age`.
- C3: lấy toàn bộ object.

Hai cách lưu:

```bash
# Cách A: chuỗi JSON
SET user:1 '{"uid":1,"username":"vinh","email":"vinh@example.com","age":33}'

# Cách B: hash
HSET user:1 uid 1 username vinh email vinh@example.com age 33
```

Phân tích từng nhu cầu:

| Nhu cầu | Chuỗi JSON | Hash |
| --- | --- | --- |
| C1 đọc username | `GET` cả chuỗi, parse ở app | `HGET user:1 username`, chỉ gửi vài byte |
| C2 sửa age | `GET`, parse, sửa, `SET` lại: 2 round-trip và **race** | `HSET user:1 age 34`: một lệnh, nguyên tử |
| C3 lấy hết | `GET`: một lệnh, deserialize thẳng thành object | `HGETALL`, map field về object |
| Bộ nhớ (đo) | 136 byte | 112 byte (listpack) |

Điểm quan trọng nhất là C2. Với JSON, hai request cùng sửa hai field khác nhau (một sửa `age`, một sửa `email`) theo kiểu đọc-sửa-ghi sẽ ghi đè lên nhau: request ghi sau thắng, thay đổi của request kia biến mất. Với hash, mỗi `HSET` chỉ chạm field của nó.

:::tradeoff[Lưu object bằng hash hay chuỗi JSON]{level=mid}
- **Hash**: khi hay đọc hoặc sửa **từng field** (C1, C2), khi nhiều writer sửa các field khác nhau, khi cần đếm trên field (`HINCRBY`). Hash nhỏ còn gọn hơn nhờ listpack. Giới hạn: chỉ một tầng, value là chuỗi, không lồng object.
- **Chuỗi JSON**: khi luôn đọc/ghi **cả object** (C3 chiếm đa số), object lồng nhiều tầng, hoặc đó là bản cache của một response đã serialize sẵn. Một lệnh `SET ... EX` vừa ghi vừa đặt TTL nguyên tử.
- **RedisJSON** (module, có sẵn trong Redis Stack và Redis 8): lưu JSON có cấu trúc, `JSON.SET user:1 $.age 34` sửa một đường dẫn, `JSON.GET user:1 $.username`. Được cả hai, đổi lại phụ thuộc module.
- Với ba nhu cầu trên, hash là lựa chọn tốt hơn; nếu C3 chiếm 99% lượt gọi và object có lồng nhau, chọn JSON.
:::

:::pitfall[Cache object bằng JSON rồi sửa một field theo kiểu đọc-sửa-ghi làm mất cập nhật]{level=mid}
`GET` → parse → đổi `age` → `SET` không nguyên tử. Hai instance cùng làm việc này với hai field khác nhau sẽ ghi đè thay đổi của nhau (lost update), và lỗi chỉ xuất hiện khi tải cao. Nếu đó là cache, đừng sửa: **xoá key** sau khi ghi DB để lần đọc sau nạp lại (xem [cache-aside](/posts/cache-aside-va-invalidation)). Nếu Redis là nơi lưu chính, dùng hash với `HSET` từng field, hoặc `WATCH/MULTI/EXEC`, hoặc script Lua để đọc-sửa-ghi chạy nguyên tử trên server.
:::

## 2. String

String là kiểu cơ bản nhất, cài bằng SDS (binary safe, độ dài O(1), không tràn khi nối; xem phần 1). Tối đa 512 MB nhưng nên giữ dưới 10 KB.

Ứng dụng:

- **Cache object hay response** đã serialize (JSON, protobuf, nén).
- **Bộ đếm**: `INCR`, `INCRBY`, `INCRBYFLOAT` nguyên tử. Lượt xem, số lần gọi API, sinh ID tăng dần.
- **Session dùng chung** giữa nhiều instance (Spring Session dùng hash cho session, nhưng ý tưởng giống nhau).
- **Distributed lock**: `SET key token NX PX ttl`. Có rất nhiều bẫy; đọc [bài review lock](/posts/redis-distributed-lock-review) trước khi tự viết.

Một rate limiter cửa sổ cố định (tối đa 100 request mỗi phút mỗi user) là ví dụ hay về bẫy nguyên tử:

```bash
INCR rl:u1:202611181030       # trả 1 ở request đầu tiên của phút
EXPIRE rl:u1:202611181030 60  # app chỉ gọi khi INCR trả 1
```

:::pitfall[`INCR` rồi `EXPIRE` ở hai lệnh riêng có thể tạo key không bao giờ hết hạn]{level=mid}
Nếu app chết (hoặc mất kết nối) giữa `INCR` và `EXPIRE`, key đếm tồn tại mãi không TTL; với rate limiter theo phút thì user bị chặn vĩnh viễn khi chạm 100, còn với key theo ngày thì bộ nhớ rò rỉ dần. Làm nguyên tử: gửi cả hai trong một `MULTI/EXEC` (hoặc pipeline có transaction), hoặc script Lua `local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c`. Từ Redis 7 còn có `EXPIRE key ttl NX` (chỉ đặt khi chưa có TTL), gửi kèm trong cùng transaction là đủ.
:::

## 3. List

List giữ chuỗi theo thứ tự chèn, thêm/bớt ở hai đầu O(1) (`LPUSH`, `RPUSH`, `LPOP`, `RPOP`), đọc theo khoảng `LRANGE`. Bên dưới là quicklist (danh sách liên kết các listpack).

Ứng dụng: danh sách gần đây (10 bài viết mới nhất: `LPUSH` + `LTRIM 0 9`), timeline đơn giản, và **hàng đợi**: producer `LPUSH`, consumer `BRPOP` (chặn chờ đến khi có phần tử).

Giới hạn mà slide liệt kê, nói rõ hơn:

- **Tối đa 2³² − 1 phần tử**: hiếm khi là vấn đề thật; list quá to đã là big key từ lâu trước đó.
- **Không hỗ trợ nhiều nhóm consumer**: một phần tử bị pop là biến mất, chỉ một consumer nhận. Muốn hai dịch vụ (gửi email và cập nhật thống kê) cùng nhận một sự kiện thì phải tự đẩy vào hai list.
- **Không có xác nhận (ack)**: consumer `BRPOP` xong rồi chết là mất message.
- **Thứ tự yếu khi nhiều consumer**: list giữ đúng thứ tự, nhưng ba consumer song song xử lý ba phần tử liên tiếp thì thứ tự **hoàn thành** không còn được đảm bảo.

:::pitfall[`BRPOP` xong rồi crash là mất message vĩnh viễn]{level=mid}
`BRPOP` xoá phần tử khỏi list trước khi app xử lý. Instance bị kill, deploy, OOM giữa lúc đó thì job biến mất, không ai biết. Cách vá kinh điển là **reliable queue**: `BLMOVE queue processing RIGHT LEFT` chuyển nguyên tử phần tử sang list `processing`, xử lý xong mới `LREM processing 1 <job>`, và một job dọn dẹp đẩy lại phần tử nằm trong `processing` quá lâu. Nhưng đó là tự cài lại một nửa message broker. Từ Redis 5, dùng **Stream** thay thế.
:::

**Stream** (Redis 5) là câu trả lời cho các giới hạn trên: log chỉ nối đuôi có ID tăng dần, **consumer group** (mỗi group nhận đủ mọi message, trong group chia nhau), **pending entries list** ghi nhớ message đã giao mà chưa `XACK`, và `XAUTOCLAIM` để consumer khác nhận lại message bị bỏ dở.

```bash
XADD orders * id o1 amount 250000          # producer
XGROUP CREATE orders billing 0             # nhóm "billing"
XREADGROUP GROUP billing c1 COUNT 10 BLOCK 5000 STREAMS orders >
XACK orders billing 1794975683643-0        # xử lý xong mới ack
XPENDING orders billing                    # message đã giao nhưng chưa ack
```

:::tradeoff[List, Stream hay message broker thật]{level=mid}
- **List**: hàng đợi đơn giản, mất vài job khi crash cũng không sao (gửi lại email marketing), một nhóm consumer. Nhẹ nhất.
- **Stream**: cần ack, nhiều nhóm consumer, đọc lại lịch sử gần đây, khối lượng vừa phải và đã có Redis. Giới hạn: dữ liệu nằm trong RAM (phải `XTRIM`/`MAXLEN`), độ bền theo persistence và replication bất đồng bộ của Redis.
- **Kafka, RabbitMQ**: khối lượng lớn, giữ dữ liệu lâu trên disk, cần đảm bảo không mất message đã xác nhận, cần hệ sinh thái (connector, schema registry). Xem [chọn message broker](/posts/message-broker-va-cach-chon).
:::

## 4. Hash

Hash là map field → value trong một key, encoding listpack khi nhỏ và hashtable khi lớn.

Ứng dụng: object hay đọc/sửa theo field (mục 1), bộ đếm theo nhóm (`HINCRBY stats:2026-11-18 api_calls 1`), và **giỏ hàng**. Một giỏ là một hash `cart:{userId}`, field là mã sản phẩm, value là số lượng:

| Thao tác | Lệnh |
| --- | --- |
| Thêm sản phẩm | `HSET cart:{u1} p100 1` |
| Tăng số lượng | `HINCRBY cart:{u1} p100 2` (trả về 3) |
| Số dòng trong giỏ | `HLEN cart:{u1}` |
| Bỏ sản phẩm | `HDEL cart:{u1} p200` |
| Số lượng của một sản phẩm | `HGET cart:{u1} p100` |
| Cả giỏ | `HGETALL cart:{u1}` |

Mọi thao tác là một lệnh nguyên tử, không cần lock dù user bấm "thêm" trên hai tab cùng lúc. Vài điều cần thêm khi làm thật:

- **Đặt TTL cho cả giỏ** (`EXPIRE cart:{u1} 2592000`, 30 ngày) và gia hạn mỗi lần user sửa, để giỏ bị bỏ rơi tự dọn.
- **Không lưu giá trong giỏ**; giá đọc từ catalog khi hiển thị và tính lại khi đặt hàng, nếu không user giữ giá cũ mãi.
- `HINCRBY` với số âm có thể đưa số lượng về 0 hoặc âm; cần script Lua "giảm, nếu ≤ 0 thì xoá field" để giữ bất biến.
- Hash tag `{u1}` để sau này các key khác của cùng user (`checkout:{u1}`) nằm cùng slot nếu cần thao tác chung trên Cluster.

## 5. Set

Set là tập không thứ tự, phần tử duy nhất. Encoding `intset` khi toàn số nguyên nhỏ, `listpack` khi nhỏ, `hashtable` khi lớn.

Ứng dụng:

- **Khử trùng lặp**: `SADD` trả 1 nếu phần tử mới, 0 nếu đã có. Ví dụ: đếm user duy nhất xem bài hôm nay, đánh dấu message đã xử lý.
- **Like**: `SADD likes:post:9 u1`, `SISMEMBER` để biết đã like chưa, `SCARD` để đếm.
- **Phép toán tập hợp**: bạn chung `SINTER followers:a followers:b`, gợi ý `SDIFF`, gộp `SUNION`. Từ 7.0, `SINTERCARD 2 f:a f:b LIMIT 100` chỉ đếm, không trả về cả tập.
- **Chọn ngẫu nhiên**: `SRANDMEMBER`, `SPOP` cho bốc thăm.

Giới hạn: tối đa 2³² − 1 phần tử, và **phép toán tập hợp tốn kém**: `SINTER` là O(N × M) trong trường hợp xấu (N là kích thước tập nhỏ nhất, M là số tập), `SUNION`/`SDIFF` là O(tổng số phần tử). Hai set triệu phần tử là hàng trăm ms chặn luồng chính.

:::pitfall[`SINTER` hai tập follower triệu phần tử chặn Redis cho mọi người]{level=mid}
Tính "bạn chung" cho tài khoản nổi tiếng bằng `SINTER` chạy trên luồng chạy lệnh duy nhất, và kết quả (có thể hàng trăm nghìn phần tử) phải gửi qua mạng. Trong lúc đó mọi `GET` nhỏ khác chờ. Cách xử lý: chỉ đếm bằng `SINTERCARD ... LIMIT`; giới hạn tập đầu vào (chỉ lấy 1.000 người theo dõi gần nhất); chạy trên replica dành riêng cho phân tích; hoặc tính trước và cache kết quả. Với số liệu ước lượng (đếm user duy nhất hàng triệu) dùng HyperLogLog, 12 KB cho mọi kích thước với sai số 0,81%.
:::

## 6. Sorted set (ZSET)

Mỗi phần tử có một **score** (số thực 64 bit), tập được sắp theo score; cùng score thì theo thứ tự từ điển của member. Bên dưới là skiplist + dict (listpack khi nhỏ). Đọc theo khoảng hạng hoặc khoảng score O(log N + M).

Ứng dụng: bảng xếp hạng, top N, hàng đợi ưu tiên, **hàng đợi trễ** (score là thời điểm đến hạn), rate limiter cửa sổ trượt (score là timestamp mỗi request, `ZREMRANGEBYSCORE` bỏ request cũ, `ZCARD` đếm), index phụ theo thời gian.

Bảng xếp hạng:

```bash
ZINCRBY lb:2026-11 50 alice          # cộng điểm
ZREVRANGE lb:2026-11 0 9 WITHSCORES  # top 10
ZREVRANK lb:2026-11 alice            # hạng của tôi (từ 0)
ZSCORE lb:2026-11 alice
```

Mình chạy thử với `alice 1500, bob 1500, carol 1800`: `ZREVRANGE` trả `carol, bob, alice` và `ZREVRANK` của bob là 1, alice là 2. Hai người bằng điểm được xếp theo thứ tự từ điển **ngược** của tên, không phải theo ai đạt trước.

:::pitfall[Bằng điểm thì ZSET xếp theo tên, và ghép timestamp vào score có thể vượt độ chính xác của double]{level=mid}
Muốn "bằng điểm thì ai đạt trước xếp trên", phải mã hoá cả hai vào score, ví dụ `score = điểm × 10^10 + (9_999_999_999 − epochSecond)`. Nhưng score là `double`, chỉ biểu diễn chính xác số nguyên tới 2⁵³ ≈ 9 × 10¹⁵, nên công thức trên chỉ đúng khi điểm dưới khoảng 900.000; vượt quá thì hai người khác nhau có thể bị làm tròn về cùng score. Tính trước giới hạn điểm, dùng đơn vị thời gian thô hơn, hoặc giữ tie-break ở app (lấy dư vài phần tử ở ranh giới rồi sắp lại theo timestamp lưu trong hash).
:::

## 7. Các kiểu ít gặp nhưng đáng biết

| Kiểu | Dùng cho | Ví dụ |
| --- | --- | --- |
| Bitmap | cờ theo ID số liên tục, điểm danh | `SETBIT login:2026-11-18 34 1`, `BITCOUNT` |
| HyperLogLog | đếm phần tử duy nhất xấp xỉ, 12 KB | `PFADD uv:home u1`, `PFCOUNT uv:home` |
| Geo | tìm theo bán kính | `GEOADD`, `GEOSEARCH ... BYRADIUS 2 km` |
| Stream | log/hàng đợi có consumer group và ack | mục 3 |
| Bitfield | nhiều bộ đếm nhỏ trong một chuỗi | `BITFIELD` |

## 8. Case study: tự huỷ cuốc xe sau 10 phút

### 8.1. Bài toán

Ứng dụng gọi xe: khách đặt cuốc, nếu sau 10 phút không tài xế nào nhận, hệ thống tự huỷ và báo khách "hiện chưa có tài xế". Ràng buộc: cao điểm vài nghìn cuốc mỗi phút; huỷ trễ vài giây chấp nhận được; **không được huỷ hai lần** (gửi hai thông báo, hoàn tiền hai lần) và **không được bỏ sót** cuốc nào; dịch vụ chạy nhiều instance.

### 8.2. Các lựa chọn

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Quét DB mỗi giây `WHERE status = 'WAITING' AND created_at < now() - 10 phút` | Đơn giản, nguồn sự thật duy nhất | Tải DB đều đặn, cần index, nhiều instance cùng quét phải khoá (`SKIP LOCKED`) |
| Key Redis TTL 10 phút + keyspace notification khi hết hạn | Không phải quét | Notification là pub/sub **không đảm bảo**: subscriber mất kết nối là mất sự kiện; key hết hạn có thể trễ |
| `@Scheduled`/timer trong bộ nhớ từng instance | Không cần hạ tầng | Mất hết khi restart, không chia việc giữa instance |
| Message broker có delay (RabbitMQ delayed exchange, SQS delay tối đa 15 phút) | Đúng bài, có ack | Thêm hạ tầng; Kafka không có delay sẵn |
| **ZSET**: member là `orderId`, score là thời điểm hết hạn | Nhanh, chia sẻ giữa instance, lấy theo thời gian O(log N) | Phải tự lo claim nguyên tử, crash, idempotency |

### 8.3. Thiết kế bằng ZSET

```bash
ZADD order:pending-timeout 1794976290000 order-o1   # score = now + 10 phút (ms)
ZREM order:pending-timeout order-o1                 # tài xế nhận cuốc: gỡ khỏi hàng đợi
```

Mỗi instance có một worker lặp: lấy các cuốc có score ≤ bây giờ, huỷ chúng. Cách viết đầu tiên ai cũng nghĩ ra là đọc rồi xoá:

```java
List<String> due = redis.zrangeByScore(KEY, "-inf", now, 0, 50); // 1. đọc các cuốc đến hạn
redis.zrem(KEY, due.toArray(String[]::new));                     // 2. xoá
due.forEach(this::cancelOrder);                                  // 3. huỷ
```

Hai bước 1 và 2 tách rời: bốn worker cùng đọc trước khi ai kịp xoá sẽ cùng nhận một danh sách. Mình đo: 2.000 cuốc hết hạn rải trong 1 giây, 4 worker, Jedis 5.2 trên Redis 7.4:

```text
naive  processed=2000 distinct, duplicates=784, left=0
atomic processed=2000 distinct, duplicates=0, left=0
```

**784 cuốc bị huỷ hơn một lần.** Bản `atomic` gộp đọc và xoá vào một script Lua, chạy nguyên tử trên server:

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

Cách khác không cần Lua: sau `ZRANGEBYSCORE`, gọi `ZREM` **từng** member và chỉ xử lý member nào `ZREM` trả 1 (người xoá được là người sở hữu). Đúng, nhưng mỗi cuốc một round-trip. `ZPOPMIN` cũng nguyên tử nhưng lấy cả phần tử chưa đến hạn nếu không kiểm tra score.

:::pitfall[Đọc rồi xoá ZSET ở hai lệnh riêng làm nhiều worker xử lý trùng]{level=mid}
`ZRANGEBYSCORE` rồi `ZREM` không kiểm tra kết quả là kiểu check-then-act: mọi worker đọc trước khi có ai xoá đều nhận cùng phần tử. Thử nghiệm với 4 worker và 2.000 phần tử cho ra 784 phần tử bị xử lý hơn một lần. Phải "claim" nguyên tử: script Lua đọc và xoá trong một lệnh, hoặc chỉ xử lý phần tử mà `ZREM` của chính mình trả 1.
:::

### 8.4. Những gì còn có thể hỏng

1. **Worker crash sau khi claim, trước khi huỷ**: phần tử đã bị xoá khỏi ZSET, cuốc nằm `WAITING` mãi. Vá bằng một trong hai: script claim chuyển phần tử sang ZSET `processing` với score = bây giờ + 60 giây (visibility timeout) thay vì xoá hẳn, xử lý xong mới `ZREM processing`; một job đẩy lại phần tử quá hạn trong `processing`. Hoặc giữ một lần quét DB thưa (mỗi 5 phút) làm lưới an toàn cho cuốc `WAITING` quá 11 phút.
2. **Tài xế nhận cuốc đúng lúc worker huỷ**: `ZREM` của luồng nhận và claim của worker đua nhau. Nguồn sự thật phải là DB, và lệnh huỷ phải có điều kiện: `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`. Số dòng bị ảnh hưởng = 0 nghĩa là tài xế đã nhận trước, bỏ qua. Lệnh nhận cuốc cũng có điều kiện ngược lại. Như vậy handler **idempotent** dù có chạy trùng.
3. **Thông báo gửi hai lần**: gửi thông báo sau khi `UPDATE` thành công (số dòng = 1), tốt nhất qua outbox để không mất khi crash giữa chừng.
4. **Đồng hồ các instance lệch nhau**: worker dùng giờ máy mình để so score. Lệch vài trăm ms chỉ làm huỷ sớm/muộn chút; lệch lớn thì dùng `TIME` của Redis làm mốc chung.
5. **Mất dữ liệu Redis** (failover bất đồng bộ, flush nhầm): lưới an toàn quét DB ở bước 1 cũng cứu trường hợp này. Đây là lý do Redis không nên là nơi duy nhất biết "cuốc nào cần huỷ".
6. **Một ZSET khổng lồ trên Cluster** là một key trên một node. Nếu hàng triệu phần tử, chia thành nhiều key theo bucket (`order:pending-timeout:{0..15}` theo hash của orderId), mỗi worker quét các bucket.

:::tradeoff[Hàng đợi trễ: ZSET trên Redis, quét DB hay broker có delay]{level=senior}
- **Quét DB** (`SELECT ... FOR UPDATE SKIP LOCKED` theo index `(status, expires_at)`): một nguồn sự thật, không mất gì, đủ cho vài nghìn việc mỗi phút. Chọn trước nếu tải cho phép.
- **ZSET**: độ trễ thấp, nhẹ cho DB, chia việc giữa instance tự nhiên. Phải có claim nguyên tử, visibility timeout, handler idempotent, và lưới an toàn quét DB thưa vì Redis có thể mất dữ liệu.
- **Broker có delay** (RabbitMQ delayed message, SQS, Pulsar): có ack và retry sẵn; thêm hạ tầng, và huỷ một message đã lên lịch thường khó (nên handler vẫn phải kiểm tra trạng thái).
- Với bài toán gọi xe, mình chọn ZSET + `UPDATE ... WHERE status = 'WAITING'` + quét DB mỗi 5 phút làm lưới an toàn.
:::

## 9. Thói quen tốt khi dùng Redis

- **Giảm round-trip**: `MGET`/`MSET`, `HMGET`, và **pipeline** (gửi nhiều lệnh không chờ trả lời từng cái). 100 lệnh `GET` tuần tự với RTT 0,5 ms là 50 ms; một pipeline là khoảng 1 ms. Pipeline không nguyên tử; cần nguyên tử thì `MULTI/EXEC` hoặc Lua.
- **Không chạy việc dài trên server**: script Lua lặp lớn, lệnh O(N) trên tập lớn (mục 5, [phần 1](/posts/redis-ben-trong-vi-sao-nhanh)).
- **TTL ngắn cho cache, và rải TTL** bằng jitter để không hết hạn đồng loạt ([sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration)).
- **Chọn đúng cấu trúc** như các mục trên, thay vì nhét mọi thứ vào chuỗi JSON.
- **Hash tag** cho nhóm key cần thao tác chung trên Cluster ([phần 2](/posts/redis-persistence-replication-cluster)).
- **Biết độ phức tạp của lệnh** trước khi dùng; tài liệu Redis ghi rõ cho từng lệnh.
- **Tránh big key**: string trên 10 KB hoặc collection trên 5.000 phần tử đã đáng xem lại; tìm bằng `redis-cli --bigkeys`, `--memkeys`, `MEMORY USAGE`, xoá bằng `UNLINK` thay vì `DEL`. Chi tiết ở [mục big key](/posts/su-co-cache-avalanche-breakdown-penetration).
- **Đặt tên key có cấu trúc**: `service:entity:{id}:field`, ngắn vừa đủ, để dễ tìm và dễ phân quyền bằng ACL theo prefix.

| Lệnh | Độ phức tạp | Ghi chú |
| --- | --- | --- |
| `GET`, `SET`, `HGET`, `SADD`, `SISMEMBER` | O(1) | an toàn |
| `ZADD`, `ZRANK`, `ZREM` | O(log N) | an toàn |
| `ZRANGE ... LIMIT`, `LRANGE` nhỏ | O(log N + M) | M nhỏ thì an toàn |
| `HGETALL`, `SMEMBERS`, `LRANGE 0 -1` | O(N) | chỉ dùng khi biết N nhỏ |
| `SINTER`, `SUNION`, `SORT` | O(N·M) hoặc hơn | cẩn thận trên tập lớn |
| `KEYS`, `FLUSHALL` (đồng bộ) | O(N toàn keyspace) | cấm trên production |

## Bài tập

### Bài 1: bảng xếp hạng tháng có tie-break

Đề: game có bảng xếp hạng theo tháng. Cần top 10, hạng của người chơi hiện tại, và khi bằng điểm thì ai đạt điểm đó trước xếp trên. Điểm tối đa 100.000. Bảng tháng cũ giữ 3 tháng rồi xoá.

Lời giải:

- Key `lb:{2026-11}`, member là `playerId`. Score = `điểm × 10^10 + (9_999_999_999 − epochSecond lúc đạt điểm)`. Với điểm ≤ 100.000, score tối đa khoảng 10¹⁵ + 10¹⁰ < 2⁵³, nên double vẫn chính xác.
- Cộng điểm không dùng được `ZINCRBY` (vì phải cập nhật cả phần timestamp), nên dùng Lua: đọc score cũ, tách điểm (`math.floor(score / 1e10)`), cộng điểm mới, ghép timestamp hiện tại, `ZADD`. Chạy nguyên tử trên server.
- Top 10: `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`, rồi app tách điểm ra để hiển thị. Hạng của tôi: `ZREVRANK` + 1.
- Dọn dẹp: `EXPIREAT lb:{2026-11}` đặt vào cuối tháng thứ 3 sau đó. Nếu một tháng có hàng chục triệu người chơi, key này là big key: cân nhắc chỉ giữ top 10.000 bằng `ZREMRANGEBYRANK lb 0 -10001` định kỳ và lưu điểm đầy đủ ở DB.

### Bài 2: distributed lock cho hai request đặt cùng một ghế

Đề (bài tập về nhà của buổi Redis, diễn giải): hai request cùng lúc đặt ghế A34_S012C trên chuyến FA634; dùng Redis lock để chỉ một request được xử lý, không cần cài DB và logic đặt chỗ.

Lời giải đầy đủ có code Java chạy được (Jedis, `SET NX PX` + mở khoá bằng Lua so token, chạy 200 vòng × 8 request đều chỉ một request đặt được) nằm ở [bài review distributed lock, bài tập 3](/posts/redis-distributed-lock-review). Ý chính: khoá theo đúng tài nguyên (`lock:seat:FA634:A34_S012C`), token ngẫu nhiên, mở khoá có so token, kiểm tra lại trạng thái ghế **sau khi** có khoá, và trong hệ thống thật thì câu lệnh có điều kiện trong DB vẫn là hàng rào cuối cùng.

## Câu hỏi phỏng vấn

### Junior

:::interview[Kể các kiểu dữ liệu chính của Redis và một ứng dụng của mỗi kiểu.]{level=junior}
String: cache JSON, bộ đếm, khoá. List: danh sách gần đây, hàng đợi đơn giản. Hash: object theo field, giỏ hàng. Set: like, khử trùng lặp, bạn chung. Sorted set: bảng xếp hạng, hàng đợi trễ. Ngoài ra có Stream (hàng đợi có ack và consumer group), Bitmap, HyperLogLog, Geo.
:::

:::interview[Làm giỏ hàng bằng Redis thế nào?]{level=junior}
Mỗi giỏ là một hash `cart:{userId}`, field là mã sản phẩm, value là số lượng: `HSET` để thêm, `HINCRBY` để tăng, `HDEL` để bỏ, `HGETALL` để lấy cả giỏ, `HLEN` để đếm dòng. Mỗi thao tác là một lệnh nguyên tử. Đặt TTL cho giỏ bỏ rơi và không lưu giá trong giỏ.
:::

### Mid

:::interview[Lưu một object user bằng hash hay chuỗi JSON?]{level=mid}
Hash nếu hay đọc/sửa từng field hoặc nhiều writer sửa field khác nhau: `HSET` một field là nguyên tử, không có lost update, và hash nhỏ gọn hơn. Chuỗi JSON nếu luôn đọc/ghi cả object, object lồng nhiều tầng, hoặc đó là cache của response đã serialize. Sửa JSON theo kiểu đọc-sửa-ghi phải có Lua hoặc WATCH; RedisJSON là lựa chọn thứ ba.
:::

:::interview[Vì sao dùng List làm hàng đợi có thể mất message, và thay bằng gì?]{level=mid}
`BRPOP` xoá phần tử trước khi consumer xử lý, consumer chết là mất; không có ack, không có nhiều consumer group. Vá bằng `BLMOVE` sang list processing kèm job dọn dẹp, hoặc tốt hơn dùng Stream: consumer group, pending list, `XACK`, `XAUTOCLAIM`. Khối lượng lớn hoặc cần bền thật thì dùng Kafka/RabbitMQ.
:::

:::interview[Làm hàng đợi trễ bằng Redis thế nào cho nhiều worker không xử lý trùng?]{level=mid}
ZSET với score là thời điểm đến hạn. Worker claim nguyên tử: script Lua `ZRANGE BYSCORE ... LIMIT` rồi `ZREM` trong cùng lệnh, hoặc chỉ xử lý phần tử mà `ZREM` của mình trả 1. Đọc rồi xoá ở hai lệnh riêng cho ra xử lý trùng (đo được 784/2.000 với 4 worker). Thêm visibility timeout cho crash, handler idempotent bằng câu lệnh có điều kiện trong DB.
:::

:::interview[Pipeline khác `MULTI/EXEC` thế nào?]{level=mid}
Pipeline là kỹ thuật phía client: gửi nhiều lệnh liền một lượt không chờ từng reply, giảm round-trip, nhưng các lệnh có thể xen với lệnh của client khác. `MULTI/EXEC` là transaction phía server: các lệnh xếp hàng và chạy liền một khối không bị xen, nhưng không rollback nếu một lệnh lỗi khi chạy. Hay dùng kết hợp: gửi `MULTI ... EXEC` trong một pipeline.
:::

### Senior

:::interview[Thiết kế bảng xếp hạng cho 50 triệu người chơi, cần top 100 và hạng của từng người.]{level=senior}
Sorted set cho top là đúng, nhưng một ZSET 50 triệu phần tử là big key (vài GB, một node, fork nặng). Giữ ZSET chỉ cho top N (vài chục nghìn) cắt bớt định kỳ; hạng chính xác của người ngoài top tính từ DB hoặc từ phân phối điểm (đếm theo bucket điểm để ra hạng xấp xỉ, "bạn nằm trong top 12%"). Tie-break mã hoá vào score với giới hạn 2⁵³. Chia theo mùa/khu vực để mỗi key vừa phải.
:::

:::interview[Khi nào không nên dùng Redis cho một bài toán dữ liệu?]{level=senior}
Khi dữ liệu không được mất lệnh ghi đã xác nhận (tiền, tồn kho) vì replication bất đồng bộ; khi dữ liệu không vừa RAM với chi phí hợp lý; khi cần truy vấn linh hoạt, join, transaction nhiều thực thể; khi cần giữ message lâu và đọc lại nhiều lần (Kafka). Redis tốt nhất là lớp tăng tốc hoặc trạng thái tạm, với nguồn sự thật ở chỗ khác.
:::

:::interview[Hàng đợi trễ bằng ZSET: worker crash ngay sau khi claim thì sao?]{level=senior}
Phần tử đã rời ZSET, việc bị bỏ. Thay vì xoá hẳn, script claim chuyển phần tử sang ZSET processing với score là hạn chót xử lý (visibility timeout); xong việc mới xoá; một job trả lại phần tử quá hạn. Handler phải idempotent (câu lệnh có điều kiện theo trạng thái) vì có thể chạy lại. Thêm lưới an toàn quét DB thưa, vì Redis cũng có thể mất dữ liệu khi failover.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| data structure server | /ˈdeɪtə ˈstrʌktʃə ˈsɜːvə/ | server cung cấp cấu trúc dữ liệu | "Redis is really a data structure server, not just a key-value cache." |
| round-trip | /ˈraʊnd trɪp/ | một vòng gửi-nhận qua mạng | "A hash lets us update one field in a single round-trip." |
| lost update | /lɒst ˈʌpdeɪt/ | cập nhật bị ghi đè mất | "Read-modify-write on a JSON blob causes lost updates under concurrency." |
| sorted set | /ˈsɔːtɪd set/ | tập có thứ tự theo score | "We keep the leaderboard in a sorted set keyed by month." |
| tie-break | /ˈtaɪ breɪk/ | quy tắc phân định khi bằng nhau | "We encode the timestamp into the score as a tie-break." |
| delay queue | /dɪˈleɪ kjuː/ | hàng đợi trễ | "A delay queue on a sorted set uses the due time as the score." |
| claim | /kleɪm/ | nhận quyền xử lý | "Workers claim due items atomically with a Lua script." |
| visibility timeout | /ˌvɪzəˈbɪləti ˈtaɪmaʊt/ | thời hạn trước khi việc được giao lại | "If a worker dies, the item reappears after the visibility timeout." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần như một lần | "The cancel handler is idempotent thanks to a conditional update." |
| consumer group | /kənˈsjuːmə ɡruːp/ | nhóm consumer chia nhau message | "Streams give us consumer groups and acknowledgements." |
| acknowledge | /əkˈnɒlɪdʒ/ | xác nhận đã xử lý | "We only acknowledge the message after the order is updated." |
| pipeline | /ˈpaɪplaɪn/ | gửi nhiều lệnh một lượt | "Pipelining cut the latency of the batch from fifty milliseconds to one." |
| cardinality | /ˌkɑːdɪˈnæləti/ | số phần tử khác nhau | "For approximate cardinality we use HyperLogLog." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
