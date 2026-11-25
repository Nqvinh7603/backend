---
title: "Cache trong system design: các tầng cache, giới hạn của Redis và case study bộ đếm 1 triệu QPS"
description: "Cache nằm ở đâu từ client tới database, ba công dụng (tăng tốc, đệm, chia sẻ dữ liệu), con số giới hạn của một Redis, thiết kế bộ đếm like/view cho mạng xã hội 1 triệu QPS, bộ đếm thông báo broadcast chưa đọc bằng con trỏ, và năm bài toán nhỏ giải bằng cấu trúc dữ liệu Redis."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [caching, cdn, redis, counter, hyperloglog, bloom-filter]
---

> Cụm bài **Cache trong system design**: **1. Cache nhiều tầng và bộ đếm** · [2. Rate limiting](/posts/rate-limiting-thuat-toan-va-redis)

Các bài [cache-aside](/posts/cache-aside-va-invalidation) và [sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration) nói về một tầng cache trước database. Bài này nhìn ở mức hệ thống: cache nằm ở tầng nào, một Redis chịu được bao nhiêu, và hai case study bộ đếm hay gặp khi phỏng vấn.

:::summary
- Cache có ở mọi tầng, từ client tới buffer của database; càng gần client càng rẻ nhưng càng khó xoá.
- Ba công dụng: tăng tốc đọc, **đệm** (buffer, khác cache), **chia sẻ dữ liệu** giữa các instance.
- Một Redis: ~50K SET/s, ~80K GET/s, nên ≤ 32 GB mỗi instance; vượt thì Cluster.
- Bộ đếm like/view: không `UPDATE ... SET count = count + 1`; dùng `HINCRBY`, gom lô xuống DB.
- Broadcast chưa đọc: không tăng cho 10 triệu user; mỗi user giữ con trỏ "đã đọc tới đâu".
- Bẫy số 1: Redis đơn luồng chỉ làm **một lệnh** atomic; đọc rồi ghi từ client vẫn race.

**Hình dung:** tủ lạnh ở nhà (client), cửa hàng đầu ngõ (CDN), kho quận (Redis), nhà máy (database): càng gần càng nhanh, nhưng đổi hàng ở mọi chỗ càng khó.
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

### Bộ đếm like cho mạng xã hội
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

## 1. Cache nằm ở đâu

**Ý chính:** chọn tầng theo câu hỏi "dữ liệu cũ bao lâu thì chấp nhận được, và ai được xem".

| Tầng | Cache gì | Cách làm mới | Ghi chú |
| --- | --- | --- | --- |
| Client (trình duyệt, app) | Response, ảnh, file tĩnh | `Cache-Control`, `ETag` | Không xoá từ server được, chỉ chờ hết hạn |
| CDN | HTML/JS/CSS, ảnh, video | TTL, purge qua API, tên file có hash | Gần người dùng, giảm băng thông gốc |
| Reverse proxy (Nginx) | File tĩnh, response GET công khai | TTL, `proxy_cache_bypass` | Chặn bớt request trước app |
| Local cache trong service | Cấu hình, danh mục, dữ liệu nóng nhỏ | TTL ngắn, sự kiện xoá | Nhanh nhất (ns), mỗi instance một bản |
| Remote cache (Redis) | Kết quả truy vấn, kết quả tính, dữ liệu dùng chung | Cache-aside, TTL | Chung mọi instance, mất ~0,5 ms mạng |
| Database | Buffer pool, page cache | Tự quản lý | MySQL 8.0 đã bỏ query cache |

:::pitfall[Cache response cá nhân ở CDN]{level=mid}
Response riêng của user (giỏ hàng, số dư) thiếu `Cache-Control: private` hoặc `no-store` có thể bị CDN/proxy trả cho người khác. Chỉ cache công khai thứ giống nhau với mọi người, và đặt `Vary` đúng (ví dụ theo `Accept-Language`).
:::

::::deep[Tên file có hash và near cache]
- **Tên file có hash nội dung** (`app.3f9a1c.js`) + TTL 1 năm: đổi nội dung là đổi tên, không bao giờ cần purge CDN.
- **Near cache** (local + remote): Caffeine trong JVM với TTL vài giây trước Redis, cho key cực nóng. Đổi lại mỗi instance có thể cũ vài giây.
::::

## 2. Ba công dụng và cái giá

**Ý chính:** cache còn làm buffer và chỗ chia sẻ dữ liệu, mỗi vai có rủi ro riêng.

