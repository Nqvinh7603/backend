---
title: "Thiết kế hệ thống chat kiểu Discord: lưu tin nhắn, giữ thứ tự và fan-out cho kênh 100K người online?"
level: senior
access: max
order: 550
subtopic: classic-designs
tier: extended
tags: [classic-design, chat, cassandra, fan-out]
posts: [thiet-ke-he-thong-chat-discord, pet-project-thuc-hanh]
related: [chat-websocket-vs-polling, news-feed-fan-out-on-write-vs-read]
quiz:
  question: "Một kênh có 100K người online, rải trên ~200 gateway node. Guild service fan-out một tin nhắn thế nào?"
  options:
    - "Gửi 100K bản qua broker, mỗi người dùng một bản"
    - "Ghi tin vào DB, client tự polling DB mỗi giây"
    - "Mỗi client mở kết nối riêng tới guild service để nhận"
    - "Gửi một bản cho mỗi gateway node, node tự đẩy tới user của nó"
  answer: 3
  why: "Gom theo gateway node: ~200 bản thay vì 100K, mỗi node đẩy tiếp qua WebSocket nó đang giữ. Polling DB với 100K người là hàng trăm nghìn query mỗi giây, phần lớn rỗng."
  wrong:
    - "100K bản cho một tin làm broker nghẽn. Gom theo node thì chỉ cần khoảng 200 bản."
    - "100K client polling mỗi giây là 100K query/giây lên DB, phần lớn rỗng, và tin còn trễ tới một giây."
    - "Client đã giữ WebSocket tới gateway node. Giữ 100K kết nối là việc của gateway, không phải của guild service."
---

## Trả lời ngắn

Client giữ **WebSocket tới gateway node**; message service gán **Snowflake id** (id do server cấp, tăng theo thời gian), ghi vào **Cassandra/ScyllaDB** theo kênh, rồi gửi **một bản cho mỗi gateway node**.

```mermaid
flowchart TD
  C["Client gửi tin qua API"] --> M["Message service<br/>gán Snowflake id"]
  M --> DB["ScyllaDB<br/>channel_id, bucket"]
  M -->|"publish sự kiện"| G["Guild service"]
  G -->|"một bản mỗi node"| GW["Gateway node"]
  GW -->|"WebSocket"| U["Người trong kênh"]
```




**3 ý phải nói:**

1. Snowflake id quyết định thứ tự.
2. Fan-out theo gateway node, không theo user.
3. Node chết: reconnect có jitter, tải bù.

## 1. Lưu tin nhắn thế nào?

Giống bưu điện chia thư: không giao từng lá tới từng nhà, mà gửi một bao cho mỗi bưu cục khu vực.

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

- **`bucket`** (ví dụ 10 ngày) để partition không phình mãi.
- Cuộn lịch sử là đọc một đoạn liên tiếp, cursor `?before=`.

## 2. Kênh 100K người online fan-out sao?

- 100K người rải trên ~200 gateway node: gửi **~200 bản**, mỗi node tự đẩy cho kết nối nó giữ.
- **Presence lazy**: trạng thái online chỉ gửi cho người đang xem danh sách.

## 3. Gateway node chết (50K kết nối)?

- Client reconnect với **backoff có jitter** (chờ tăng dần, lệch ngẫu nhiên) để không dồn cùng lúc.
- Resume bằng session id + sequence cuối; không được thì tải bù `?after=`.

## Câu hỏi nối tiếp

- **Cần thứ tự toàn cục không?** Không, chỉ trong một kênh.
- **Tìm kiếm tin nhắn?** Index bất đồng bộ sang Elasticsearch qua Kafka.
- **Bẫy:** "Sắp theo timestamp của client." Đồng hồ client lệch; dùng id server cấp.
