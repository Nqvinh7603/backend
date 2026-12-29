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
### Yêu cầu và ước lượng tải của news feed
Feed xếp bài mới nhất trước, trả về dưới 100 ms, được trễ vài giây. Phần tốn nhất là **fan-out**, tức chép mỗi bài tới mọi follower.

| Đại lượng | Ước lượng |
| --- | --- |
| Đăng bài | ~580/giây (50M/ngày) |
| Đọc feed | ~6K/giây, đỉnh ~30K |
| Fan-out nếu push hết | ~116K ghi/giây |
| Lưu 5 năm | ~270 TB với 3 KB/bài, chưa tính replica |

### So sánh push và pull khi dựng feed
**Push** chép mã bài vào inbox của từng follower lúc đăng. **Pull** gom bài của những người mình theo dõi lúc đọc.

| | Push | Pull |
| --- | --- | --- |
| Đọc feed | Rất nhanh, đọc một inbox | Chậm, trộn N outbox |
| Đăng bài | Tốn, ghi cho mọi follower | Rẻ, ghi một lần |
| Celebrity | 100M lần ghi một bài | Vẫn ghi một lần |

### Mô hình lai push và pull cho người nổi tiếng
Bài của người thường được push. Bài của tài khoản trên 100K follower nằm ở cache riêng, trộn vào lúc đọc. Feed chỉ lưu mã bài, nội dung lấy sau từ cache (**hydrate**).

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

### Chỉ push cho người dùng còn hoạt động
Chép bài cho người không mở app là lãng phí. Nếu chỉ 20% follower hoạt động, số lần ghi giảm từ 116K còn 23K mỗi giây.

- Mở app gửi heartbeat, chặn trùng bằng `SET ... NX EX 86400`
- Heartbeat đầu ngày phát sự kiện `user-status`
- Người im lặng 7 ngày thì ngừng push
- Họ quay lại thì dựng feed bằng pull

### Đếm like cho bài viral bằng Kafka và Redis
Mỗi like là một dòng có khoá `(post_id, user_id)` nên không đếm trùng. Sự kiện like qua Kafka, gộp theo lô rồi mới cộng vào Redis.

- Gom 1 giây rồi gọi `HINCRBY ... likes 37` một lần
- 50K like/giây vào một bài còn vài lệnh Redis
- Key vẫn nóng thì chia N key con
- Định kỳ chép số đếm về database

### Ghi nhớ
- Push đọc rẻ ghi tốn, pull ngược lại, nên chọn mô hình lai.
- Feed lưu mã bài, nội dung lấy lúc đọc.
- Phân trang bằng cursor, không dùng offset.
- Ngưỡng celebrity để trong cấu hình, đo rồi chỉnh.
### Điểm phỏng vấn
- Celebrity 100M follower đăng bài thì sao? → Không fan-out, follower pull lúc đọc.
- Vì sao dùng cursor thay offset? → Bài mới chèn đầu làm offset lặp bài.
- Đếm 50K like/giây thế nào? → Gộp theo lô qua Kafka trước khi ghi Redis.
### Lỗi thường gặp
- Dựng feed lớn bằng SQL `JOIN`, không xuống dưới 100 ms.
- Chạy `UPDATE ... likes = likes + 1` khiến mọi request chờ khoá một dòng.
- Quên cắt inbox hoặc đặt TTL, bộ nhớ đầy dần.
::::

Một tài khoản có 100 triệu người theo dõi vừa đăng ảnh. Nếu chép bài đó vào feed của từng người, một lần bấm nút thành 100 triệu lần ghi. Nếu không chép gì, thì mỗi người mở app lại phải đi gom bài của tất cả những ai họ theo dõi. Cả đề news feed xoay quanh việc chọn làm phần việc đó lúc đăng bài hay lúc đọc.

## Từ SQL JOIN tới push (fan-out on write)

Cách đơn giản nhất là `JOIN` bảng follows với bảng posts, sắp theo thời gian, lấy 20 dòng. App nhỏ cứ dùng đúng câu đó. Khi bảng posts có vài tỷ dòng và một người theo dõi 500 tài khoản, câu này không xuống nổi dưới 100 ms, mà giờ cao điểm có 30.000 lượt mở feed mỗi giây.

