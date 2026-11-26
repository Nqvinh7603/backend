---
title: "Thiết kế hệ thống chat kiểu Discord: lưu tin nhắn, giữ thứ tự và fan-out cho kênh 100K người online?"
level: senior
access: pro
order: 200
tags: [classic-design, chat, cassandra, fan-out]
posts: [thiet-ke-he-thong-chat-discord, pet-project-thuc-hanh]
related: [chat-websocket-vs-polling, news-feed-fan-out-on-write-vs-read]
---

## Trả lời ngắn

Client giữ WebSocket tới gateway node; gửi tin qua API, message service gán Snowflake id, ghi vào ScyllaDB/Cassandra với partition `(channel_id, bucket thời gian)` và clustering theo `message_id` giảm dần, rồi publish sự kiện. Guild service biết mỗi phiên nằm ở gateway nào nên chỉ gửi một bản cho mỗi node kèm danh sách phiên. Thứ tự trong kênh do id tăng theo thời gian từ một nơi ghi duy nhất cho kênh; client tải lịch sử bằng `?before=` (cursor).

## Giải thích sâu

**Ước lượng:** 10 triệu người online, 1 tỉ tin/ngày ≈ 12K ghi/s, đỉnh ~50K; mỗi tin ~200 B → 200 GB/ngày, ghi nhiều và chỉ append.

**Data model:**

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint,
  author_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

`bucket` (ví dụ 10 ngày) chặn partition phình mãi với kênh hoạt động nhiều năm. Cuộn lịch sử là một range scan trên một partition. Chat 1–1 là conversation có hai thành viên; trạng thái đã đọc là `last_read_message_id` trên bảng thành viên.

**Vì sao Cassandra/ScyllaDB:** ghi tuần tự (LSM) rất nhanh, scale ngang, truy vấn luôn theo khoá. Đổi lại: không join, không transaction, xoá tạo tombstone làm chậm đọc, phải thiết kế bảng theo truy vấn, consistency điều chỉnh bằng quorum.

**Fan-out kênh 100K online:** không gửi 100K lời gọi riêng. Guild service gom theo gateway node (~200 node), mỗi node nhận một bản và tự đẩy cho kết nối của mình. Presence lười (chỉ gửi cho người đang xem danh sách), typing chỉ gửi cho người đang mở kênh, request coalescing khi nhiều người cùng tải một đoạn lịch sử.

**Gateway node chết (50K kết nối):** client reconnect với backoff có jitter, resume bằng session id + sequence cuối; không resume được thì tải bù `?after=`. Presence có khoảng ân hạn để không nhấp nháy offline/online.

## Mẹo trả lời / Câu hỏi nối tiếp

- Thứ tự toàn cục không cần; chỉ cần thứ tự trong một kênh, nên mỗi kênh được định tuyến về một shard/partition.
- Nối tiếp: "Tìm kiếm tin nhắn?" — index bất đồng bộ sang Elasticsearch qua Kafka.
- Ý ghi điểm: hot partition với kênh cực lớn; bucket nhỏ hơn và cache đoạn tin mới nhất.
- **Hiểu lầm thường gặp:** sắp theo timestamp của client. Đồng hồ client lệch; dùng id do server cấp.
