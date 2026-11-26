---
title: "Thiết kế quan hệ 1–1, 1–N, N–N và khoá ngoại thế nào? Có nên bỏ foreign key?"
level: mid
access: pro
order: 1060
tags: [data-modeling, foreign-key, relationships]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [data-modeling-process-new-feature, shard-key-selection-cross-shard-queries]
---

## Trả lời ngắn

1–N: cột tham chiếu ở bảng con. 1–1: cột tham chiếu ở bảng sinh ra sau, kèm `UNIQUE`. N–N: bảng trung gian có khoá chính ghép từ hai khoá ngoại. Cột tham chiếu là dữ liệu; foreign key là ràng buộc đặt lên cột đó để nó luôn trỏ tới dòng cha tồn tại. Mặc định giữ FK khi cha và con cùng database, cùng service; bỏ khi chúng ở shard/service khác hoặc khi khoá trên dòng cha gây tranh chấp đo được.

## Giải thích sâu

### Đặt cột ở đâu

- 1–1 `order` ↔ `payment_txn`: đặt `payment_txn.order_id UNIQUE`. Lúc tạo order chưa có giao dịch nên không phải insert rồi update; giao dịch không có order (quyên góp) không làm đổi bảng `orders`.
- Hai quan hệ tới cùng bảng: `flight.departure_airport` và `flight.arrival_airport` là hai FK riêng, thêm `CHECK (departure_airport <> arrival_airport)`.
- N–N `booking` ↔ `passenger`: một cột "danh sách khách" vi phạm 1NF, không đặt được FK và khó hỏi "khách này đi những chuyến nào". Dùng `booking_passenger (booking_id, passenger_id)` làm PK; thêm index `(passenger_id, booking_id)` cho chiều ngược.

### Chi phí của FK

Kiểm tra FK chỉ là một lần tra index trên khoá cha. Nhưng khi insert/update dòng con:

- InnoDB đặt **shared lock** trên bản ghi cha tới hết transaction, chặn mọi `UPDATE` dòng cha — dòng cha nóng (một `product` được đặt liên tục) thành nguồn chờ khoá và deadlock.
- PostgreSQL chỉ khoá `FOR KEY SHARE`, chặn xoá và đổi khoá nhưng không chặn update cột thường.

### Khi bỏ FK

Cha con ở shard/service khác, cần công cụ online DDL không hỗ trợ FK (gh-ost), hoặc tranh chấp khoá đo được. Bỏ thì vẫn giữ index trên cột tham chiếu, và phải có kiểm tra có khoá (`SELECT ... FOR SHARE` rồi insert) hoặc job tìm dòng mồ côi; `SELECT` rồi `INSERT` không khoá có race condition.

## Mẹo trả lời / Câu hỏi nối tiếp

- PostgreSQL không tự tạo index cho cột FK phía con; thiếu index thì `DELETE` dòng cha quét cả bảng con.
- Bảng trung gian thường chỉ cần thêm `created_at`, không cần đủ audit columns.
- Ý Senior: nêu rõ quyết định bỏ FK là đánh đổi tính đúng lấy khả năng scale, kèm cơ chế bù (đối soát).
- **Hiểu lầm thường gặp:** "FK làm chậm, production không dùng" — trong một database, chi phí thường không đáng kể so với rủi ro dữ liệu mồ côi.
