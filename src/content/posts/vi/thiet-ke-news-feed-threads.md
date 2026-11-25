---
title: "Thiết kế news feed kiểu Threads: push, pull, hybrid và người nổi tiếng"
description: "Case study mạng xã hội microblogging 500 triệu user: yêu cầu, ước lượng có phép tính (và các con số sai hay gặp), API, data model trên ScyllaDB, so sánh fan-out khi ghi và khi đọc, mô hình lai cho celebrity, theo dõi user hoạt động, bộ đếm reaction, bài trending và cách trình bày trong 45 phút."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [news-feed, fan-out, case-study, scylladb, redis, kafka]
---

News feed là đề system design kinh điển vì buộc bạn chọn giữa ghi đắt và đọc đắt. Bài này đi đủ các bước phỏng vấn cho một mạng xã hội kiểu Threads; khung trình bày 45 phút đầy đủ có ở bài [URL shortener](/posts/thiet-ke-url-shortener).

:::summary
- Quy mô: 50M DAU, 50M bài/ngày (~580/giây), đọc feed ~6K/giây, đỉnh ~30K; "1 QPS bình thường, 5M QPS đỉnh" là sai.
- **Push** (fan-out khi ghi): chép post id vào inbox từng follower; đọc nhanh, ghi đắt, chết với celebrity.
- **Pull** (fan-out khi đọc): mở feed mới gom bài từ outbox người mình theo dõi; ghi rẻ, đọc chậm.
- **Hybrid**: push cho người thường, pull cho celebrity, trộn lúc đọc; chỉ push cho user còn hoạt động.
- Feed chỉ lưu **id**; nội dung, tác giả, bộ đếm được "hydrate" từ cache lúc đọc.
- Bộ đếm like qua Kafka, gộp theo lô trước khi ghi Redis.
- Bẫy số 1: feed là một câu SQL `JOIN` follows với posts `ORDER BY created_at`; ở quy mô này không bao giờ dưới 100 ms.

**Hình dung:** push là bưu tá bỏ thư vào từng hộp thư; pull là tự đi từng toà soạn lấy báo. Hybrid: báo địa phương bỏ hộp thư, báo lớn ai cũng đọc thì đặt ở sạp đầu ngõ.
:::

::::sheet
### Yêu cầu và con số
Feed sắp **mới nhất trước**, trả dưới **100 ms**, chấp nhận trễ vài giây. Thứ đắt nhất là **fan-out**: chép mỗi bài tới mọi follower.

| Đại lượng | Ước lượng |
| --- | --- |
| Đăng bài | ~580/giây (50M/ngày) |
| Đọc feed | ~6K/giây, đỉnh ~30K |
| Fan-out nếu push hết | ~116K ghi/giây |
| Lưu 5 năm | ~730 TB, chưa tính replica |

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

### Bộ đếm cho bài viral
Reaction ghi một dòng theo `(post_id, user_id)` để không đếm trùng. Số đếm đi qua **Kafka**, gộp theo lô rồi mới cộng vào Redis.

- Gom 1 giây rồi `HINCRBY ... likes 37` một lần
- 50K like/giây chỉ còn vài nghìn lệnh Redis
- Hoặc chia N key con, cộng lúc đọc
- Định kỳ chép từ Redis xuống DB

### Ghi nhớ
- Push đọc rẻ ghi đắt; pull ngược lại; chọn lai.
- Feed lưu id, hydrate nội dung và bộ đếm lúc đọc.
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

## 1. Hỏi yêu cầu

**Ý chính:** chốt năm chức năng và hỏi ngay câu quyết định thiết kế: user quan tâm bài nào nhất.

| Câu hỏi | Trả lời |
| --- | --- |
| Bao nhiêu user, bao nhiêu DAU? | 500M user, 50M DAU |
| Mỗi user đăng bao nhiêu bài/ngày? | 1 bài mỗi DAU |
| Trung bình bao nhiêu comment/bài? | 10 |
| User quan tâm bài nào nhất? | bài trong 7 ngày gần nhất và bài trending |

Câu cuối quan trọng nhất: chỉ cần cache 7 ngày. Phi chức năng: feed **dưới 100 ms**, bài mới tới follower trong vài giây, chấp nhận **eventual consistency**.

::::deep[Thêm về yêu cầu]
- Chức năng: B theo dõi A; A đăng bài chỉ có chữ; B nhận thông báo; feed sắp **mới nhất trước** (chưa xếp hạng bằng ML); like, comment, share kèm số reaction.
- Feed sắp reverse chronological. Câu "bài 7 ngày" cho phép bỏ qua dữ liệu cũ khi dựng feed.
- Phi chức năng còn: mở rộng được, sẵn sàng cao. Eventual consistency nghĩa là feed của B chậm vài giây so với lúc A đăng là được.
::::

