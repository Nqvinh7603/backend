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

Client giữ WebSocket tới gateway node. Message service gán Snowflake id (server cấp, tăng theo thời gian), ghi vào Cassandra/ScyllaDB theo kênh, rồi gửi một bản cho mỗi gateway node.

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

## 1. Partition tin nhắn theo kênh và khoảng thời gian

Mở một kênh ra, client cần các tin mới nhất, rồi mới tới tin cũ hơn. Bảng xếp theo đúng thứ tự đó:

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

Trong một partition, tin nằm liền nhau và mới nhất đứng đầu, nên một trang lịch sử là một đoạn đọc liên tiếp với cursor `?before=<message_id>`. `bucket` là một khoảng thời gian, ví dụ 10 ngày. Thiếu nó thì partition của kênh đông người lớn lên mãi.

## 2. Fan-out 200 bản cho kênh 100K người online

100K người rải trên khoảng 200 gateway node, trung bình 500 người mỗi node. Guild service chỉ gửi 200 bản, mỗi node tự đẩy tin qua các WebSocket nó đang giữ. Gửi riêng cho từng người thì một tin thành 100K bản qua broker.

Trạng thái online của 100K người đổi liên tục, nên chỉ gửi cho người đang mở danh sách thành viên.

## 3. Gateway node chết làm 50K client reconnect

Nếu cả 50K client nối lại ngay, các node còn sống dễ quá tải theo. Client phải chờ theo backoff có jitter, tức thời gian chờ tăng dần và lệch ngẫu nhiên.

Nối lại xong, client gửi session id và sequence cuối đã nhận để lấy tiếp phần thiếu. Phiên không còn thì gọi API với `?after=<message_id>` để tải bù.

## Câu hỏi nối tiếp

- **Cần thứ tự toàn cục không?** Không, chỉ cần đúng thứ tự trong một kênh.
- **Tìm kiếm tin nhắn?** Index bất đồng bộ sang Elasticsearch qua Kafka.
- **Bẫy:** Sắp tin theo timestamp của client thì máy nào lệch giờ có thể chèn câu trả lời lên trước câu hỏi. Sắp theo id do server cấp.
