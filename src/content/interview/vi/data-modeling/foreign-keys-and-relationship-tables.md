---
title: "Thiết kế quan hệ 1–1, 1–N, N–N và khoá ngoại thế nào? Có nên bỏ foreign key?"
level: mid
access: pro
order: 140
subtopic: schema-basics
tags: [data-modeling, foreign-key, relationships]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [data-modeling-process-new-feature, shard-key-selection-cross-shard-queries, database-normalization-1nf-2nf-3nf, primary-key-vs-unique-key]
---

## Trả lời ngắn

**1–N**: cột tham chiếu ở bảng con. **1–1**: cột tham chiếu ở bảng sinh ra sau, kèm `UNIQUE`. **N–N**: bảng trung gian có PK ghép từ hai khoá ngoại. Cột tham chiếu là **dữ liệu**; foreign key là **ràng buộc** đặt lên cột đó để nó luôn trỏ tới dòng cha tồn tại. Mặc định **giữ FK** khi cha và con cùng database.

## 1. Đặt cột tham chiếu ở đâu?

| Quan hệ | Đặt ở | Ví dụ |
|---|---|---|
| 1–N | Bảng con | `order_item.order_id` |
| 1–1 | Bảng sinh ra sau, `UNIQUE` | `payment_txn.order_id UNIQUE` |
| N–N | Bảng trung gian, PK ghép | `booking_passenger (booking_id, passenger_id)` |
| Hai quan hệ tới cùng bảng | Hai FK riêng | `flight.departure_airport`, `flight.arrival_airport` + `CHECK (departure_airport <> arrival_airport)` |

**1–1 đặt ở `payment_txn`**: lúc tạo order chưa có giao dịch nên không phải insert rồi update; giao dịch không có order (quyên góp) không làm đổi bảng `orders`.

## 2. Sao không lưu "danh sách khách" trong một cột?

Vi phạm 1NF, không đặt được FK, và khó hỏi "khách này đi những chuyến nào". Dùng bảng trung gian, thêm index `(passenger_id, booking_id)` cho chiều ngược.

## 3. FK tốn gì?

Kiểm tra FK chỉ là **một lần tra index** trên khoá cha. Nhưng khoá thì khác nhau:

- **InnoDB**: đặt **shared lock** trên bản ghi cha tới hết transaction, chặn mọi `UPDATE` dòng cha. Dòng cha nóng (một `product` được đặt liên tục) thành nguồn chờ khoá và deadlock.
- **PostgreSQL**: chỉ khoá `FOR KEY SHARE`, chặn xoá và đổi khoá, không chặn update cột thường.

## 4. Khi nào bỏ FK?

- Cha con ở **shard/service khác**.
- Công cụ online DDL không hỗ trợ FK (gh-ost).
- **Tranh chấp khoá đo được**.

Bỏ thì vẫn **giữ index** trên cột tham chiếu, và phải kiểm tra có khoá (`SELECT ... FOR SHARE` rồi insert) hoặc có **job tìm dòng mồ côi**. `SELECT` rồi `INSERT` không khoá có race condition.

## Tóm tắt

- 1–N ở bảng con; 1–1 ở bảng sau + `UNIQUE`; N–N bảng trung gian.
- FK là ràng buộc trên cột tham chiếu.
- InnoDB khoá shared dòng cha; PostgreSQL chỉ `FOR KEY SHARE`.
- Bỏ FK khi khác shard/service; bù bằng khoá và đối soát.

## Câu hỏi nối tiếp

- **PostgreSQL có tự index cột FK không?** Không; thiếu index thì `DELETE` dòng cha quét cả bảng con.
- **Bảng trung gian cần audit columns không?** Thường chỉ cần thêm `created_at`.
- **`ON DELETE CASCADE` có nên dùng?** Hợp cho dữ liệu thuộc hẳn về cha (dòng hàng của đơn); tránh cho dữ liệu nghiệp vụ quan trọng, vì một lệnh xoá nhầm lan ra cả cây.
- **Khi nào bảng nối cần PK riêng?** Khi nó thành thực thể có vòng đời riêng: thêm PK surrogate và giữ `UNIQUE(user_id, course_id)`.
- **Bẫy:** "FK làm chậm, production không dùng." Trong một database, chi phí thường không đáng kể so với rủi ro dữ liệu mồ côi.

::::deep[Bảng nối N–M mẫu và đọc ký hiệu crow's foot]
```sql
CREATE TABLE user_course (
  user_id     bigint NOT NULL REFERENCES users(id),
  course_id   bigint NOT NULL REFERENCES course(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, course_id)          -- chặn đăng ký trùng, phục vụ "khoá của user X"
);
CREATE INDEX ON user_course(course_id);     -- chiều ngược "học viên của khoá Y" (leftmost prefix)
```

Bảng nối mang **thuộc tính của quan hệ** (ngày đăng ký, rating, tiến độ). Trong ERD crow's foot, `TEACHER ||--o{ COURSE` nghĩa là mỗi khoá có đúng một giáo viên (`||`), mỗi giáo viên dạy 0..n khoá (`o{`): FK `teacher_id NOT NULL` nằm ở `course`. User, teacher, admin thường không tách ba bảng: một bảng `users` + `user_role`, chỉ tách bảng hồ sơ (`teacher_profile`) cho thuộc tính đặc thù.
::::