## 2. Ước lượng

**Ý chính:** ghi bài ít, đọc feed nhiều hơn 10 lần, thứ đắt nhất là fan-out: 10 tỷ lần ghi inbox mỗi ngày.

| Đại lượng | Phép tính | Kết quả |
| --- | --- | --- |
| Đăng bài | 5 × 10⁷ / 10⁵ | **500–580/giây**, đỉnh ×3 ≈ 1,7K/giây |
| Comment | 10 × 50M = 500M/ngày | **5,8K/giây** |
| Đọc feed | 50M × 10 = 5 × 10⁸/ngày | **5,8K/giây**, đỉnh ×5 ≈ **30K/giây** |
| Fan-out push hết | 5 × 10⁷ × 200 = 10¹⁰/ngày | **116K/giây**; chỉ user hoạt động (20%) ~23K/giây |
| Lưu trữ 5 năm | 8 KB × 5 × 10⁷ × 1.825 ngày | **730 TB**; ×3 replica ≈ 2,2 PB |
| Cache bài 7 ngày | 3 KB × 5 × 10⁷ × 7 | **1 TB** |
| Cache feed | 200 id × 8 byte ≈ 1,6 KB × 50M DAU | **80 GB** |

:::pitfall[Throughput hay gặp không khớp với chính đề bài]{level=mid}
"Bình thường 1 QPS, đỉnh 5M QPS": 1 QPS quá nhỏ cho 50M DAU; 5M QPS là cả 50M DAU làm mới feed mỗi 10 giây. Tự tính từ DAU rồi nhân hệ số đỉnh 3–5.
:::

::::deep[Giả định và ghi chú của phép tính]
- Giả định (nói rõ khi phỏng vấn): mỗi DAU mở feed 10 lần/ngày, trung bình 200 follower, bài 3 KB (khá rộng rãi với bài chỉ có chữ), comment 500 byte.
- Mỗi lần đọc kéo 20 bài, tức ~600K lần đọc bài/giây lúc đỉnh, phải phục vụ từ cache.
- Mỗi bài kèm comment = 3 + 10 × 0,5 = 8 KB; làm tròn 2.000 ngày thì ra 800 TB.
- Cache bài 7 ngày là một cụm Redis vài chục node. Cache feed thêm overhead cấu trúc Redis có thể gấp vài lần.
- Người phỏng vấn đánh giá cách suy ra con số, không phải con số đúng tuyệt đối. Dòng "500 B/post" đi kèm đề thật ra là 500 byte mỗi **comment** (công thức `3 + 0,5 × 10` cho thấy vậy).
::::

## 3. API và data model

**Ý chính:** feed là danh sách id có thứ tự theo từng user, phân trang bằng cursor; mỗi bảng partition theo đúng thứ được tra.

```http
POST /api/v1/posts                      { "content": "..." }           → 201 { "postId": "..." }
GET  /api/v1/feed?cursor=<postId>&limit=20                             → 200 { "items": [...], "nextCursor": "..." }
POST /api/v1/users/{id}/follow          → 204
POST /api/v1/posts/{id}/reactions       { "type": "LIKE" }             → 204
GET  /api/v1/posts/{id}/comments?cursor=...
```

Feed dùng **cursor** (id bài cuối đã xem), không `offset`: bài mới chèn lên đầu làm `offset` lệch và lặp bài ([REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao)).

```sql
-- ScyllaDB (CQL). post_id là Snowflake: tăng theo thời gian nên sắp được.
CREATE TABLE posts (post_id bigint PRIMARY KEY, author_id bigint, content text,
                    status text, created_at timestamp, updated_at timestamp);

CREATE TABLE user_posts (author_id bigint, post_id bigint,          -- outbox của tác giả
                         PRIMARY KEY (author_id, post_id)) WITH CLUSTERING ORDER BY (post_id DESC);

CREATE TABLE feed (user_id bigint, post_id bigint, author_id bigint, -- inbox của người đọc
                   PRIMARY KEY (user_id, post_id)) WITH CLUSTERING ORDER BY (post_id DESC)
                   AND default_time_to_live = 2592000;              -- giữ 30 ngày

CREATE TABLE followers (user_id bigint, follower_id bigint, PRIMARY KEY (user_id, follower_id));
CREATE TABLE following (user_id bigint, followee_id bigint, PRIMARY KEY (user_id, followee_id));
```

