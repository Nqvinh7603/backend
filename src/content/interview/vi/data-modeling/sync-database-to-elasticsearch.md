---
title: "Đồng bộ dữ liệu từ PostgreSQL/MySQL sang Elasticsearch thế nào cho đúng?"
level: senior
access: pro
order: 1290
tags: [elasticsearch, cdc, outbox, consistency]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-reindex-analyzer-shard-count, elasticsearch-bool-filter-nested-refresh, homestay-booking-prevent-double-booking]
---

## Trả lời ngắn

Không ghi đôi (dual write) từ ứng dụng. Dùng outbox trong cùng transaction hoặc CDC (Debezium đọc WAL/binlog qua Kafka), ghi vào ES idempotent với `_id` = khoá chính và `version_type=external` lấy version của dòng, kèm job đối soát định kỳ và một luồng reindex toàn bộ từ DB. ES chỉ là bản sao để tìm kiếm; quyết định cần chính xác (còn hàng, còn phòng) vẫn kiểm tra ở DB.

## Giải thích sâu

### Vì sao ghi đôi hỏng

- DB commit, ES lỗi (timeout, mạng) → lệch vĩnh viễn, không ai biết.
- ES thành công, DB rollback → tìm thấy bản ghi không tồn tại.
- Hai request đồng thời có thể đến ES sai thứ tự → bản cũ đè bản mới.

### Kiến trúc đúng

```text
App ── tx ──▶ DB (bảng nghiệp vụ + outbox)
               │ WAL/binlog
           Debezium ──▶ Kafka (key = entity id) ──▶ Indexer ──▶ ES
```

- Key Kafka = id thực thể để sự kiện cùng bản ghi giữ thứ tự trong một partition.
- Indexer đọc lại bản ghi đầy đủ từ DB hoặc dùng payload sự kiện, ghi `PUT /products/_doc/{id}?version={row_version}&version_type=external`: sự kiện cũ đến muộn bị từ chối (409), retry an toàn.
- Xoá: CDC phát tombstone → indexer xoá document.
- Bulk API theo lô để giảm overhead.

### Đối soát

Job so số lượng / checksum theo khoảng id hoặc `updated_at`, sửa lệch; luồng reindex toàn bộ để khôi phục sau sự cố hoặc khi đổi mapping.

### Dữ liệu đổi liên tục

Lịch trống theo ngày của phòng đổi mỗi lần đặt; đưa vào ES nghĩa là reindex liên tục và vẫn trễ vài giây. Đưa thông tin thô để lọc bớt ứng viên, kiểm tra cuối cùng ở DB.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Độ trễ đồng bộ bao nhiêu là chấp nhận được?" — nêu SLO (ví dụ p99 < 5 s) và metric consumer lag.
- Document gộp nhiều bảng (sản phẩm + giá + tồn kho): thay đổi ở bảng con phải kích hoạt reindex document cha.
- Ý Senior: logstash/JDBC polling theo `updated_at` đơn giản nhưng bỏ sót xoá và cập nhật cùng timestamp.
- **Hiểu lầm thường gặp:** `@Transactional` bao quanh cả ghi DB và ghi ES làm chúng nguyên tử — ES không tham gia transaction của DB.
