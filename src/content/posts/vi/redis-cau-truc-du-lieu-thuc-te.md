---
title: "Redis: chọn cấu trúc dữ liệu cho bài toán thật"
description: "Hash hay chuỗi JSON cho một object, giỏ hàng bằng hash, hàng đợi bằng list hay stream, set cho like và bạn chung, sorted set cho bảng xếp hạng, và case study hàng đợi trễ tự huỷ cuốc xe bằng ZSET: vì sao cách đọc rồi xoá cho ra 784 lần xử lý trùng trên 2.000 cuốc."
date: 2026-11-18
area: database
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [redis-data-structures, redis-hash, sorted-set, delay-queue, redis-streams, leaderboard]
---

> Cụm bài **Redis**: [1. Redis bên trong: vì sao nhanh](/posts/redis-ben-trong-vi-sao-nhanh) · [2. Persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster) · **3. Chọn cấu trúc dữ liệu cho bài toán thật**

:::summary
```mermaid
flowchart TD
  A{"Bài toán là gì?"} -->|"Cache, đếm, lock"| B["String"]
  A -->|"Sửa từng field"| C["Hash"]
  A -->|"Hàng đợi không ack"| D["List"]
  A -->|"Cần ack"| E["Stream"]
  A -->|"Like, khử trùng"| F["Set"]
  A -->|"Xếp hạng, hàng đợi trễ"| G["Sorted set"]
```

- Chọn đúng cấu trúc = một round-trip thay vì năm, và hết race condition.
- Hash: đọc/sửa từng field bằng một lệnh nguyên tử. Chuỗi JSON: khi luôn đọc/ghi cả object.
- List làm hàng đợi không có ack: `BRPOP` xong rồi crash là mất message. Cần ack thì dùng Stream.
- Bẫy số 1: đọc rồi ghi/xoá ở hai lệnh riêng. Đo được 784 lần xử lý trùng trên 2.000 cuốc.
- Redis nhanh nhưng có thể mất dữ liệu; DB vẫn là nguồn sự thật.

**Đọc tiếp nếu:** code Redis của bạn chỉ có `opsForValue().set(key, json)`.
:::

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

## 1. Vấn đề

Cuốc xe không ai nhận sau 10 phút thì tự huỷ. Bốn worker cùng `ZRANGEBYSCORE` lấy cuốc đến hạn rồi mới `ZREM`: với 2.000 cuốc hết hạn trong 1 giây, **784 cuốc bị huỷ hơn một lần**, khách nhận hai thông báo và hai lần hoàn tiền.

## 2. Ý chính

Redis như hộp đồ nghề: mỗi kiểu dữ liệu có **lệnh chạy nguyên tử trên server**. Nhét mọi thứ vào chuỗi JSON là chỉ dùng mỗi cái búa: `GET` → sửa → `SET` thì hai instance sửa hai field khác nhau ghi đè nhau.

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **String** | cache đã serialize, bộ đếm `INCR`, lock `SET NX PX` | cần sửa từng field của object |
| **Hash** | object sửa theo field, giỏ hàng `HINCRBY cart:{u1} p100 2` | object lồng nhiều tầng, luôn đọc cả object |
| **List** | danh sách gần đây (`LPUSH` + `LTRIM`), hàng đợi mất vài job không sao | cần ack, nhiều nhóm consumer |
| **Stream** | cần ack (`XACK`), consumer group, nhận lại việc bỏ dở (`XAUTOCLAIM`) | khối lượng lớn, giữ lâu trên disk: Kafka, RabbitMQ |
| **Set** | like, khử trùng (`SADD` trả 0 nếu đã có), bạn chung | `SINTER` hai tập triệu phần tử: chặn cả Redis |
| **Sorted set** | bảng xếp hạng, top N, hàng đợi trễ (score = thời điểm đến hạn) | cần thứ tự khi bằng điểm mà không ghép vào score |

### 2.1 Bẫy hai lệnh rời nhau

Mọi "đọc rồi ghi" hay "ghi rồi đặt TTL" ở hai lệnh riêng đều có khe hở:

- `INCR` rồi `EXPIRE`: app chết giữa hai lệnh thì key đếm sống mãi, user bị chặn vĩnh viễn. Gộp bằng `MULTI/EXEC`, Lua, hoặc `EXPIRE key ttl NX` (Redis 7) trong cùng transaction.
- `BRPOP` xoá phần tử trước khi xử lý: consumer chết là mất job. Reliable queue dùng `BLMOVE queue processing`, xong mới `LREM`.
- `ZRANGEBYSCORE` rồi `ZREM`: nhiều worker nhận cùng danh sách. Claim nguyên tử bằng Lua.

## 3. Trong Java

```java
static final String CLAIM = """
    local due = redis.call('ZRANGE', KEYS[1], '-inf', ARGV[1], 'BYSCORE', 'LIMIT', 0, ARGV[2])
    if #due > 0 then redis.call('ZREM', KEYS[1], unpack(due)) end
    return due
    """;                                                  // đọc và xoá trong MỘT lệnh nguyên tử

@SuppressWarnings("unchecked")
List<String> claimDue(long nowMs, int batch) {
    return (List<String>) redis.eval(CLAIM, List.of(KEY),
            List.of(String.valueOf(nowMs), String.valueOf(batch)));
}

void cancel(String rideId) {                              // DB vẫn là nguồn sự thật
    int rows = jdbc.update("UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'", rideId);
    if (rows == 1) notifier.rideCancelled(rideId);        // tài xế đã nhận thì 0 dòng: bỏ qua
}
// naive: duplicates=784 / 2000   atomic: duplicates=0
```