:::pitfall[Một partition feed lớn vô hạn]{level=senior}
`feed` theo `user_id` chỉ thêm, không bớt: vài năm sau thành partition hàng chục MB. Giữ TTL (ví dụ 30 ngày) hoặc cắt định kỳ; `followers` của celebrity 100M dòng thì chia bucket `(user_id, bucket)`.
:::

::::deep[Ghi chú data model]
- Partition: bài theo `post_id`, feed theo `user_id`, outbox theo `author_id`.
- Hay gặp thiết kế có cột `order` trong bảng Feed; dùng `post_id` kiểu Snowflake làm clustering key thì thứ tự có sẵn. User và gói dịch vụ để ở PostgreSQL.
- Partition feed lớn đọc chậm và gây áp lực compaction. TTL 30 ngày vì user chỉ quan tâm 7 ngày.
::::

## 4. Push, pull hay lai

**Ý chính:** push dồn chi phí vào lúc ghi, pull dồn vào lúc đọc; không mô hình nào một mình sống được với cả người thường lẫn celebrity.

| | Push | Pull |
| --- | --- | --- |
| Đọc feed | rất nhanh, một lần đọc inbox | chậm: N lần đọc outbox rồi trộn |
| Đăng bài | đắt: ghi vào inbox của mọi follower | rẻ: một lần ghi |
| Celebrity 100M follower | 100M lần ghi cho một bài, bài tới follower trễ hàng phút | không vấn đề |
| User không hoạt động | phí công và chỗ chép bài cho người không đọc | không tốn gì |
| Unfollow | phải dọn bài cũ trong inbox | tự đúng |
| Theo dõi chủ đề (tech, travel) | phải fan-out theo cả chủ đề | dễ thêm nguồn |

Chốt **lai**: pull thuần không đạt 100 ms khi user theo dõi 500 người.

```mermaid
flowchart LR
  A[Tác giả đăng bài] --> PS[Post service]
  PS --> PDB[(posts, user_posts)]
  PS --> K[Kafka: post-created]
  K --> FB[Feed builder]
  FB -->|tác giả thường, follower đang hoạt động| IN[(Inbox: Redis + feed table)]
  FB -.->|celebrity| X[Không fan-out, chỉ cache bài gần đây]
  R[Người đọc mở feed] --> FS[Feed service]
  FS --> IN
  FS -->|pull bài mới của celebrity mình theo dõi| CC[(Cache bài gần đây của celebrity)]
  FS --> H[Hydrate: nội dung, tác giả, bộ đếm]
```

| Bước | Đường ghi (feed builder) | Đường đọc (feed service) |
| --- | --- | --- |
| 1 | Lưu bài, ghi `user_posts`, phát `post-created` | Đọc inbox 200 id từ Redis |
| 2 | Hỏi relationship service: thường hay celebrity (> 100K follower)? | Đọc bài mới của celebrity mình theo dõi từ cache |
| 3 | Thường: follower theo trang 1.000, lọc người hoạt động, `LPUSH` + `LTRIM` 200 + bảng `feed` | k-way merge, lấy 20 id sau cursor |
| 4 | Celebrity: không fan-out, chỉ cache bài gần đây | **Hydrate** bằng `MGET`, bỏ bài đã xoá hoặc đã unfollow |

Ngân sách 100 ms: inbox ~2 ms, bài celebrity ~5 ms, hydrate song song ~10 ms.

:::tradeoff[Ngưỡng celebrity đặt ở đâu]{level=senior}
Ngưỡng thấp (10K): ít fan-out, đọc trộn nhiều nguồn hơn. Ngưỡng cao (1M): đọc nhanh, nhưng người 900K follower vẫn là 900K lần ghi mỗi bài. Chọn sao cho fan-out một bài dưới mục tiêu độ trễ (5 giây ở 100K ghi/giây ⇒ ~500K follower); ngưỡng là cấu hình.
:::

