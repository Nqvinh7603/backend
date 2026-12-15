---
title: "Cache trong system design: các tầng cache, giới hạn của Redis và case study counter 1 triệu QPS"
description: "Cache nằm ở đâu từ client tới database, ba công dụng (tăng tốc, đệm, chia sẻ dữ liệu), con số giới hạn của một Redis, thiết kế counter like/view cho mạng xã hội 1 triệu QPS, counter thông báo broadcast chưa đọc bằng con trỏ, và năm bài toán nhỏ giải bằng cấu trúc dữ liệu Redis."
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
```mermaid
flowchart LR
  U["User like"] --> API["Like service"]
  API -->|"INSERT ... ON CONFLICT DO NOTHING"| DB[("post_like")]
  API -->|"chỉ khi insert mới: HINCRBY"| R[("Redis")]
  R -->|"job mỗi 5 s, gom lô"| DB2[("post_count")]
```

- Cache có ở mọi tầng, từ client tới buffer của database; càng gần client càng rẻ nhưng càng khó xoá.
- Một Redis: khoảng 50K SET/s, 80K GET/s, nên ≤ 32 GB mỗi instance; vượt thì Cluster.
- Counter like: không `UPDATE ... count = count + 1` trên một dòng nóng; dùng `HINCRBY`, gom lô xuống DB.
- Broadcast chưa đọc: không tăng cho 10 triệu user; mỗi user giữ con trỏ "đã đọc tới đâu".
- Redis chỉ atomic trong **một lệnh**; đọc rồi ghi từ client vẫn race, cần Lua.

**Đọc tiếp nếu:** bạn sắp thiết kế counter like/view, hoặc gặp câu phỏng vấn "1 triệu QPS".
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

## 1. Vấn đề

Bài viral nhận 10.000 like/s. Code đơn giản chạy `UPDATE post_count SET like_count = like_count + 1 WHERE post_id = ?`: 10.000 transaction tranh **một dòng**, mỗi node DB chỉ xử lý vài trăm TPS kiểu này. API like timeout, kéo theo cả feed.

## 2. Ý chính

Cache không chỉ để tăng tốc đọc. Nó còn là **buffer** (gom ghi rồi đẩy xuống DB theo lô, mất là mất thật) và chỗ **chia sẻ dữ liệu** giữa các instance. Chọn tầng theo câu hỏi: dữ liệu cũ bao lâu thì chấp nhận được, và ai được xem.

| Tầng | Cache gì | Làm mới thế nào |
| --- | --- | --- |
| Client, CDN | file tĩnh, response công khai | `Cache-Control`, tên file có hash; không xoá từ server được |
| Local cache trong service | config, danh mục nhỏ | TTL ngắn; mỗi instance một bản |
| Redis | kết quả truy vấn, counter, session | cache-aside, TTL; chung mọi instance |
| Database | buffer pool, page cache | tự quản lý |

| Thiết kế counter | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `UPDATE ... + 1` trực tiếp | vài lượt/giây mỗi dòng | dòng nóng hàng nghìn lượt/giây |
| Redis `HINCRBY` + job gom lô | like, view, follower ở quy mô lớn | số phải đúng tuyệt đối ngay lập tức (tiền) |
| HyperLogLog | "người xem duy nhất", sai số ~0,81% chấp nhận được | cần biết một người cụ thể đã xem chưa |
| Con trỏ `last_read_id` | đếm broadcast chưa đọc | thông báo riêng từng người |

Ở 1 triệu QPS, cần khoảng 15–20 master Redis: số node do CPU một luồng quyết định, thường không phải RAM.

## 3. Trong Java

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

Ngôn ngữ khác: Go `go-redis` và Node.js `ioredis` có cùng lệnh `HINCRBY`, `SPOP`; logic giữ nguyên.

::::deep[Broadcast chưa đọc bằng con trỏ, và các cấu trúc Redis khác]
Gửi một khuyến mãi cho 10 triệu user mà `INCR unread:{user}` từng người là ~200 giây ở 50K lệnh/s, phần lớn cho user không mở app. Thay vào đó: broadcast có ID tăng dần, mỗi user lưu `last_read_id`, số chưa đọc là `ZCOUNT broadcasts (last_read +inf` khi user mở app.

