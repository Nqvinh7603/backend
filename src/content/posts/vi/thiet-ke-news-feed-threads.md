---
title: "Thiết kế news feed kiểu Threads: push, pull, hybrid và người nổi tiếng"
description: "Case study mạng xã hội microblogging 500 triệu user: yêu cầu, ước lượng có phép tính (và các con số sai hay gặp), API, data model trên ScyllaDB, so sánh fan-out khi ghi và khi đọc, mô hình lai cho celebrity, theo dõi user hoạt động, counter reaction, bài trending và cách trình bày trong 45 phút."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [news-feed, fan-out, case-study, scylladb, redis, kafka]
---

News feed là đề system design kinh điển vì buộc bạn chọn giữa ghi đắt và đọc đắt. Bài này đi đủ các bước phỏng vấn cho một mạng xã hội kiểu Threads; khung trình bày 45 phút đầy đủ có ở bài [URL shortener](/posts/thiet-ke-url-shortener).

:::summary
```mermaid
flowchart LR
  A["Tác giả đăng bài"] --> K["Kafka: post-created"]
  K --> FB["Feed builder"]
  FB -- "người thường: push" --> IN[("Inbox Redis<br/>200 id")]
  FB -- "celebrity: không fan-out" --> CC[("Cache bài celebrity")]
  R["Đọc feed"] --> IN
  R --> CC
  R --> H["Trộn, hydrate"]
```

- Quy mô: 50M DAU, ~580 bài/giây, đọc feed ~6K/giây, đỉnh ~30K; thứ đắt là **fan-out** 116K ghi/giây.
- **Push** (fan-out khi ghi): đọc nhanh, ghi đắt, chết với celebrity. **Pull** (fan-out khi đọc): ghi rẻ, đọc chậm.
- **Hybrid**: push cho người thường, pull cho celebrity, trộn lúc đọc; chỉ push cho user còn hoạt động.
- Feed chỉ lưu **id**; nội dung, tác giả, counter được **hydrate** từ cache lúc đọc.
- Counter like qua Kafka, gộp theo lô trước khi ghi Redis.

**Đọc tiếp nếu:** bạn sắp gặp đề "thiết kế news feed" trong phỏng vấn.
:::

::::sheet
### Yêu cầu và con số
Feed sắp **mới nhất trước**, trả dưới **100 ms**, chấp nhận trễ vài giây. Thứ đắt nhất là **fan-out**: chép mỗi bài tới mọi follower.

| Đại lượng | Ước lượng |
| --- | --- |
| Đăng bài | ~580/giây (50M/ngày) |
| Đọc feed | ~6K/giây, đỉnh ~30K |
| Fan-out nếu push hết | ~116K ghi/giây |
| Lưu 5 năm | ~270 TB với 3 KB/bài, chưa tính replica |

### Push và pull
**Push** chép post id vào inbox của từng follower lúc ghi; **pull** gom bài từ outbox của người mình theo dõi lúc đọc.

| | Push | Pull |
| --- | --- | --- |
| Đọc feed | Rất nhanh, đọc một inbox | Chậm, trộn N outbox |
| Đăng bài | Đắt, ghi mọi follower | Rẻ, ghi một lần |
| Celebrity | 100M lần ghi một bài | Không vấn đề |

### Mô hình lai
Push cho người thường, **không fan-out cho celebrity** (ví dụ > 100K follower), trộn lúc đọc. Feed chỉ lưu **id**, nội dung được hydrate từ cache.

```mermaid
flowchart TD
  A["Đăng bài"] --> K["Kafka post-created"]
  K --> FB["Feed builder"]
  FB -->|"người thường"| IN[("Inbox Redis")]
  FB -.->|celebrity| CC[("Cache bài celebrity")]
  R["Mở feed"] --> FS["Feed service"]
  FS --> IN
  FS --> CC
  FS --> H["Trộn 20 id, hydrate"]
```

### Chỉ push cho user hoạt động
Fan-out cho người không mở app là phí. Nếu chỉ 20% follower hoạt động, fan-out giảm 5 lần: 116K còn 23K ghi/giây.

- Heartbeat khi mở app, chặn trùng: `SET ... NX EX 86400`
- Lần đầu trong ngày phát sự kiện `user-status`
- 7 ngày im lặng: thành không hoạt động
- Quay lại: dựng feed bằng pull một lần

### Counter cho bài viral
Reaction ghi một dòng theo `(post_id, user_id)` để không đếm trùng. Số đếm đi qua **Kafka**, gộp theo lô rồi mới cộng vào Redis.

- Gom 1 giây rồi `HINCRBY ... likes 37` một lần
- 50K like/giây chỉ còn vài nghìn lệnh Redis
- Hoặc chia N key con, cộng lúc đọc
- Định kỳ chép từ Redis xuống DB

