---
title: "Cache trong system design: các tầng cache, giới hạn của Redis và case study counter 1 triệu QPS"
description: "Một bài viral nhận 10.000 lượt thích mỗi giây và kéo sập cả trang tin. Từ cái đếm nhỏ đó đi tới một triệu lượt mỗi giây, xem Redis chịu được bao nhiêu, số nào để ở Redis, số nào phải có trong database, và nên chặn bớt ở tầng nào."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [caching, cdn, redis, counter, hyperloglog, bloom-filter]
---

> Cụm bài **Cache trong system design**: **1. Cache nhiều tầng và counter** · [2. Rate limiting](/posts/rate-limiting-thuat-toan-va-redis)

:::summary
Đừng cộng thẳng vào một dòng trong database khi cả nghìn người cùng bấm. Lưu ai đã thích vào một bảng có ràng buộc duy nhất, đếm trong Redis, rồi vài giây ghi con số xuống một lần. Lượt đọc thì chặn càng gần người dùng càng tốt, miễn là dữ liệu đó ai cũng được xem.
:::

::::sheet
### Cache ở mọi tầng
Cùng một dữ liệu có thể nằm ở nhiều tầng. Tầng **càng gần client càng rẻ** nhưng càng khó xoá.

```mermaid
flowchart TD
  C["Client: Cache-Control, ETag"] --> CDN["CDN: file tĩnh, tên có hash"]
  CDN --> P["Reverse proxy"]
  P --> L["Local cache: Caffeine, ns"]
  L --> R["Redis: dùng chung, ~0,5 ms"]
  R --> DB["Database: buffer pool"]
```

### Ba công dụng
Cache không chỉ để đọc nhanh. Mỗi vai có rủi ro riêng.

- **Tăng tốc**: đọc từ RAM thay vì đĩa và tính lại
- **Buffer**: giữ tạm dữ liệu chưa tới đích; mất là mất thật
- **Chia sẻ**: các instance dùng chung session, kết quả
- Response cá nhân thiếu `Cache-Control: private` có thể lộ qua CDN

### Một Redis chịu được bao nhiêu
Giới hạn thật thường là **CPU một luồng** và kích thước value, không phải RAM. Vượt thì chuyển sang Cluster.

| Chỉ số | Giá trị tham khảo |
| --- | --- |
| `SET` / `GET` | ~50K / ~80K lệnh/s |
| RAM nên dùng | ≤ 32 GB mỗi instance |
| `maxclients` | 10.000 mặc định |

### Counter like cho mạng xã hội
`UPDATE ... count + 1` khi bài viral nhận 10.000 like/s là tranh **một dòng**. Dùng `HINCRBY` trong Redis, gom lô xuống DB.

```mermaid
flowchart TD
  U["User like"] --> API["Like service"]
  API -->|"INSERT unique"| DB["post_like"]
  API -->|"insert mới: HINCRBY"| R["Redis counters"]
  R -->|"job 5 s, gom lô"| PC["post_count"]
```

### Chọn cấu trúc Redis
Nhiều yêu cầu "nhanh, ít bộ nhớ" có cấu trúc **may đo** sẵn.

| Bài toán | Cấu trúc |
| --- | --- |
| Đọc-tính-ghi bị race | Lua script |
| Huỷ đơn sau 15 phút | ZSET, score = thời điểm |
| Đếm IP duy nhất, 12 KB | HyperLogLog |
| Username đã có chưa | Bloom filter |

### Ghi nhớ
- Broadcast chưa đọc: mỗi user một con trỏ `last_read_id`.
- File tĩnh có hash nội dung: TTL 1 năm, không cần purge.
- Near cache: Caffeine TTL vài giây trước Redis cho key cực nóng.
- MySQL 8.0 đã bỏ query cache.
### Điểm phỏng vấn
- Cache khác buffer? → Cache là bản sao; buffer chưa tới đích.
- Redis đơn luồng có race? → Một lệnh atomic; đọc rồi ghi vẫn race.
- Đếm like 1M QPS? → Unique ở DB, `HINCRBY` ở Redis, gom lô.
### Lỗi thường gặp
- Tin Redis đơn luồng là hết race giữa các client.
- `HINCRBY` mỗi lần bấm: double-click, retry làm đếm hai lần.
- Tăng `unread` cho 10 triệu user mỗi broadcast.
::::

