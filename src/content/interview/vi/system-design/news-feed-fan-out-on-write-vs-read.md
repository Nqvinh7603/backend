---
title: "Fan-out on write và fan-out on read khác nhau thế nào khi thiết kế news feed?"
level: mid
access: free
order: 530
subtopic: classic-designs
tags: [classic-design, news-feed, fan-out]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-celebrity-and-read-path, design-chat-system-discord]
quiz:
  question: "Người dùng đọc feed nhiều lần mỗi ngày nhưng hiếm khi đăng bài. Fan-out on write (push) cho được gì và trả giá gì?"
  options:
    - "Đọc feed rất nhanh, đổi lại mỗi lần đăng tốn O(số follower)"
    - "Đăng bài rất rẻ, đổi lại mỗi lần mở feed phải gom bài"
    - "Không trả giá gì, nên hệ thống thật chỉ dùng push"
    - "Đọc chậm hơn, nhưng inbox lưu được toàn bộ nội dung bài"
  answer: 0
  why: "Push chèn post id vào inbox từng follower lúc đăng, nên đọc chỉ là lấy inbox. Ghi rẻ, đọc đắt là mô tả của pull; với celebrity, giá ghi của push lớn tới mức phải dùng hybrid."
---

## Trả lời ngắn

**Fan-out on write** (push) chèn post id vào **inbox** của từng follower khi đăng: đọc rất nhanh, ghi tốn. **Fan-out on read** (pull) gom bài khi mở feed: ghi rẻ, đọc chậm. Hệ thống thật dùng **hybrid**.

```mermaid
flowchart TD
  P["Đăng bài"] --> Q{"Tác giả có<br/>rất nhiều follower?"}
  Q -->|"không"| W["Push: post id<br/>vào inbox follower"]
  Q -->|"có, celebrity"| R["Pull: gom lúc đọc"]
  W --> F["Mở feed: trộn,<br/>phân trang cursor"]
  R --> F
```

**3 ý phải nói:**

1. **Push**: đọc nhanh, ghi O(số follower); **pull**: ghi một lần, đọc đắt; **hybrid** chọn theo số follower và mức hoạt động.
2. Inbox **chỉ lưu post id**, nội dung được hydrate lúc đọc.
3. Phân trang bằng **cursor**, không offset; fan-out chạy **bất đồng bộ qua Kafka**.

## 1. Hai cách so với nhau thế nào?

| | Fan-out on write | Fan-out on read |
|---|---|---|
| Khi đăng | O(số follower) lần ghi | 1 lần ghi |
| Khi đọc | 1 lần đọc inbox | Gom từ N người, trộn, sắp |
| Latency đọc | Rất thấp | Cao, tăng theo số following |
| Lãng phí | Push cho người không mở app | Tính lại mỗi lần mở |
| Hợp với | User thường, read-heavy | Celebrity, user ít hoạt động |

## 2. Vì sao inbox chỉ lưu post id?

- Một bài nằm trong hàng nghìn inbox: lưu cả nội dung tốn **gấp nghìn lần** bộ nhớ.
- Sửa/xoá bài phải cập nhật hàng nghìn chỗ.
- Inbox là Redis sorted set `feed:{user_id}`, ~**800 id** gần nhất (8 byte mỗi id); lúc đọc hydrate nội dung, tác giả, like bằng `MGET`.

## 3. Vì sao cursor thay vì offset?

```text
ZREVRANGEBYSCORE feed:{uid} (cursor -inf LIMIT 0 20
```

- Bài mới liên tục chèn lên đầu: với `OFFSET 20`, trang 2 bị lệch, người dùng **thấy lại** bài cũ hoặc **bỏ sót**.
- Cursor là post id (hoặc score) cuối của trang trước; **Snowflake id** sắp theo thời gian nên dùng thẳng làm score.

## 4. Fan-out chạy ở đâu?

Bất đồng bộ: post service ghi bài → sự kiện Kafka → worker đọc follower **theo lô** → ghi vào inbox.

## Câu hỏi nối tiếp

- **Celebrity 100 triệu follower?** Pull cho họ, trộn lúc đọc (hybrid).
- **Người cuộn sâu hơn 800 bài?** Giới hạn độ dài inbox; cuộn sâu thì fallback sang pull.
- **Bẫy:** "Chọn một trong hai cho cả hệ thống." Gần như mọi mạng xã hội lớn dùng hybrid.

::::deep[Feed có ranking thay vì theo thời gian]
Feed xếp theo độ liên quan thêm một bước: gom **tập ứng viên** (inbox + bài celebrity, vài trăm id), chấm điểm bằng model hoặc luật (độ thân, độ mới, tương tác), rồi cắt top 20. Cursor lúc này không còn là timestamp; thường lưu snapshot tập ứng viên đã chấm theo phiên để trang 2 không bị trộn lại.
::::
