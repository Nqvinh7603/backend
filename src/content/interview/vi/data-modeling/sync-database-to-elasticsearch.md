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

Đừng lưu DB rồi gọi Elasticsearch trong cùng hàm. Lấy thay đổi từ DB qua outbox hoặc CDC, ghi vào ES theo primary key kèm version, rồi đối soát định kỳ.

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

## 1. Vì sao dual write làm lệch dữ liệu

```java
orderRepo.save(order);     // PostgreSQL
esClient.index(order);     // HTTP tới Elasticsearch
```

DB đã commit mà lệnh thứ hai timeout thì đơn có trong DB, tìm không ra, và không ai được báo. Bọc `@Transactional` quanh cả hai lại sinh lỗi ngược: ES nhận đơn xong, DB rollback, người dùng tìm thấy đơn không tồn tại. Transaction của DB không kéo lùi được một lệnh HTTP.

## 2. Đồng bộ qua outbox hoặc CDC

Service ghi bảng `orders` và bảng `outbox` trong cùng transaction, nên có đơn là có sự kiện. Một tiến trình đọc `outbox` rồi gửi lên Kafka. Không muốn thêm bảng thì dùng CDC: Debezium đọc thẳng log của DB.

Key của message là id bản ghi, để các thay đổi của một đơn giữ đúng thứ tự. Consumer ghi vào ES kèm version của dòng:

```http
PUT /orders/_doc/1001?version=7&version_type=external
```

Nếu ES đang giữ version 7 trở lên, nó trả 409. Consumer coi đó là đã xong, nên gửi lại bao nhiêu lần cũng an toàn.

## 3. Đối soát định kỳ và reindex toàn bộ

Consumer có bug thì vẫn lệch. Mỗi đêm chạy job so số lượng hoặc checksum theo từng khoảng id rồi sửa chỗ khác nhau. Chuẩn bị sẵn lệnh reindex toàn bộ từ DB cho lúc có sự cố hoặc đổi mapping.

## Câu hỏi nối tiếp

- **Trễ bao nhiêu là chấp nhận được?** Tự đặt mục tiêu, ví dụ p99 dưới 5 giây, rồi theo dõi độ trễ của consumer.
- **Polling theo `updated_at` được không?** Dễ làm, nhưng bỏ sót lệnh xoá và các cập nhật trùng timestamp.
- **Bẫy:** Đổi thứ tự, ghi ES trước rồi mới ghi DB. Lỗi vẫn còn, chỉ đổi chiều: ES có đơn mà DB không có.