Cách khác là chuẩn bị feed từ trước. Mỗi người có một hộp thư (inbox) trong Redis, chỉ chứa mã bài. Ai đăng bài thì hệ thống bỏ mã vào hộp thư của từng người theo dõi, lúc mở app chỉ đọc một hộp. Cách này gọi là push, hay fan-out on write. Gom bài lúc đọc thì gọi là pull.

Nhược điểm của push là số lần ghi. Với 50 triệu bài mỗi ngày, trung bình 200 người theo dõi, ta có 580 bài mới mỗi giây nhưng tới 116.000 lần ghi vào hộp thư. Con số lớn nhưng đều, Redis chia ra nhiều node thì chịu được. Cách này chỉ quá tải khi gặp tài khoản có hàng chục triệu người theo dõi.

## Mô hình lai: push cho người thường, pull cho người nổi tiếng

Tác giả có trên 100.000 người theo dõi thì hệ thống không chép mã bài vào hộp thư nữa, bài của họ nằm ở một cache riêng. Một người thường chỉ theo dõi vài chục tài khoản cỡ đó, nên lúc mở feed, đọc thêm vài chục danh sách ngắn rồi trộn vào vẫn đủ nhanh.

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

Trộn xong ta có 20 mã bài. Lúc này mới lấy nội dung, tên tác giả, số like từ cache bằng một lệnh `MGET`, bước này hay được gọi là hydrate. Nhờ hộp thư chỉ giữ mã, tác giả sửa hay xoá bài thì chỉ phải sửa một chỗ. Cả đường đọc mất chừng 2 ms cho hộp thư, 5 ms cho người nổi tiếng, 10 ms cho nội dung.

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

## Chỉ push cho người dùng còn hoạt động

Nhiều tài khoản cả tuần không mở app một lần. Nếu chỉ 20% người theo dõi còn hoạt động, lọc trước khi chép sẽ đưa 116.000 lần ghi xuống còn 23.000. Ai im lặng 7 ngày thì ngừng chép. Họ quay lại thì dựng feed một lần bằng cách pull, chậm hơn chút ở lần mở đầu tiên.

Lọc như vậy cũng đỡ RAM. 200 mã × 8 byte × 50 triệu người là 80 GB, nhưng đó mới tính riêng các mã bài. Sorted set quá 128 phần tử thì Redis đổi sang cấu trúc khác, tốn gấp nhiều lần, nên hãy tạo thử một hộp thư đầy rồi đo bằng `MEMORY USAGE` trước khi báo số máy.

Nếu phỏng vấn mà đề là một mạng nội bộ vài nghìn người, bạn cứ nói thẳng là chọn pull. Cách này ít phần phải vận hành hơn, và người phỏng vấn sẽ thấy bạn biết lúc nào chưa cần tới hộp thư.

## Bài tập

### Bài 1: Chọn push hay pull khi feed phải dưới 100 ms

Mỗi người theo dõi trung bình 500 tài khoản, feed phải dưới 100 ms, đỉnh 30.000 lượt mở mỗi giây. AI kết luận "chọn pull vì ghi rẻ, dễ mở rộng". Bạn trả lời sao?

::::deep[Lời giải Bài 1]
Mỗi lượt mở feed là 500 lần đọc rồi trộn. Nhân với 30.000 lượt thành 15 triệu lần đọc mỗi giây, không giữ được 100 ms.

Push toàn bộ thì quá tải ở tài khoản 100 triệu người theo dõi. Chọn cách lai: chép cho tác giả dưới ngưỡng, pull vài chục tài khoản lớn mà mỗi người theo dõi, và chỉ chép cho người còn hoạt động. Ý kiến của AI đúng khi app nhỏ hoặc mỗi người chỉ theo dõi vài tài khoản.
::::

### Bài 2: Bộ đếm like bị nghẽn khoá ở 50.000 like mỗi giây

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