::::deep[Hàng đợi trễ: còn gì có thể hỏng]
| Cách làm hàng đợi trễ | Được | Mất |
| --- | --- | --- |
| Quét DB `WHERE status = 'WAITING' AND expires_at < now()` với `SKIP LOCKED` | một nguồn sự thật, không mất gì | tải DB đều; đủ cho vài nghìn việc mỗi phút, nên xét trước |
| Key TTL + keyspace notification | không phải quét | notification là pub/sub không đảm bảo: mất kết nối là mất sự kiện |
| **ZSET** + claim Lua | độ trễ thấp, chia việc giữa instance | tự lo crash, idempotency, lưới an toàn |
| Broker có delay (RabbitMQ, SQS) | có ack, retry | thêm hạ tầng; huỷ message đã lên lịch khó |

- **Crash sau claim**: phần tử đã rời ZSET, cuốc nằm `WAITING` mãi. Claim sang ZSET `processing` (score = bây giờ + 60 giây) thay vì xoá hẳn, hoặc quét DB mỗi 5 phút tìm cuốc `WAITING` quá 11 phút.
- **Mất dữ liệu Redis** (failover bất đồng bộ, flush nhầm): lưới quét DB cứu luôn trường hợp này. Redis không nên là nơi duy nhất biết "cuốc nào cần huỷ".
- **Thông báo trùng**: chỉ gửi sau `UPDATE` thành công, tốt nhất qua outbox.
- **ZSET khổng lồ trên Cluster** là một key trên một node: chia bucket `order:pending-timeout:{0..15}`.
- **Hash giỏ hàng**: TTL 30 ngày gia hạn mỗi lần sửa; không lưu giá trong giỏ; `HINCRBY` âm cần Lua "giảm, ≤ 0 thì xoá field".
::::

## 4. Làm việc với AI

**Giao cho AI:** script Lua cho thao tác nhiều bước, test nhiều worker cùng claim, đo `MEMORY USAGE` của hai cách lưu.

**Tự kiểm:**

- [ ] Không có đọc-sửa-ghi object JSON; sửa field bằng `HSET`, hoặc xoá cache sau khi ghi DB.
- [ ] `INCR` + `EXPIRE`, `ZRANGEBYSCORE` + `ZREM` nằm trong một Lua hoặc transaction.
- [ ] Hàng đợi cần ack dùng Stream hoặc broker, không `BRPOP` trơn.
- [ ] Không `SINTER`, `SMEMBERS`, `HGETALL` trên tập có thể lớn.

## 5. Bài tập

### Bài 1: Bảng xếp hạng tháng có tie-break

Cần top 10, hạng của người chơi hiện tại, và bằng điểm thì ai đạt trước xếp trên. Điểm tối đa 100.000. Bảng tháng cũ giữ 3 tháng rồi xoá. AI đề xuất `ZINCRBY lb 50 alice`. Đủ chưa?

::::deep[Lời giải Bài 1]
- Chưa: `ZINCRBY` bằng điểm thì xếp theo tên member, không theo thời gian.
- Score = `điểm × 10^10 + (9_999_999_999 − epochSecond lúc đạt)`. Với điểm ≤ 100.000, score tối đa ~10¹⁵ < 2⁵³, double vẫn chính xác.
- Cộng điểm bằng Lua: đọc score cũ, tách điểm (`math.floor(score / 1e10)`), cộng, ghép timestamp mới, `ZADD`.
- Top 10: `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`; hạng: `ZREVRANK` + 1. Dọn: `EXPIREAT` vào cuối tháng thứ 3. Hàng chục triệu người chơi thì chỉ giữ top 10.000 (`ZREMRANGEBYRANK`), điểm đầy đủ ở DB.
::::

### Bài 2: Duyệt hàng đợi email "đơn giản, đáng tin"

AI viết consumer: `String job = redis.opsForList().rightPop("mail:queue", Duration.ofSeconds(5)); send(job);`, mô tả "đáng tin, không mất email". Khi deploy, vài chục email biến mất. Vì sao? Sửa thế nào?

::::deep[Lời giải Bài 2]
- `BRPOP` xoá phần tử trước khi `send` chạy; instance bị kill khi deploy giữa hai bước là job mất, không ai biết.
- Sửa nhẹ: reliable queue `BLMOVE mail:queue mail:processing RIGHT LEFT 5`, gửi xong `LREM mail:processing 1 job`, job dọn đẩy lại phần tử nằm `processing` quá lâu.
- Sửa đúng: Stream với consumer group, `XACK` sau khi gửi, `XAUTOCLAIM` nhận lại việc bỏ dở. `send` phải idempotent vì có thể gửi lại.
::::

## Tóm tắt

- Mỗi kiểu dữ liệu có lệnh nguyên tử trên server; dùng nó thay vì đọc-sửa-ghi ở app.
- Hash cho object sửa theo field; JSON khi luôn đọc/ghi cả object.
- List không có ack; cần ack thì Stream hoặc broker.
- Hai lệnh rời nhau là khe hở: gộp bằng Lua hoặc `MULTI/EXEC`.
- DB là nguồn sự thật; Redis có lưới an toàn phía sau.

Đọc thêm: [Review distributed lock bằng Redis](/posts/redis-distributed-lock-review).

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