Một bài đăng bỗng nổi, 10.000 người bấm thích mỗi giây. Mỗi lần bấm, code chạy `UPDATE post_count SET like_count = like_count + 1 WHERE post_id = ?`. Tất cả cùng muốn sửa một dòng, mà database chỉ cho từng người sửa một, nên một dòng như vậy chịu được vài trăm lượt mỗi giây. Số còn lại đứng chờ và giữ luôn connection. Vài giây sau, cả những trang không liên quan tới nút thích cũng không tải được.

## Ai đã thích, và bao nhiêu người thích

Nút thích thật ra lưu hai thứ. Danh sách ai đã thích phải đúng, vì người ta còn bấm bỏ thích, còn xem lại. Mỗi người một dòng riêng nên ghi xuống database không ai tranh với ai. Con số tổng thì chậm vài giây cũng chẳng ai để ý, và chính nó mới gây nghẽn.

Vậy tách ra. Danh sách vào database, con số đếm ở Redis, cứ 5 giây một job gom lại rồi ghi xuống:

```java
public void like(long postId, long userId) {
    int inserted = jdbc.update(
        "INSERT INTO post_like(post_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
        postId, userId);                           // unique (post_id, user_id): double-click là 0
    if (inserted == 1) {
        redis.opsForHash().increment("post:" + postId, "like", 1);   // HINCRBY, atomic
        redis.opsForSet().add("dirty:posts", String.valueOf(postId));
    }
}

@Scheduled(fixedDelay = 5000)
void flush() {                                     // gom lô: một UPDATE cho mỗi bài bẩn
    for (String id : redis.opsForSet().pop("dirty:posts", 1000)) {
        long likes = Long.parseLong((String) redis.opsForHash().get("post:" + id, "like"));   // StringRedisTemplate
        jdbc.update("UPDATE post_count SET like_count = ? WHERE post_id = ?", likes, Long.parseLong(id));
    }
}
```

Ràng buộc duy nhất trên `(post_id, user_id)` lo chuyện bấm đúp và gửi lại do mạng chập chờn: lần thứ hai chèn được 0 dòng nên không cộng nữa. Một bài có nhận 50.000 lượt trong 5 giây thì bảng `post_count` cũng chỉ bị sửa một lần.

```mermaid
flowchart LR
  U["User like"] --> API["Like service"]
  API -->|"INSERT ... ON CONFLICT DO NOTHING"| DB[("post_like")]
  API -->|"chỉ khi insert mới: HINCRBY"| R[("Redis")]
  R -->|"job mỗi 5 s, gom lô"| DB2[("post_count")]
```

Cách này có chỗ hở. App chết giữa lúc chèn xong và lúc cộng thì thiếu một lượt, Redis mất dữ liệu thì thiếu nhiều hơn. Vì danh sách thật nằm ở `post_like`, bạn đếm lại từ đó mỗi đêm và sửa số lệch. Số dư ví hay tồn kho thì đừng làm kiểu này, chúng phải đúng ngay lúc ghi.

## Một triệu lượt mỗi giây

Đây là chỗ người phỏng vấn hay đẩy bài toán lên. Lấy số ước lượng, một Redis làm được khoảng 50.000 lệnh `SET` hoặc 80.000 lệnh `GET` mỗi giây. Một triệu lượt chia ra thì cần 15 tới 20 master trong Redis Cluster. RAM ở bài này không đáng lo, một luồng chạy lệnh mới là thứ hết trước.

Con số đó giả sử tải chia đều. Bài viral thì không, vì một key chỉ nằm trên một node, thêm bao nhiêu máy cũng không san được. Với lượt đọc, bạn giữ con số ngay trong bộ nhớ của service bằng Caffeine với hạn một hai giây, và Redis chỉ còn nhận vài lượt mỗi giây từ mỗi instance. Với lượt ghi, chia bộ đếm của riêng bài đó thành nhiều key rồi cộng lại lúc đọc.

Đếm số người xem khác nhau thì có HyperLogLog, mỗi bộ đếm 12 KB dù có hàng triệu người. Nó sai khoảng 0,81% và không trả lời được một người cụ thể đã xem hay chưa.

## Chặn trước khi tới Redis

Lượt đọc rẻ nhất là lượt không tới server. Ảnh, CSS, JavaScript đặt tên file kèm mã băm nội dung thì trình duyệt và CDN giữ được cả năm, sửa file là tên đổi theo. Response công khai có thể cho CDN giữ vài giây.

