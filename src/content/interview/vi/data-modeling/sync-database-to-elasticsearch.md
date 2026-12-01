---
title: "Đồng bộ dữ liệu từ PostgreSQL/MySQL sang Elasticsearch thế nào cho đúng?"
level: senior
access: pro
order: 830
subtopic: elasticsearch
tags: [elasticsearch, cdc, outbox, consistency]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-reindex-analyzer-shard-count, elasticsearch-bool-filter-nested-refresh, homestay-booking-prevent-double-booking]
quiz:
  question: "Service lưu đơn vào PostgreSQL rồi gọi Elasticsearch để index ngay trong cùng hàm (dual write). Vấn đề là gì?"
  options:
    - "Không sao nếu bọc cả hai lệnh trong `@Transactional`"
    - "Chỉ chậm hơn một chút, tính đúng không bị ảnh hưởng"
    - "Một bên thành công, bên kia lỗi là lệch vĩnh viễn; nên dùng outbox hoặc CDC"
    - "Ổn nếu đổi thứ tự: ghi ES trước, PostgreSQL sau"
  answer: 2
  why: "DB và ES không chung transaction, nên crash hay lỗi mạng giữa hai lệnh làm hai bên lệch mà không ai biết. `@Transactional` không bao được ES; outbox/CDC lấy thay đổi từ chính DB."
---

## Trả lời ngắn

**Không ghi đôi** từ ứng dụng: dùng **outbox** hoặc **CDC**, ghi vào ES **idempotent** với `_id` = khoá chính và **external version**, kèm **đối soát** và **reindex toàn bộ** được. ES chỉ là **bản sao để tìm**.

```mermaid
flowchart TD
  D["PostgreSQL / MySQL"] -->|"outbox hoặc CDC"| K["Kafka, key = id"]
  K --> W["Consumer ghi ES<br/>external version"]
  W --> E["Elasticsearch"]
  J["Job đối soát"] -.-> E
```

**3 ý phải nói:**

1. **Không dual write**: dùng **outbox** cùng transaction hoặc **CDC** (Debezium đọc WAL/binlog).
2. **Kafka key = id** giữ thứ tự; ES ghi với **`version_type=external`**, idempotent.
3. **Đối soát định kỳ** + reindex toàn bộ từ DB; **ES chỉ lọc, DB quyết định**.

## 1. Vì sao ghi đôi hỏng?

- **DB commit, ES lỗi** (timeout, mạng): lệch vĩnh viễn, không ai biết.
- **ES thành công, DB rollback**: tìm thấy bản ghi không tồn tại.
- **Hai request đồng thời** đến ES sai thứ tự: bản cũ đè bản mới.

## 2. Kiến trúc đúng trông thế nào?

```text
App ── tx ──▶ DB (bảng nghiệp vụ + outbox)
               │ WAL/binlog
           Debezium ──▶ Kafka (key = entity id) ──▶ Indexer ──▶ ES
```

- **Key Kafka = id thực thể**: sự kiện cùng bản ghi giữ thứ tự trong một partition.
- **Ghi có version**: `PUT /products/_doc/{id}?version={row_version}&version_type=external`. Sự kiện cũ đến muộn bị từ chối (409), retry an toàn.
- **Xoá**: CDC phát tombstone, indexer xoá document.
- **Bulk API** theo lô để giảm overhead.

## 3. Đối soát làm gì?

- So **số lượng/checksum** theo khoảng id hoặc `updated_at`, sửa chỗ lệch.
- **Reindex toàn bộ** để khôi phục sau sự cố hoặc khi đổi mapping.

## 4. Dữ liệu đổi liên tục có nên đưa vào ES?

Lịch trống theo ngày của phòng đổi mỗi lần đặt: đưa vào ES là **reindex liên tục mà vẫn trễ vài giây**. Đưa thông tin thô để **lọc bớt ứng viên**, kiểm tra cuối cùng ở DB.

## Câu hỏi nối tiếp

- **Độ trễ đồng bộ bao nhiêu là chấp nhận được?** Nêu SLO (ví dụ p99 < 5 s) và theo dõi consumer lag.
- **Document gộp nhiều bảng (sản phẩm + giá + tồn kho)?** Thay đổi ở bảng con phải kích hoạt reindex document cha. Polling JDBC theo `updated_at` đơn giản nhưng bỏ sót xoá và cập nhật cùng timestamp.
- **Bẫy:** "`@Transactional` bao quanh ghi DB và ghi ES làm chúng nguyên tử." ES không tham gia transaction của DB.
