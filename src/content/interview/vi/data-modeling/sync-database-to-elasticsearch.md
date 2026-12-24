---
title: "Đồng bộ dữ liệu từ PostgreSQL/MySQL sang Elasticsearch thế nào cho đúng?"
level: senior
access: max
order: 930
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
  wrong:
    - "`@Transactional` chỉ quản connection tới database. Lệnh gọi ES là HTTP, rollback DB không kéo nó lùi theo."
    - "Vấn đề chính là tính đúng: crash hoặc lỗi mạng giữa hai lệnh để lại DB có đơn mà ES không có."
    - "Đổi thứ tự chỉ đổi chiều lệch: ES có đơn mà PostgreSQL ghi lỗi thì người dùng tìm thấy đơn không tồn tại."
---

## Trả lời ngắn

**Không ghi đôi** từ ứng dụng (lưu DB rồi gọi ES trong cùng hàm): dùng **outbox** hoặc **CDC**, ghi vào ES **idempotent** theo primary key, kèm **đối soát**. ES chỉ là **bản sao để tìm**.

```mermaid
flowchart TD
  D["PostgreSQL / MySQL"] -->|"outbox hoặc CDC"| K["Kafka, key = id"]
  K --> W["Consumer ghi ES<br/>external version"]
  W --> E["Elasticsearch"]
  J["Job đối soát"] -.-> E
```

**3 ý phải nói:**

1. Không ghi đôi; lấy thay đổi từ DB.
2. Ghi ES theo version, idempotent.
3. Đối soát và reindex được.

## 1. Vì sao ghi đôi hỏng?

Giống thủ quỹ ghi sổ rồi tự tay chép sang bảng thông báo: lỡ quên chép một lần là bảng sai mãi mà không ai biết.
- **DB commit, ES lỗi** (timeout, mạng): lệch vĩnh viễn.
- **ES thành công, DB rollback**: tìm thấy bản ghi không tồn tại.
- `@Transactional` không bao được ES: hai hệ không chung transaction.

## 2. Kiến trúc đúng trông thế nào?

- **Outbox**: ghi bảng nghiệp vụ và bảng `outbox` trong cùng transaction; một tiến trình đọc outbox gửi đi. Hoặc **CDC** (Debezium đọc log của DB).
- Gửi qua Kafka với **key = id bản ghi**, để thay đổi của cùng bản ghi giữ đúng thứ tự.
- Ghi ES có version: `PUT /products/_doc/{id}?version={row_version}&version_type=external`; sự kiện cũ đến muộn bị từ chối, thử lại an toàn.

## 3. Đối soát làm gì?

- Định kỳ so số lượng hoặc checksum theo khoảng id, sửa chỗ lệch.
- Có sẵn cách **reindex toàn bộ** từ DB để khôi phục sau sự cố hoặc khi đổi mapping.

## Câu hỏi nối tiếp

- **Trễ đồng bộ bao nhiêu là chấp nhận được?** Đặt mục tiêu (ví dụ p99 dưới 5 giây) và theo dõi độ trễ consumer.
- **Polling theo `updated_at` được không?** Đơn giản, nhưng bỏ sót lệnh xoá và các cập nhật cùng timestamp.
- **Bẫy:** "`@Transactional` bao quanh ghi DB và ghi ES làm chúng nguyên tử." ES không tham gia transaction của DB.