| Công dụng | Ví dụ | Rủi ro |
| --- | --- | --- |
| Tăng tốc | Đọc từ RAM thay vì đĩa và tính lại | Lệch với nguồn |
| Buffer (đệm) | Gom bộ đếm rồi ghi DB theo lô | Dữ liệu **chưa có** ở nơi khác: mất là mất thật |
| Chia sẻ dữ liệu | Session, kết quả, "bể phản hồi" cho request-reply qua Kafka | Một phụ thuộc dùng chung |

Riêng Redis xử lý lệnh trên một luồng: một lệnh chậm (`KEYS`, value vài MB) chặn mọi client.

:::tradeoff[Remote cache (Redis) hay replicated cache (Hazelcast) trong service]{level=senior}
| | Remote | Replicated (bản sao read-only trong mỗi service) |
| --- | --- | --- |
| Được | Một nguồn chung, dung lượng lớn, cập nhật một chỗ | Đọc cực nhanh, vẫn chạy khi service sở hữu chết |
| Mất | Mỗi lần đọc một vòng mạng | Không hợp dữ liệu lớn hay đổi thường xuyên |
| Hợp với | Còn lại | Dữ liệu nhỏ, ít đổi (danh mục, mô tả sản phẩm cho wishlist) |
:::

::::deep[Cái giá chi tiết của cache và replicated cache]
- Cái giá chung: dữ liệu không nhất quán với nguồn, tốn RAM, tốn băng thông mạng khi value to.
- Redis Pub/Sub với rất nhiều channel làm `UNSUBSCRIBE` tốn CPU.
- Message queue là một buffer bền.
- Request-reply qua Kafka: Redis làm "bể phản hồi" để instance nào nhận reply cũng giao được cho instance đang chờ.
- Replicated cache (ví dụ Hazelcast đồng bộ từ service sở hữu dữ liệu) giữ quyền sở hữu dữ liệu rõ, nhưng cấu hình trong container khó và service khởi động phụ thuộc lần đồng bộ đầu tiên.
::::

## 3. Một Redis chịu được bao nhiêu

**Ý chính:** giới hạn thật thường là CPU một luồng và kích thước value, không phải RAM.

| Chỉ số (một instance, phần cứng thông thường) | Giá trị tham khảo |
| --- | --- |
| `SET` | ~50.000 lệnh/s |
| `GET` | ~80.000 lệnh/s |
| Số key | ~250 triệu thực tế (lý thuyết 2³² ≈ 4,3 tỷ) |
| RAM nên dùng | ≤ 32 GB (fork khi snapshot, thời gian khởi động và đồng bộ replica) |
| Kết nối | `maxclients` mặc định 10.000, giới hạn bởi file descriptor |

Pipeline đẩy throughput lên vài trăm nghìn lệnh/s; đo bằng `redis-benchmark` hoặc k6 với payload thật. Cluster chia key vào 16.384 slot ([Redis persistence, replication và Cluster](/posts/redis-persistence-replication-cluster)).

## 4. Case study: bộ đếm cho mạng xã hội

**Ý chính:** bộ đếm ở Redis, "ai đã like" ở DB làm nguồn sự thật, đồng bộ bất đồng bộ.

| Yêu cầu | |
| --- | --- |
| Chức năng | Like, comment, share, view của bài; số bài, follower, following của người |
| Phi chức năng | Chính xác (không đếm hai lần), nhanh, sẵn sàng cao, không mất khi restart |
| Quy mô | 1 tỷ user, 200 triệu DAU, 1 triệu QPS: ~900K đọc, ~100K ghi |
| Dữ liệu nóng | 500 triệu bài trong 30 ngày gần nhất × 4 bộ đếm |

**Thiết kế đơn giản:** bài viral nhận 10.000 like/s thì `UPDATE post_count SET like_count = like_count + 1 WHERE post_id = ?` là 10.000 transaction tranh **một dòng**; mỗi node chỉ vài trăm TPS loại này.

| Cách vá | Được | Mất |
| --- | --- | --- |
| Gom lô trong bộ nhớ, `UPDATE ... + 37` mỗi giây | Ít lần ghi | Service giữ trạng thái, crash là mất phần chưa ghi |
| Queue (Kafka) trước DB, consumer gom rồi ghi | Bền hơn | Số hiển thị trễ vài giây |

**Lời giải tốt hơn: Redis làm bộ đếm.**

- **Chính xác**: `HINCRBY post:{id} like 1` là một lệnh atomic.
- **Nhanh**: Cluster ~15–20 master cho 1M QPS (theo 50–80K lệnh/s), thêm replica cho đọc.
- **Tiết kiệm RAM**: gom bộ đếm vào hash nhỏ (listpack) thay vì mỗi bộ đếm một key.
- **Bài cũ**: để ở tầng lạnh hoặc chỉ giữ ở DB, nạp lại khi cần.