::::deep[Chi tiết đường ghi: chia trang follower, idempotent và ưu tiên]
- **Push và pull**: mỗi user có outbox (bài mình đăng) và inbox (bài của người mình theo dõi); push chép post id vào inbox từng follower, đọc feed chỉ là đọc inbox. Pull không có inbox: lấy danh sách người mình theo dõi, đọc outbox từng người, trộn và sắp.
- Hay gặp kết luận "chọn pull vì dễ mở rộng", rồi thiết kế cuối lại là lai.
- Số celebrity một user theo dõi thường ít, vài chục. Hydrate lấy nội dung bài, thông tin tác giả, bộ đếm từ cache. Ngân sách 100 ms còn dư cho mạng và serialize.
- Ngưỡng: đo thêm số celebrity trung bình một user theo dõi; ngưỡng không phải hằng số.
- **Chia việc**: một sự kiện `post-created` của tác giả 50K follower sinh 50 việc con (mỗi việc 1.000 follower) vào topic `fanout-tasks`. Nhiều worker xử lý song song; một worker chết thì Kafka giao lại việc đó.
- **Idempotent**: ghi inbox bằng khoá `(user_id, post_id)` nên giao lại không tạo trùng. Với Redis list, kiểm tra trước bằng một set phụ hoặc dùng ZSET với score = post_id (ZADD tự idempotent).
- **Ưu tiên**: fan-out cho user đang online trước (đọc từ presence), user offline nhưng còn "hoạt động" sau.
- **Backpressure**: khi worker tụt lại (Kafka lag tăng), feed chậm nhưng không mất; theo dõi lag như một SLO "bài xuất hiện trong feed trong 5 giây".
- **Unfollow**: không dọn inbox ngay. Lúc hydrate, lọc bài của người không còn theo dõi bằng tập `following` trong cache. Job nền dọn sau.
- **Xoá bài**: đổi `status`; lúc hydrate bỏ bài có status khác `ACTIVE`. Không cần đi xoá ở 10 triệu inbox.
::::

## 5. Theo dõi user hoạt động

**Ý chính:** fan-out cho người không mở app là phí; đánh dấu "hoạt động" bằng heartbeat, chặn bớt bằng Redis, đổi trạng thái sau 7 ngày im lặng.

| Bước | Cách làm |
| --- | --- |
| Chặn lượt thừa | `SET user:active:{id} <ts> NX EX 86400`: chỉ lần đầu trong ngày đi tiếp |
| Lần đầu trong ngày | Phát vào `user-status`; **segmentation service** cập nhật tập hoạt động, 7 ngày im lặng thì "không hoạt động" |
| User quay lại | Inbox rỗng: dựng feed bằng pull một lần, ghi vào inbox |

:::tradeoff[Theo dõi user hoạt động: tiết kiệm lớn, thêm độ phức tạp]{level=mid}
20% follower hoạt động thì fan-out giảm 5 lần (116K → 23K ghi/giây). Cái giá: liveness service, topic, segmentation service, đường cold start chậm hơn một lần. Đáng làm ở quy mô này, app nhỏ thì không.
:::

::::deep[Thêm về user hoạt động]
- Heartbeat là mở app hoặc làm mới feed. Định nghĩa "hoạt động" là quyết định nghiệp vụ (ví dụ đăng nhập trong 7 ngày).
- 50M DAU × vài chục lượt/ngày: các lần sau lần đầu dừng ở Redis.
- Đổi trạng thái sau 7 ngày chính là bài toán liveness và timing wheel ở quy mô ngày.
- User quay lại sau khi dựng feed bằng pull thì nhận push như bình thường. Inbox Redis cũng nhỏ đi tương ứng khi lọc user hoạt động.
::::

## 6. Reaction, bộ đếm, thông báo và trending

**Ý chính:** reaction là một dòng theo `(post_id, user_id)` để không đếm trùng; số đếm qua Kafka và gộp theo lô trước khi cộng vào Redis.

| Việc | Cách làm |
| --- | --- |
| Ghi reaction | `reactions (post_id, user_id, type)`, phát vào topic `reactions` |
| Counter service | Gom 1 giây hoặc 10 sự kiện, `HINCRBY post:counters:{id} likes 37` một lần |
| Thông báo | Nghe `post-created`; celebrity thì gửi theo lô, giới hạn tốc độ |
| Trending | `(likes + 2·comments + 3·shares) / (tuổi_giờ + 2)^1,5`, top-k bằng ZSET |

:::pitfall[UPDATE posts SET likes = likes + 1 cho bài viral]{level=senior}
Mỗi like ghi cùng một dòng: lock tranh chấp ở DB, key nóng ở Redis; 50K like/giây sẽ nghẽn. Gộp theo lô, hoặc chia `likes:{id}:{0..15}` rồi cộng lúc đọc; đừng `COUNT(*)` lúc đọc.
:::

::::deep[Thêm về bộ đếm và trending]
- Like hai lần vẫn là một dòng. Bài viral 50K like/giây chỉ thành vài nghìn lệnh Redis.
- Định kỳ chép bộ đếm từ Redis xuống DB; số hiển thị lệch vài giây hay vài đơn vị là chấp nhận được.
- Thông báo celebrity ưu tiên user bật thông báo cho tác giả đó.
- Trending là job luồng tính điểm tương tác giảm dần theo thời gian. Rule engine hoặc mô hình ML gắn nhãn chủ đề (tech, business, health) để có trending theo chủ đề.
::::

