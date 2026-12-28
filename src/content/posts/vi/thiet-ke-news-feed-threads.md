---
title: "Thiết kế news feed kiểu Threads: push, pull, hybrid và người nổi tiếng"
description: "Một tài khoản 100 triệu người theo dõi đăng bài, hệ thống nên chép bài đó đi đâu. Đi từ một câu SQL tới cách chép sẵn vào hộp thư, chừa người nổi tiếng ra, và hai lỗi nhỏ hay lọt vào code đọc feed."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [news-feed, fan-out, case-study, scylladb, redis, kafka]
---

:::summary
Dựng feed là chọn trả giá lúc ghi hay lúc đọc. Cách hay dùng là chép sẵn mã bài vào hộp thư của từng người theo dõi, riêng tài khoản quá đông người theo dõi thì không chép mà trộn vào lúc đọc. Người lâu không mở app cũng không cần chép, nhờ vậy số lần ghi giảm chừng năm lần.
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

Một tài khoản có 100 triệu người theo dõi vừa đăng ảnh. Nếu chép bài đó vào feed của từng người, một lần bấm nút thành 100 triệu lần ghi. Nếu không chép gì, thì mỗi người mở app lại phải đi gom bài của tất cả những ai họ theo dõi. Cả đề news feed xoay quanh chuyện trả cái giá đó vào lúc nào.

## Bắt đầu từ một câu SQL

Cách đơn giản nhất là `JOIN` bảng follows với bảng posts, sắp theo thời gian, lấy 20 dòng. App nhỏ cứ dùng đúng câu đó. Khi bảng posts có vài tỷ dòng và một người theo dõi 500 tài khoản, câu này không xuống nổi dưới 100 ms, mà giờ cao điểm có 30.000 lượt mở feed mỗi giây.

Vậy thì làm trước. Mỗi người có một hộp thư trong Redis, chỉ chứa mã bài. Ai đăng bài thì hệ thống bỏ mã vào hộp thư của từng người theo dõi, lúc mở app chỉ đọc một hộp. Cách này gọi là push, hay fan-out on write. Gom bài lúc đọc thì gọi là pull.

Cái giá của push nằm ở số lần ghi. Với 50 triệu bài mỗi ngày, trung bình 200 người theo dõi, ta có 580 bài mới mỗi giây nhưng tới 116.000 lần bỏ thư. Con số lớn nhưng đều, Redis chia ra nhiều node thì gánh được. Chỉ những tài khoản khổng lồ mới làm nó gãy.

## Chừa người nổi tiếng ra

Tác giả có trên 100.000 người theo dõi thì không bỏ thư nữa, bài của họ nằm ở một cache riêng. Một người thường chỉ theo dõi vài chục tài khoản cỡ đó, nên lúc mở feed, đọc thêm vài chục danh sách ngắn rồi trộn vào là vừa.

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

Ngưỡng 100.000 nên để trong cấu hình. Đo xem một bài mất bao lâu để tới hết hộp thư, rồi chỉnh sao cho dưới 5 giây.

Trộn xong ta có 20 mã bài. Lúc này mới lấy nội dung, tên tác giả, số like từ cache bằng một lệnh `MGET`, bước này hay được gọi là hydrate. Nhờ hộp thư chỉ giữ mã, tác giả sửa hay xoá bài thì chỉ phải đụng một chỗ. Cả đường đọc mất chừng 2 ms cho hộp thư, 5 ms cho người nổi tiếng, 10 ms cho nội dung.

```java
List<Long> feed(long userId, long cursor, int limit) {
    // score là double, làm tròn mất mấy bit cuối của Snowflake: đọc tới cursor rồi lọc id < cursor
    List<Long> inbox = redis.zrevrangeByScore("feed:" + userId, cursor, 0, 200);
    List<List<Long>> sources = new ArrayList<>(List.of(inbox));
    for (long celeb : follows.celebritiesOf(userId))      // thường vài chục
        sources.add(recentPosts.of(celeb, cursor));
    return kWayMerge(sources, cursor, limit);             // chỉ giữ id < cursor, lớn hơn là mới hơn
}

void onPostCreated(Post p) {
    if (followerCount(p.authorId()) > CELEBRITY_THRESHOLD) return;
    for (List<Long> page : followers.pagesOf(p.authorId(), 1_000))
        for (long f : activeOnly(page)) {
            redis.zadd("feed:" + f, p.id(), p.id());      // Kafka giao lại cũng không tạo bài trùng
            redis.zremrangeByRank("feed:" + f, 0, -201);  // chỉ giữ 200 bài mới nhất
        }
}
```

