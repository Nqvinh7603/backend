---
title: "Thiết kế hệ thống chat kiểu Discord: lưu tin nhắn, giữ thứ tự và fan-out cho kênh 100K người online?"
level: senior
access: pro
order: 550
subtopic: classic-designs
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
---

## Trả lời ngắn

Client giữ **WebSocket tới gateway node**, gửi tin qua API; message service gán **Snowflake id**, ghi vào **ScyllaDB/Cassandra** theo partition `(channel_id, bucket thời gian)`, rồi **guild service** gửi **một bản cho mỗi gateway node**.

```mermaid
flowchart TD
  C["Client gửi tin qua API"] --> M["Message service<br/>gán Snowflake id"]
  M --> DB["ScyllaDB<br/>channel_id, bucket"]
  M -->|"publish sự kiện"| G["Guild service"]
  G -->|"một bản mỗi node"| GW["Gateway node"]
  GW -->|"WebSocket"| U["Người trong kênh"]
```

**3 ý phải nói:**

1. **Snowflake id do server cấp** quyết định thứ tự trong kênh; bảng sắp theo id giảm dần, lịch sử tải bằng cursor `?before=`.
2. Kênh 100K người online: **gom theo gateway node** (~200 node, mỗi node một bản), **presence lười** chỉ gửi cho người đang xem.
3. Gateway node chết: reconnect **backoff có jitter**, **resume** bằng session id + sequence cuối, không được thì tải bù `?after=`.

## 1. Ước lượng

| Đại lượng | Con số |
|---|---|
| Người online | 10 triệu |
| Tin | 1 tỉ/ngày ≈ 12K ghi/s, đỉnh ~50K |
| Dung lượng | ~200 B/tin → 200 GB/ngày, chỉ append |

## 2. Data model

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint,
  author_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

- **`bucket`** (ví dụ 10 ngày) chặn partition phình mãi với kênh sống nhiều năm.
- Cuộn lịch sử = một **range scan** trên một partition.
- Chat 1–1 là conversation hai thành viên; đã đọc = `last_read_message_id` trên bảng thành viên.

## 3. Vì sao Cassandra/ScyllaDB?

| Ưu | Nhược |
|---|---|
| Ghi tuần tự (LSM) rất nhanh | Không join, không transaction |
| Scale ngang | Xoá tạo tombstone làm chậm đọc |
| Truy vấn luôn theo khoá | Thiết kế bảng theo truy vấn; consistency chỉnh bằng quorum |

## 4. Fan-out cho kênh 100K người online?

- **Không** gửi 100K lời gọi riêng: guild service gom theo gateway node (~200 node), mỗi node nhận một bản và tự đẩy cho kết nối của mình.
- **Presence lười**: chỉ gửi cho người đang xem danh sách; typing chỉ cho người đang mở kênh.
- **Request coalescing** khi nhiều người cùng tải một đoạn lịch sử.

## 5. Gateway node chết (50K kết nối)?

- Client reconnect với **backoff có jitter**, resume bằng session id + sequence cuối.
- Không resume được thì tải bù `?after=`.
- Presence có **khoảng ân hạn** để không nhấp nháy offline/online.

## Câu hỏi nối tiếp

- **Cần thứ tự toàn cục không?** Không, chỉ trong một kênh; định tuyến mỗi kênh về một shard/partition.
- **Tìm kiếm tin nhắn?** Index bất đồng bộ sang Elasticsearch qua Kafka.
- **Bẫy:** "Sắp theo timestamp của client." Đồng hồ client lệch; dùng id server cấp.

::::deep[Hot partition với kênh cực lớn]
Kênh vài trăm nghìn người hoạt động liên tục làm một partition nhận phần lớn đọc và ghi. Cách giảm: **bucket nhỏ hơn** (theo ngày thay vì 10 ngày) để chia tải theo thời gian, **cache đoạn tin mới nhất** của kênh (đa số người chỉ đọc vài chục tin cuối), và gộp các request đọc trùng nhau (coalescing) trước khi chạm DB.
::::
