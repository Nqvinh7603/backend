---
title: "Redis: chọn cấu trúc dữ liệu cho bài toán thật"
description: "Bốn worker cùng huỷ cuốc xe hết hạn, và 784 trên 2.000 cuốc bị huỷ hơn một lần. Sửa xong ca đó rồi đi tiếp qua giỏ hàng, hàng đợi email, lượt thích và bảng xếp hạng, xem mỗi việc hợp với cấu trúc nào của Redis."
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
Mỗi kiểu dữ liệu của Redis có những lệnh làm trọn một việc ngay trên server. Chọn đúng kiểu thì đỡ được nhiều vòng mạng, và tránh được lỗi do đọc ở một lệnh rồi ghi ở lệnh khác. Việc nào không được phép mất thì vẫn phải có một bản trong database.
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

App gọi xe có luật: 10 phút không tài xế nào nhận thì cuốc tự huỷ. Bạn cho mã cuốc vào một sorted set, điểm số là thời điểm hết hạn. Mỗi giây, bốn worker dùng `ZRANGEBYSCORE` lấy những cuốc đã tới giờ, huỷ, rồi `ZREM` ra khỏi set.

Thử cho 2.000 cuốc hết hạn trong cùng một giây thì 784 cuốc bị huỷ hơn một lần. Khách nhận hai thông báo, có người được hoàn tiền hai lần.

## Bốn worker cầm cùng một danh sách

Sorted set hợp với việc này, vì nó luôn xếp theo điểm nên lấy ra những cuốc tới hạn rất nhanh. Chỗ hỏng là khoảng trống giữa hai lệnh. Worker thứ nhất đọc xong danh sách nhưng chưa kịp xoá thì ba worker kia đã đọc đúng danh sách đó.

Redis chạy một script Lua từ đầu tới cuối mà không cho lệnh khác chen vào. Đưa cả đọc lẫn xoá vào một script là mỗi cuốc chỉ có một worker nhận được:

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

Để ý thêm câu `UPDATE` trong `cancel`. Tài xế có thể bấm nhận đúng lúc worker đang huỷ, nên điều kiện `status = 'WAITING'` ở database mới là chỗ quyết định. Không dòng nào đổi thì worker bỏ qua, không gửi gì cho khách.

Còn một lỗ nữa. Worker lấy cuốc ra khỏi set rồi chết trước khi kịp `UPDATE`, hoặc Redis chuyển sang máy dự phòng và mất vài lệnh ghi cuối, thì cuốc đó nằm ở `WAITING` mãi. Cho một job quét database mỗi 5 phút, tìm cuốc đã chờ quá 11 phút, là vá được cả hai.

Mà nếu job quét đó đã phải có, thử hỏi xem bạn có cần sorted set không. Với vài nghìn việc mỗi phút, quét thẳng bảng cuốc xe bằng `FOR UPDATE SKIP LOCKED` là đủ, và chỉ có một nơi giữ sự thật. Mình chỉ thêm Redis khi database bắt đầu nặng vì những lần quét đó.

## Cùng cái khe đó ở bộ đếm và giỏ hàng

Khi đã quen mắt, bạn sẽ thấy khoảng trống giữa hai lệnh ở nhiều chỗ khác.

Giới hạn số lần gọi API bằng `INCR` rồi `EXPIRE` là một ví dụ. App chết giữa hai lệnh thì bộ đếm không có hạn, và người dùng đó bị chặn mãi. Đặt cả hai vào `MULTI/EXEC` hoặc Lua.

Giỏ hàng lưu thành một chuỗi JSON cũng vậy. Khách mở hai tab, mỗi tab đọc giỏ về, thêm một món rồi ghi lại, tab ghi sau xoá mất món của tab trước. Dùng hash thì mỗi món là một field, thêm hai món A chỉ là `HINCRBY cart:{u1} p100 2`, không ai phải đọc cả giỏ. Mình vẫn dùng chuỗi JSON cho thứ luôn đọc và ghi trọn gói, như kết quả một truy vấn đem cache.