Có hai chỗ nhìn qua thì đúng mà chạy lại sai. Nhiều người viết `cursor - 1` để lấy trang sau. Score của sorted set là số `double`, chỉ giữ chính xác 53 bit, còn Snowflake dài hơn thế. Trừ 1 xong làm tròn lại ra đúng số cũ, và bài cuối trang trước hiện lại ở đầu trang sau. Chỗ thứ hai là quên cắt hộp thư, vài tháng sau Redis đầy mà không ai hiểu vì sao.

Phân trang thì dùng mã bài làm mốc như trên, đừng dùng `offset`. Đang cuộn mà có bài mới chen lên đầu là mọi thứ lệch đi một dòng, người đọc thấy bài lặp lại.

## Đừng bỏ thư cho người đã nghỉ chơi

Nhiều tài khoản cả tuần không mở app một lần. Nếu chỉ 20% người theo dõi còn hoạt động, lọc trước khi chép sẽ đưa 116.000 lần ghi xuống còn 23.000. Ai im lặng 7 ngày thì ngừng chép. Họ quay lại thì dựng feed một lần bằng cách pull, chậm hơn chút ở lần mở đầu tiên.

Lọc như vậy cũng đỡ RAM. 200 mã × 8 byte × 50 triệu người là 80 GB, nhưng đó mới là dữ liệu trần. Sorted set quá 128 phần tử thì Redis đổi sang cấu trúc khác, tốn gấp nhiều lần, nên hãy tạo thử một hộp thư đầy rồi đo bằng `MEMORY USAGE` trước khi báo số máy.

Nếu phỏng vấn mà đề là một mạng nội bộ vài nghìn người, bạn cứ nói thẳng là chọn pull. Ít việc phải trông hơn, và người phỏng vấn sẽ thấy bạn biết lúc nào chưa cần tới hộp thư.

## Bài tập

### Bài 1: AI chọn pull

Mỗi người theo dõi trung bình 500 tài khoản, feed phải dưới 100 ms, đỉnh 30.000 lượt mở mỗi giây. AI kết luận "chọn pull vì ghi rẻ, dễ mở rộng". Bạn trả lời sao?

::::deep[Lời giải Bài 1]
Mỗi lượt mở feed là 500 lần đọc rồi trộn. Nhân với 30.000 lượt thành 15 triệu lần đọc mỗi giây, không giữ được 100 ms.

Push toàn bộ thì gãy ở tài khoản 100 triệu người theo dõi. Chọn cách lai: chép cho tác giả dưới ngưỡng, pull vài chục tài khoản lớn mà mỗi người theo dõi, và chỉ chép cho người còn hoạt động. Ý kiến của AI đúng khi app nhỏ hoặc mỗi người chỉ theo dõi vài tài khoản.
::::

### Bài 2: 50.000 like mỗi giây vào một bài

Bộ đếm đang là `UPDATE posts SET likes = likes + 1`. p99 của API like là 4 giây, database có hàng nghìn lock wait. Tìm nguyên nhân và sửa.

::::deep[Lời giải Bài 2]
Mọi lượt like cùng sửa một dòng nên phải xếp hàng chờ khoá của nhau.

Ghi mỗi lượt thành một dòng `reactions (post_id, user_id)` để một người không like được hai lần, rồi phát sự kiện vào Kafka. Một service đếm gom trong một giây và cộng một lần: `HINCRBY post:counters:{id} likes 50000`. Key đó vẫn nóng thì chia thành `likes:{id}:0` tới `likes:{id}:15`, lúc đọc cộng lại. Thỉnh thoảng chép số về database. Số hiển thị trễ vài giây thì không ai phiền.
::::

Bài tiếp theo hợp để tập là [hệ thống chat](https://steelreed.com/posts/thiet-ke-he-thong-chat-discord/), nơi trễ vài giây là không được.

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