### Ghi nhớ
- Push đọc rẻ ghi đắt; pull ngược lại; chọn lai.
- Feed lưu id, hydrate nội dung và counter lúc đọc.
- Phân trang bằng cursor, không dùng offset.
- Ngưỡng celebrity là cấu hình, đo rồi chỉnh.
### Điểm phỏng vấn
- Celebrity 100M follower đăng bài? → Không fan-out, follower pull lúc đọc.
- Vì sao cursor thay vì offset? → Bài mới chèn đầu làm offset lặp bài.
- Bài viral 50K like/giây? → Gộp theo lô qua Kafka trước khi ghi Redis.
### Lỗi thường gặp
- Dựng feed bằng SQL `JOIN` follows với posts `ORDER BY`: không dưới 100 ms.
- `UPDATE ... likes = likes + 1` cho bài viral: dòng hay key nóng.
- Partition feed lớn vô hạn: quên TTL hoặc cắt bớt.
::::

## 1. Vấn đề

Bản đầu: feed là một câu SQL `JOIN follows ... ORDER BY created_at DESC LIMIT 20`. Với user theo dõi 500 người và bảng posts vài tỷ dòng, câu đó không bao giờ dưới **100 ms**, và đỉnh 30K lượt đọc mỗi giây làm DB quỳ.

## 2. Ý chính

Push giống bưu tá bỏ thư vào từng hộp thư; pull giống tự đi từng toà soạn lấy báo. Hybrid: báo địa phương bỏ hộp thư, báo lớn ai cũng đọc thì đặt ở sạp đầu ngõ.

| | Push | Pull |
| --- | --- | --- |
| Đọc feed | rất nhanh, một lần đọc inbox | chậm: N lần đọc outbox rồi trộn |
| Đăng bài | đắt: ghi vào inbox mọi follower | rẻ: một lần ghi |
| Celebrity 100M follower | 100M lần ghi cho một bài | không vấn đề |
| User không hoạt động | phí công chép bài | không tốn gì |

### 2.1 Hybrid chạy thế nào?

| Bước | Đường ghi (feed builder) | Đường đọc (feed service) |
| --- | --- | --- |
| 1 | lưu bài, phát `post-created` | đọc inbox 200 id từ Redis |
| 2 | tác giả thường hay celebrity (> 100K follower)? | đọc bài mới của celebrity mình theo dõi |
| 3 | thường: follower theo trang 1.000, lọc người hoạt động, `ZADD` vào inbox | k-way merge, lấy 20 id sau cursor |
| 4 | celebrity: không fan-out | hydrate bằng `MGET`, bỏ bài đã xoá |

Ngân sách 100 ms: inbox ~2 ms, bài celebrity ~5 ms, hydrate song song ~10 ms. Ngưỡng celebrity là cấu hình: chọn sao cho fan-out một bài xong dưới 5 giây.

### 2.2 Những gì làm hệ thống rẻ hơn

- **Chỉ push cho user hoạt động**: 20% follower hoạt động thì fan-out giảm 5 lần (116K → 23K ghi/giây). User quay lại sau 7 ngày: dựng feed bằng pull một lần.
- **Cursor, không offset**: bài mới chèn lên đầu làm `offset` lệch và lặp bài.
- **Like không ghi thẳng một dòng**: `UPDATE posts SET likes = likes + 1` cho bài viral là lock contention. Gộp theo lô qua Kafka, `HINCRBY` một lần mỗi giây.

## 3. Trong Java

```java
List<Long> feed(long userId, long cursor, int limit) {
    List<Long> inbox = redis.zrevrangeByScore("feed:" + userId, cursor - 1, 0, 200); // push
    List<List<Long>> sources = new ArrayList<>(List.of(inbox));
    for (long celeb : follows.celebritiesOf(userId))                                 // pull, thường vài chục
        sources.add(recentPosts.of(celeb, cursor));
    return kWayMerge(sources, limit);              // post_id là Snowflake: lớn hơn là mới hơn
}

void onPostCreated(Post p) {                       // feed builder, idempotent
    if (followerCount(p.authorId()) > CELEBRITY_THRESHOLD) return;
    for (List<Long> page : followers.pagesOf(p.authorId(), 1_000))
        for (long f : activeOnly(page))
            redis.zadd("feed:" + f, p.id(), p.id());   // ZADD lặp lại không tạo trùng
}
// tác giả 50K follower -> 50 việc con trên topic fanout-tasks, worker chết thì Kafka giao lại
```

::::deep[Ước lượng chi tiết]
| Đại lượng | Phép tính | Kết quả |
| --- | --- | --- |
| Đăng bài | 5 × 10⁷ / 86.400 | ~580/giây, đỉnh ×3 ≈ 1,7K |
| Đọc feed | 50M × 10 lần/ngày | ~5,8K/giây, đỉnh ×5 ≈ 30K |
| Fan-out push hết | 5 × 10⁷ × 200 follower | 10¹⁰/ngày ≈ 116K ghi/giây |
| Cache bài 7 ngày | 3 KB × 5 × 10⁷ × 7 | ~1 TB |
| Cache feed | 200 id × 8 byte × 50M DAU | ~80 GB |