```mermaid
flowchart LR
  U[User like] --> API[Like service]
  API -->|INSERT ... ON CONFLICT DO NOTHING| DB[(post_like)]
  API -->|nếu insert mới: HINCRBY| R[(Redis counters)]
  R -->|job mỗi 5 s, gom lô| DB2[(post_count)]
  F[Feed service] -->|HMGET| R
```

:::pitfall[Bộ đếm nhanh nhưng đếm sai vì like hai lần]{level=senior}
`HINCRBY` mỗi lần bấm thì double-click, retry mạng hay hai thiết bị đếm hai lần. Cần ràng buộc unique `(post_id, user_id)` ở DB; chỉ tăng khi insert tạo dòng mới. View không cần chính xác tuyệt đối: HyperLogLog nếu cần "người xem duy nhất".
:::

::::deep[Bền vững, key nóng và đối soát]
- **Bền**: Redis bật AOF `everysec` (mất tối đa ~1 s khi crash). Job định kỳ đọc bộ đếm đã đổi (đánh dấu bài "bẩn" trong một SET) và ghi xuống `post_count` theo lô; khi Redis mất dữ liệu, nạp lại từ `post_count` + đếm lại từ `post_like` cho bài nóng.
- **Key nóng**: một bài viral làm một slot nóng. Chia bộ đếm thành N key con (`post:{id}:like#0..#15`), mỗi lần ghi chọn ngẫu nhiên một key, đọc thì cộng N key (hoặc cache tổng ở local vài giây). Hoặc gom tăng trong bộ nhớ service 100 ms rồi mới `HINCRBY`.
- **Đối soát**: job hằng đêm so `count(*)` từ `post_like` với bộ đếm cho mẫu bài, sửa lệch.
- **Follower**: cùng mô hình; bảng `follow(follower_id, followee_id)` unique là nguồn sự thật, bộ đếm trong Redis.
- **Bảng `post_count`**: `SELECT` theo `post_id` thì ổn; chỉ phần ghi bị nghẽn.
- **Ước lượng đọc**: mỗi bài hiện trên feed kèm 4 số; phần ghi chủ yếu là view, like ít hơn.
- **Khoá dòng**: các `UPDATE` cùng dòng nối đuôi nhau chờ khoá.
- **Hash gọn**: hash ít field lưu dạng listpack; gom 1.000 bài vào một hash (`cnt:{post_id / 1000}` với field `{post_id}:like`) giảm overhead mỗi key (xem Bài 1 về ngưỡng listpack).
- **Tầng lạnh**: Redis Enterprise auto-tiering (RAM + SSD) hoặc Pika (tương thích giao thức Redis, lưu trên đĩa bằng RocksDB).
::::

## 5. Case study: bộ đếm thông báo broadcast chưa đọc

**Ý chính:** đừng tăng 10 triệu bộ đếm; mỗi user lưu "đã đọc tới thông báo nào", số chưa đọc tính lúc cần.

Yêu cầu: đếm broadcast (khuyến mãi, thông báo hệ thống) chưa đọc ở server, chính xác, 10 triệu user.

| | Cách 1: đếm cho mọi user | Cách 2: con trỏ mỗi user |
| --- | --- | --- |
| Ghi khi broadcast | `INCR unread:{user}` × 10 triệu: ~200 s ở ~50K lệnh/s | Thêm một broadcast có ID tăng dần |
| Đọc | `GET` | `ZCOUNT broadcasts (last_read +inf`, hoặc `latest_id − last_read_id` |
| Lãng phí | Phần lớn user không mở app | Một số mỗi user, O(log n) mỗi lần đọc |

::::deep[Chi tiết cách con trỏ]
- Broadcast có đối tượng (chỉ gửi user VIP) thì lọc theo nhóm, ví dụ một ZSET broadcast cho mỗi phân khúc.
- Yêu cầu gốc còn có độ trễ thấp; tính ở server, không ở frontend.
- Cách 1 còn mất vài giây nếu dùng pipeline và nhiều node.
- Broadcast lưu trong một ZSET hay bảng `broadcast`; mỗi user lưu `last_read_id`.
- Số chưa đọc = số broadcast có `id > last_read_id`; `latest_id − last_read_id` chỉ đúng nếu ID liên tục.
- Đọc hết thì cập nhật con trỏ. Client lấy số này khi mở app hoặc poll định kỳ.
::::

## 6. Năm bài toán nhỏ giải bằng Redis