## Hàng đợi có thể mất việc

List là hàng đợi gọn nhất: `LPUSH` ở một đầu, `BRPOP` ở đầu kia. Nhưng `BRPOP` xoá phần tử ngay khi đưa ra, consumer chết giữa chừng là việc đó mất theo.

Stream sinh ra cho chỗ này. Consumer làm xong mới gọi `XACK`. Việc nào bị bỏ dở quá lâu thì consumer khác nhận lại bằng `XAUTOCLAIM`, và nhiều nhóm có thể cùng đọc một stream. Mình chỉ dùng list khi mất vài việc cũng không sao. Còn nếu lượng việc lớn hoặc phải giữ lâu trên disk thì xem [Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Lượt thích và thứ hạng

Set không chứa phần tử trùng, nên `SADD` trả về 0 là biết người này đã thích bài rồi. Nó cũng tìm được bạn chung bằng `SINTER`, có điều đem hai tập cả triệu phần tử ra giao nhau thì mọi lệnh khác phải chờ.

Bảng xếp hạng thì quay lại sorted set: điểm là score, lấy top 10 là một lệnh. Hai người bằng điểm sẽ được xếp theo tên. Muốn người đạt trước đứng trên thì phải ghép thời gian vào score, như bài tập 1.

Khi phân vân, đi theo sơ đồ này:

```mermaid
flowchart TD
  A{"Bài toán là gì?"} -->|"Cache, đếm, lock"| B["String"]
  A -->|"Sửa từng field"| C["Hash"]
  A -->|"Hàng đợi không ack"| D["List"]
  A -->|"Cần ack"| E["Stream"]
  A -->|"Like, khử trùng"| F["Set"]
  A -->|"Xếp hạng, hàng đợi trễ"| G["Sorted set"]
```

## Bài tập

### Bài 1: Bảng xếp hạng tháng

Cần top 10, hạng của người đang chơi, và ai đạt điểm trước thì xếp trên khi bằng điểm. Điểm tối đa 100.000. Bảng của tháng cũ giữ thêm 3 tháng rồi xoá. AI đề xuất `ZINCRBY lb 50 alice`. Còn thiếu gì?

::::deep[Lời giải Bài 1]
`ZINCRBY` cộng điểm đúng, nhưng bằng điểm thì xếp theo tên.

Đặt score bằng `điểm × 10^10 + (9_999_999_999 − epochSecond lúc đạt)`. Điểm tối đa 100.000 cho score khoảng 10¹⁵, nhỏ hơn 2⁵³, nên kiểu double vẫn giữ chính xác. Cộng điểm bằng Lua: đọc score cũ, tách điểm ra bằng `math.floor(score / 1e10)`, cộng thêm, ghép thời gian mới rồi `ZADD`.

Top 10 là `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`, hạng là `ZREVRANK` cộng 1. Đặt `EXPIREAT` vào cuối tháng thứ ba để Redis tự xoá. Có hàng chục triệu người chơi thì chỉ giữ top 10.000 bằng `ZREMRANGEBYRANK`, điểm đầy đủ nằm ở database.
::::

### Bài 2: Email biến mất khi deploy

AI viết consumer `String job = redis.opsForList().rightPop("mail:queue", Duration.ofSeconds(5)); send(job);` và ghi là "đáng tin, không mất email". Mỗi lần deploy lại thiếu vài chục email. Vì sao, và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
`rightPop` xoá việc khỏi list trước khi `send` chạy. Deploy tắt instance đúng giữa hai bước là email mất mà không để lại dấu vết.

Sửa ít nhất có thể: `BLMOVE mail:queue mail:processing RIGHT LEFT 5`, gửi xong thì `LREM mail:processing 1 job`, và một job đẩy lại những việc nằm trong `processing` quá lâu.

Mình thì chuyển sang stream với consumer group: gửi xong mới `XACK`, việc bỏ dở được nhận lại bằng `XAUTOCLAIM`. Cách nào cũng có lúc gửi lại một email đã gửi, nên `send` phải nhận ra email trùng.
::::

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