Con số hay gặp "bình thường 1 QPS, đỉnh 5M QPS" sai cả hai đầu: tự tính từ DAU rồi nhân hệ số đỉnh 3–5. Người phỏng vấn chấm cách suy ra, không chấm con số tuyệt đối.
::::

## 4. Làm việc với AI

**Giao cho AI:** bảng ước lượng, schema CQL (`posts`, `user_posts`, `feed`, `followers`), sơ đồ hai đường ghi và đọc.

**Tự kiểm trong thiết kế AI đưa ra:**

- [ ] Có xử lý celebrity, không push thuần.
- [ ] Feed chỉ lưu id; phân trang bằng cursor.
- [ ] Fan-out idempotent theo `(user_id, post_id)`.
- [ ] Inbox có giới hạn kích thước hoặc TTL; `followers` của celebrity chia bucket.
- [ ] Counter like không ghi thẳng vào một dòng hay một key nóng.

## 5. Bài tập

### Bài 1: Chọn mô hình

AI kết luận "chọn pull vì dễ mở rộng, ghi rẻ". User trung bình theo dõi 500 người, mục tiêu feed dưới 100 ms. Bạn phản biện thế nào?

::::deep[Lời giải Bài 1]
Pull thuần là 500 lần đọc outbox rồi trộn cho mỗi lượt mở feed, nhân 30K lượt/giây lúc đỉnh là 15M lần đọc mỗi giây; không đạt 100 ms. Push thuần chết với celebrity (100M lần ghi một bài). Chốt **hybrid**: push cho tác giả dưới ngưỡng, pull cho vài chục celebrity mỗi user theo dõi, chỉ push cho user hoạt động. Điều kiện đổi lựa chọn: app nhỏ, user theo dõi ít người thì pull thuần đủ và đơn giản hơn.
::::

### Bài 2: Bài viral

Một bài nhận 50K like/giây. Counter đang là `UPDATE posts SET likes = likes + 1`. Đo được p99 API like 4 giây, DB có hàng nghìn lock wait. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
Mọi like ghi cùng một dòng: lock contention. Sửa: ghi `reactions (post_id, user_id)` để không đếm trùng, phát sự kiện vào Kafka; counter service gom 1 giây rồi `HINCRBY post:counters:{id} likes 50000` một lần. Key Redis vẫn nóng thì chia `likes:{id}:{0..15}`, cộng lúc đọc. Định kỳ chép xuống DB; số hiển thị lệch vài giây là chấp nhận được.
::::

## Tóm tắt

- Thứ đắt là fan-out, không phải đăng bài.
- Push đọc nhanh ghi đắt, pull ngược lại; chọn hybrid.
- Chỉ push cho user hoạt động; quay lại thì pull một lần.
- Feed chỉ lưu id, hydrate lúc đọc, phân trang bằng cursor.
- Counter gộp theo lô, không ghi thẳng một dòng.

Đọc thêm: [Thiết kế hệ thống chat](/posts/thiet-ke-he-thong-chat-discord).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| fan-out | /ˈfæn.aʊt/ | toả ra nhiều nơi | "Fan-out on write makes reads cheap but writes expensive." |
| inbox / outbox | /ˈɪn.bɑːks/ /ˈaʊt.bɑːks/ | hộp thư đến / đi | "Each user has an outbox of their own posts and an inbox of others'." |
| celebrity problem | /səˈleb.rə.ti ˈprɑː.bləm/ | vấn đề người nổi tiếng | "The celebrity problem is why I don't push for big accounts." |
| hydrate | /ˈhaɪ.dreɪt/ | điền dữ liệu đầy đủ vào id | "The feed stores IDs, and we hydrate them from the post cache." |
| reverse chronological | /rɪˈvɝːs ˌkrɑː.nəˈlɑː.dʒɪ.kəl/ | mới nhất trước | "For now the feed is reverse chronological, no ranking." |
| cursor-based pagination | /ˈkɝː.sɚ beɪst ˌpædʒ.əˈneɪ.ʃən/ | phân trang bằng con trỏ | "Cursor-based pagination avoids duplicates when new posts arrive." |
| eventual consistency | /ɪˈven.tʃu.əl kənˈsɪs.tən.si/ | nhất quán sau một lúc | "A few seconds of delay in the feed is acceptable." |
| hot partition | /hɑːt pɑːrˈtɪʃ.ən/ | partition bị dồn tải | "A celebrity's follower list becomes a hot partition." |
| engagement | /ɪnˈɡeɪdʒ.mənt/ | mức tương tác | "Trending is scored by engagement with time decay." |
| cold start | /koʊld stɑːrt/ | khởi động khi chưa có dữ liệu | "A returning user has a cold start, so we build their feed by pulling." |