## 7. Thiết kế tổng thể

**Ý chính:** mỗi service sở hữu dữ liệu của mình, nói chuyện qua Kafka; feed builder là tim đường ghi, feed service là tim đường đọc.

```mermaid
flowchart TB
  C[Client] --> GW[API gateway]
  GW --> PS[Post service]
  GW --> FS[Feed service]
  GW --> RS[Reaction service]
  GW --> REL[Relationship service]
  GW --> LV[Liveness service]
  PS --> KP[Kafka: post-created]
  KP --> FB[Feed builder]
  KP --> NS[Notification service]
  FB --> FD[(Feed: Redis + ScyllaDB)]
  FS --> FD
  RS --> KR[Kafka: reactions]
  KR --> CS[Counter service]
  CS --> RC[(Redis counters)]
  LV --> KU[Kafka: user-status]
  KU --> SG[Segmentation service]
  FB --> SG
  FB --> REL
```

Quan hệ follow: hai bảng kề (`followers`, `following`) trên ScyllaDB là đủ cho tra một bước; graph DB (Neo4j) chỉ đáng khi gợi ý "bạn của bạn" nhiều bước.

::::deep[Các tình huống lỗi và cách hệ thống phản ứng]
| Sự cố | Ảnh hưởng | Phản ứng |
| --- | --- | --- |
| Feed builder tụt lại (Kafka lag) | bài mới xuất hiện chậm | thêm worker, ưu tiên user online; feed vẫn đọc được |
| Mất Redis inbox của một shard | user thuộc shard đó thấy feed rỗng | dựng lại từ bảng `feed` trên ScyllaDB hoặc pull |
| Celebrity đăng bài, triệu người mở cùng lúc | key bài đó nóng | cache trong tiến trình vài giây, nhân bản key nóng |
| Relationship service chậm | feed builder không biết thường hay celebrity | cache phân loại tác giả, mặc định coi là celebrity (không fan-out) khi không chắc |
| Counter service chết | số like đứng yên | sự kiện còn trong Kafka, xử lý tiếp khi sống lại; số đếm "eventually" đúng |
| Notification gửi trùng | user nhận hai thông báo | khoá idempotency theo `(user_id, post_id)` với TTL |
::::

## 8. Trình bày trong 45 phút

**Ý chính:** 15 phút cho push/pull/hybrid, phần người phỏng vấn muốn nghe nhất.

| Phút | Việc |
| --- | --- |
| 0–5 | Yêu cầu, hỏi "user quan tâm bài nào" |
| 5–10 | Ước lượng: fan-out 116K ghi/giây |
| 10–20 | API (cursor), bảng `posts`, `user_posts`, `feed`, `followers` |
| 20–35 | Push, pull, chốt hybrid, user hoạt động |
| 35–42 | Bộ đếm, thông báo, trending, sự cố |
| 42–45 | Tóm ba quyết định chính |

::::deep[Lời nói cho từng phút]
- 0–5 hỏi thêm "feed sắp theo thời gian hay xếp hạng". Con số fan-out 116K ghi/giây là lý do cả bài tồn tại.
- 20–35: vẽ push, nêu vấn đề celebrity; vẽ pull, nêu vấn đề latency; chốt hybrid, đường ghi và đường đọc.
- Ba quyết định: hybrid fan-out, feed chỉ lưu id rồi hydrate, chỉ push cho user hoạt động.
- Phân bổ: 5 phút yêu cầu, 5 phút ước lượng, 10 phút API và data model, 15 phút push/pull/hybrid, 7 phút lỗi và mở rộng, 3 phút tóm tắt.
::::

Bài tập tiếp theo có lời giải ở [thiết kế hệ thống chat](/posts/thiet-ke-he-thong-chat-discord).

## Ghi nhớ

- [ ] Tự tính đọc feed, ghi bài và fan-out mỗi giây từ DAU, chỉ ra con số hay gặp sai ở đâu.
- [ ] So sánh push và pull trên sáu tiêu chí, giải thích vì sao chọn lai.
- [ ] Vẽ đường ghi (feed builder) và đường đọc (trộn, hydrate).
- [ ] Theo dõi user hoạt động mà không làm quá tải hệ thống.
- [ ] Đếm like cho bài viral mà không có dòng hay key nóng.
- [ ] Feed chỉ lưu id, phân trang bằng cursor.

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
