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
### Các tầng cache từ trình duyệt tới database
Cùng một dữ liệu có thể được cache ở nhiều tầng. Tầng càng gần người dùng thì đọc càng rẻ nhưng càng khó xoá.

```mermaid
flowchart TD
  C["Client: Cache-Control, ETag"] --> CDN["CDN: file tĩnh, tên có hash"]
  CDN --> P["Reverse proxy"]
  P --> L["Local cache: Caffeine, ns"]
  L --> R["Redis: dùng chung, ~0,5 ms"]
  R --> DB["Database: buffer pool"]
```

### Dùng Redis làm cache, buffer và nơi chia sẻ
Redis thường giữ ba vai trò, mỗi vai trò có rủi ro riêng.

- **Cache** giữ bản sao trong RAM để đọc nhanh.
- **Buffer** giữ dữ liệu chưa ghi xuống DB, mất là mất hẳn.
- Các instance của app dùng chung session.
- Response cá nhân thiếu `Cache-Control: private` có thể lộ qua CDN.

### Giới hạn của một instance Redis
Redis chạy lệnh trên một luồng nên CPU thường chạm giới hạn trước RAM. Khi đó hãy chuyển sang Redis Cluster.

| Chỉ số | Giá trị tham khảo |
| --- | --- |
| `SET` / `GET` | ~50K / ~80K lệnh/s |
| RAM nên dùng | ≤ 32 GB mỗi instance |
| `maxclients` | 10.000 mặc định |

### Đếm lượt thích bằng HINCRBY, ghi DB theo lô
Các lệnh `UPDATE ... count + 1` của một bài phải chờ nhau vì cùng sửa một dòng. Hãy đếm bằng `HINCRBY` rồi ghi tổng xuống DB mỗi 5 giây.

```mermaid
flowchart TD
  U["User like"] --> API["Like service"]
  API -->|"INSERT unique"| DB["post_like"]
  API -->|"insert mới: HINCRBY"| R["Redis counters"]
  R -->|"job 5 s, gom lô"| PC["post_count"]
```

### Chọn cấu trúc dữ liệu Redis theo bài toán
Redis có sẵn cấu trúc cho nhiều bài toán thường gặp.

| Bài toán | Cấu trúc |
| --- | --- |
| Đọc rồi ghi mà không bị race | Lua script |
| Huỷ đơn sau 15 phút | ZSET, score = thời điểm huỷ |
| Đếm IP duy nhất, 12 KB | HyperLogLog |
| Username đã có chưa | Bloom filter |

### Ghi nhớ
- Để đếm tin chung chưa đọc, mỗi user lưu một `last_read_id`.
- File tĩnh có hash trong tên được cache 1 năm.
- Hot key thì cache thêm bằng Caffeine, TTL một hai giây.
- MySQL 8.0 đã bỏ query cache.
### Điểm phỏng vấn
- Cache khác buffer thế nào? → Cache là bản sao, buffer giữ dữ liệu chưa tới đích.
- Redis đơn luồng có bị race không? → Từng lệnh là atomic, `GET` rồi `SET` vẫn bị race.
- Đếm 1 triệu lượt thích mỗi giây thế nào? → Unique ở DB, `HINCRBY` trên Redis Cluster, ghi theo lô.
### Lỗi thường gặp
- Cho rằng Redis đơn luồng nên các client không bị race.
- Gọi `HINCRBY` mỗi lần bấm, nên bấm đúp bị đếm hai lần.
- Tăng `unread` cho 10 triệu user mỗi lần gửi tin chung.
::::

Một bài đăng bỗng nổi, 10.000 người bấm thích mỗi giây, mỗi lần bấm chạy `UPDATE post_count SET like_count = like_count + 1 WHERE post_id = ?`. Database chỉ cho từng người sửa một dòng, nên dòng đó chịu được vài trăm lượt mỗi giây. Số còn lại đứng chờ, giữ luôn connection, và các trang khác cũng không tải được.

## Lưu lượt thích trong database, đếm tổng bằng Redis

**Ai đã thích thì lưu vào database vì phải đúng. Tổng số thì đếm trong Redis và ghi xuống mỗi 5 giây.**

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

```mermaid
flowchart LR
  U["User like"] --> API["Like service"]
  API -->|"INSERT ... ON CONFLICT DO NOTHING"| DB[("post_like")]
  API -->|"chỉ khi insert mới: HINCRBY"| R[("Redis")]
  R -->|"job mỗi 5 s, gom lô"| DB2[("post_count")]
```

| Dữ liệu | Yêu cầu | Lưu ở đâu |
| --- | --- | --- |
| Ai đã thích | Phải đúng | `post_like`, mỗi người một dòng nên không chờ nhau |
| Tổng số | Được chậm vài giây | Redis, rồi gom vào `post_count` |

- Bấm đúp hoặc gửi lại: ràng buộc duy nhất làm lần hai chèn 0 dòng, nên không cộng.
- 50.000 lượt trong 5 giây: `post_count` vẫn chỉ bị sửa một lần.

App chết giữa lúc chèn và lúc cộng, hoặc Redis mất dữ liệu, thì số đếm bị thiếu. Mỗi đêm hãy đếm lại từ `post_like`. Đừng dùng cách này cho số dư ví hay tồn kho, chúng phải đúng ngay lúc ghi.

## Redis Cluster và hot key ở mức một triệu lượt mỗi giây

**Redis Cluster chia tải theo key, nên thêm máy không giúp được một key quá nóng.**

Một Redis làm được khoảng 50.000 lệnh `SET` hoặc 80.000 lệnh `GET` mỗi giây. Một triệu lượt cần 15 tới 20 master nếu tải chia đều. Luồng chạy lệnh chạm giới hạn trước RAM.

Bài viral dồn tải vào một key, mà một key chỉ nằm trên một node. Key như vậy gọi là hot key:

| Hot key | Cách giảm tải |
| --- | --- |
| Đọc | Giữ con số trong bộ nhớ service bằng Caffeine, hạn một hai giây |
| Ghi | Chia bộ đếm thành nhiều key, cộng lại lúc đọc |

Đếm số người xem khác nhau thì dùng HyperLogLog, 12 KB mỗi bộ đếm. Nó sai khoảng 0,81% và không biết một người cụ thể đã xem hay chưa.

## Giảm lượt đọc tới Redis bằng CDN và Cache-Control

**Lượt đọc rẻ nhất là lượt không tới server, nhưng CDN chỉ được giữ dữ liệu công khai.**

| Dữ liệu | Cách cache |
| --- | --- |
| Ảnh, CSS, JavaScript | Tên file có mã băm nội dung, giữ cả năm |
| Response công khai | CDN giữ vài giây |
| Dữ liệu hay đổi | TTL ngắn ở trình duyệt và CDN, dài hơn ở Redis |
| Giỏ hàng, số dư, dữ liệu riêng | `Cache-Control: private` hoặc `no-store` |

Bản cache càng gần người dùng càng khó xoá: bạn xoá được key trong Redis, không xoá được bản trên máy khách. Quên dòng cuối của bảng thì CDN có thể đưa giỏ hàng của người này cho người khác.

## Bài tập

### Bài 1: Sửa bộ đếm lượt thích Redis bị đếm thừa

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

### Bài 2: Đếm thông báo chưa đọc cho 10 triệu người dùng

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