| Bài toán | Cấu trúc |
| --- | --- |
| Đọc-tính-ghi bị race từ nhiều client | Lua script |
| Huỷ đơn sau 15 phút | ZSET, score = thời điểm chạy |
| Đếm IP duy nhất mỗi ngày | HyperLogLog, 12 KB mỗi counter |
| "Username đã có chưa" trên API công khai | Bloom filter: "không có" là chắc chắn |

Gom counter vào hash nhỏ (không quá `hash-max-listpack-entries` field, mặc định 512, để giữ dạng listpack) tiết kiệm khoảng 5 lần RAM so với mỗi counter một key.
::::

## 4. Làm việc với AI

**Giao cho AI:** ước lượng RAM và số node, viết job flush, sinh load test k6 cho một bài viral.

**Tự kiểm trong code AI viết:**

- [ ] Có constraint unique `(post_id, user_id)`; chỉ tăng counter khi insert tạo dòng mới.
- [ ] Không có `GET` rồi `SET` từ client cho cùng một key; dùng lệnh atomic hoặc Lua.
- [ ] Response cá nhân (giỏ hàng, số dư) có `Cache-Control: private` hoặc `no-store`.
- [ ] Có job đối soát định kỳ đếm lại từ `post_like` để sửa lệch sau sự cố Redis.

## 5. Bài tập

### Bài 1: Duyệt counter AI viết

AI viết endpoint like, mô tả "Redis đơn luồng nên không bao giờ đếm sai". Sau một tuần, bài có 1.200 người like nhưng hiện 1.530. Tìm lỗi, sửa.

```java
public void like(long postId, long userId) {
    Long count = (Long) redis.opsForValue().get("likes:" + postId);
    redis.opsForValue().set("likes:" + postId, count == null ? 1 : count + 1);
    likeRepo.save(new PostLike(postId, userId));
}
```

::::deep[Lời giải Bài 1]
- **Race**: `GET` và `SET` là hai lệnh; Redis atomic từng lệnh, không atomic cả cụm. Hai request cùng đọc 10 thì cùng ghi 11 (đếm thiếu).
- **Đếm hai lần**: không kiểm người này đã like chưa. Double-click, retry mạng, hai thiết bị đều tăng; đây là nguồn đếm thừa 330.
- **Thứ tự**: tăng counter trước khi lưu DB; `save` lỗi thì counter vẫn tăng.

Sửa như mục 3: unique `(post_id, user_id)`, `INSERT ... ON CONFLICT DO NOTHING`, chỉ `HINCRBY` khi insert được một dòng. Thêm job đối soát `SELECT COUNT(*) FROM post_like WHERE post_id = ?` để sửa số đã lệch.
::::

### Bài 2: Chọn thiết kế đếm thông báo chưa đọc

Hệ thống có 10 triệu user. AI đưa hai phương án cho broadcast khuyến mãi: (A) mỗi broadcast `INCR unread:{user}` cho mọi user qua worker; (B) mỗi user lưu `last_read_id`, số chưa đọc tính khi mở app. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **B**. A tốn ~10 triệu lệnh mỗi broadcast (khoảng 200 giây ở 50K lệnh/s), phần lớn cho user không mở app, và worker chết giữa chừng thì một nửa user thiếu thông báo. B chỉ ghi một dòng mỗi broadcast; đọc là một `ZCOUNT` O(log n).

Lựa chọn đổi khi thông báo là **riêng từng người** (ai đó comment bài của bạn): lúc đó mỗi thông báo chỉ chạm một user, `INCR` trực tiếp là đơn giản nhất. Hệ thật thường kết hợp: con trỏ cho broadcast, counter cho thông báo riêng.
::::

## Tóm tắt

- Càng gần client cache càng rẻ nhưng càng khó xoá; response cá nhân không được cache công khai.
- Buffer khác cache: dữ liệu chưa có ở nơi khác, mất là mất thật.
- Một Redis khoảng 50K SET/s, 80K GET/s; số node thường do CPU quyết định.
- Counter like: unique ở DB, `HINCRBY` ở Redis, gom lô, đối soát định kỳ.
- Broadcast chưa đọc: con trỏ `last_read_id`, không fan-out 10 triệu lệnh.

Đọc thêm: [Rate limiting: thuật toán và Redis](/posts/rate-limiting-thuat-toan-va-redis).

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