Càng ra gần người dùng thì càng khó lấy lại. Bạn xoá được một key trong Redis, chứ không xoá được bản nằm trên máy khách. Vì vậy thứ gì hay đổi thì đặt hạn thật ngắn ở ngoài, giữ lâu hơn ở trong.

Giỏ hàng, số dư và mọi thứ của riêng một người phải có `Cache-Control: private` hoặc `no-store`. Quên dòng này, CDN có thể đưa giỏ hàng của người này cho người khác xem.

## Bài tập

### Bài 1: 1.200 người thích, màn hình hiện 1.530

AI viết endpoint này với ghi chú "Redis đơn luồng nên không bao giờ đếm sai". Một tuần sau, một bài có 1.200 người thích mà hiện 1.530. Tìm lỗi và sửa.

```java
public void like(long postId, long userId) {
    Long count = (Long) redis.opsForValue().get("likes:" + postId);
    redis.opsForValue().set("likes:" + postId, count == null ? 1 : count + 1);
    likeRepo.save(new PostLike(postId, userId));
}
```

::::deep[Lời giải Bài 1]
Số thừa 330 tới từ việc không kiểm người này đã thích chưa. Bấm đúp, mạng gửi lại, mở hai thiết bị đều được cộng.

Còn hai lỗi nữa. `GET` rồi `SET` là hai lệnh, Redis chỉ bảo đảm từng lệnh, nên hai request cùng đọc 10 thì cùng ghi 11 và đếm thiếu. Bộ đếm lại tăng trước khi lưu database, `save` lỗi thì số vẫn đã tăng.

Sửa như trong bài: ràng buộc duy nhất, `INSERT ... ON CONFLICT DO NOTHING`, chèn được một dòng mới `HINCRBY`. Sau đó chạy `SELECT COUNT(*) FROM post_like WHERE post_id = ?` để chữa những số đã lệch.
::::

### Bài 2: Khuyến mãi gửi cho 10 triệu người

Chuông thông báo cần hiện số tin chưa đọc. Khi gửi một khuyến mãi cho cả 10 triệu người dùng, AI đưa hai cách. Cách A chạy `INCR unread:{user}` cho từng người. Cách B đánh số tăng dần cho các tin gửi chung, mỗi người lưu `last_read_id` là tin cuối đã đọc, mở app mới tính. Bạn chọn cách nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 2]
Chọn B. Cách A tốn 10 triệu lệnh cho mỗi khuyến mãi, khoảng 200 giây ở mức 50.000 lệnh mỗi giây, phần lớn dành cho người không mở app hôm đó. Worker chết giữa chừng thì một nửa số người không thấy tin. Cách B ghi một dòng, lúc mở app thì `ZCOUNT broadcasts (last_read +inf` là có số.

Đổi sang `INCR` khi thông báo là của riêng một người, như có ai bình luận bài của bạn, vì mỗi tin chỉ chạm một key. Hệ thống thật thường dùng cả hai rồi cộng lại.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cache tier | /kæʃ tɪr/ | tầng cache | "Each cache tier has its own invalidation story." |
| purge | /pɝːdʒ/ | xoá khỏi CDN | "We never purge the CDN because file names carry a content hash." |
| near cache | /nɪr kæʃ/ | cache cục bộ trước cache chung | "A near cache with a five-second TTL absorbs the hottest keys." |
| hot key | /hɑːt kiː/ | key nóng | "A viral post turns its counter into a hot key." |
| write-behind | /raɪt bɪˈhaɪnd/ | ghi sau, theo lô | "Counters are flushed to the database write-behind every few seconds." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "The like table is the source of truth, Redis only holds the count." |
| fan-out | /ˈfæn.aʊt/ | toả ra nhiều đích | "Incrementing ten million counters is a fan-out we can avoid." |
| read pointer | /riːd ˈpɔɪn.t̬ɚ/ | con trỏ đã đọc | "Each user keeps a read pointer into the broadcast stream." |
| false positive | /fɔːls ˈpɑː.zə.t̬ɪv/ | báo có nhầm | "A Bloom filter has false positives but never false negatives." |
| cardinality estimate | /ˌkɑːr.dəˈnæl.ə.ti ˈes.tə.mət/ | ước lượng số phần tử khác nhau | "HyperLogLog gives a cardinality estimate within one percent." |