**Ý chính:** nhận ra đúng cấu trúc Redis là nửa lời giải.

| Bài toán | Cấu trúc | Vì sao |
| --- | --- | --- |
| Đọc-tính-ghi bị race từ nhiều client | Lua script (hoặc `WATCH`/`MULTI`) | Lua chạy atomic, gọn hơn optimistic lock `WATCH` |
| Huỷ đơn sau 15 phút | ZSET, score = thời điểm chạy | Worker `ZRANGEBYSCORE` lấy việc tới hạn ([tự huỷ cuốc xe](/posts/redis-cau-truc-du-lieu-thuc-te)) |
| Đếm IP duy nhất mỗi ngày, sai số < 5% | HyperLogLog | 12 KB mỗi bộ đếm, sai số chuẩn 0,81% |
| Sách vừa "Fiction" vừa "Adventure" | Bitmap | Mỗi thể loại một bitmap theo `book_id`, giao bằng `BITOP AND` |
| API công khai "username đã có chưa" | Bloom filter | "Không có" là chắc chắn; "có" mới hỏi DB |

:::til[HyperLogLog đếm hàng tỷ phần tử chỉ với 12 KB]{level=mid}
HLL chỉ ước lượng (sai số ~0,81%), không lưu phần tử nên không trả lời được "IP này đã vào chưa". `PFMERGE` gộp nhiều ngày thành tuần.

Cách chạy: băm mỗi phần tử, nhìn chuỗi bit 0 đứng đầu dài nhất trong 16.384 nhóm; chuỗi càng dài thì càng nhiều phần tử khác nhau.
:::

::::deep[Chi tiết năm bài toán]
- Lua script đơn giản và nhanh hơn optimistic lock `WATCH`.
- ZSET dùng cho mọi kiểu hẹn giờ chạy một việc; xem [case study tự huỷ cuốc xe](/posts/redis-cau-truc-du-lieu-thuc-te).
- HyperLogLog giữ 12 KB bất kể số phần tử.
- Bitmap dùng để phân loại sách theo thể loại.
- Bloom filter chống dò username đổ vào DB; "có" có thể sai nhẹ.
::::


## Bài tập

### Bài 1: Ước lượng Redis cho bộ đếm

**Đề:** 500 triệu bài nóng, mỗi bài 4 bộ đếm (like, comment, share, view). Lưu mỗi bộ đếm một key string thì tốn bao nhiêu RAM? Gom theo hash 1.000 bài thì sao? Cần bao nhiêu node nếu mỗi node dùng 25 GB?

::::deep[Lời giải Bài 1]
- **Key riêng**: mỗi key string nhỏ tốn ~70–90 byte (dictEntry, SDS của key, robj, overhead allocator). 2 tỷ key × ~80 B ≈ 160 GB, cộng phân mảnh ~1,3 lần ≈ 210 GB → 9 node 25 GB. Còn vượt mức "250 triệu key/instance" thực tế, cần ≥ 8 node chỉ vì số key.
- **Hash gom 1.000 bài** (field `{post_id}:{loại}`, 4.000 field/hash): vượt ngưỡng listpack mặc định (`hash-max-listpack-entries 128`), nên gom nhỏ hơn: 32 bài/hash = 128 field. Mỗi field listpack ~15–20 byte → 2 tỷ × ~18 B ≈ 36 GB, cộng overhead key hash (15,6 triệu key × ~100 B ≈ 1,6 GB) ≈ 40 GB → 2 node, thêm replica.
- Kết luận: gom hash nhỏ tiết kiệm ~5 lần RAM. Cái giá: không đặt TTL riêng cho từng bộ đếm (Redis 7.4 mới có TTL theo field), và lệnh đọc phải biết cách tính key hash.
- Throughput: 1M QPS vẫn cần ~15–20 master, nên số node bị quyết định bởi CPU chứ không phải RAM. Đây là điều nên nói ra trong phỏng vấn.
::::

## Ghi nhớ

- [ ] Sáu tầng cache; càng gần client càng rẻ, càng khó xoá.
- [ ] Buffer khác cache: dữ liệu chưa có ở nơi khác, mất là mất thật.
- [ ] Một Redis ~50K SET/s, ~80K GET/s, ≤ 32 GB; số node thường do CPU quyết định.
- [ ] Bộ đếm like: unique `(post_id, user_id)` ở DB, `HINCRBY` ở Redis, gom lô.
- [ ] Key nóng: chia N key con hoặc gom tăng 100 ms.
- [ ] Broadcast chưa đọc: con trỏ `last_read_id`, không fan-out 10 triệu lệnh.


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
