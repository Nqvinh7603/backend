---
title: "Thiết kế quan hệ 1–1, 1–N, N–N và foreign key thế nào? Có nên bỏ foreign key?"
level: mid
access: pro
order: 130
subtopic: schema-basics
tags: [data-modeling, foreign-key, relationships]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [data-modeling-process-new-feature, shard-key-selection-cross-shard-queries, database-normalization-1nf-2nf-3nf, primary-key-vs-unique-key]
quiz:
  question: "Quan hệ N–N giữa `students` và `courses` nên lưu thế nào?"
  options:
    - "Bảng trung gian `enrollments(student_id, course_id)` với primary key ghép"
    - "Cột `course_ids` dạng chuỗi `1,4,7` trong bảng `students`"
    - "Cột `student_id` trong `courses`, kèm constraint `UNIQUE`"
    - "Mảng id trong cột JSON ở cả hai bảng để đọc hai chiều"
  answer: 0
  why: "N–N cần bảng trung gian để có FK, index và tránh trùng. Danh sách id trong một cột không có constraint, khó JOIN; cột kèm `UNIQUE` là cách làm quan hệ 1–1."
  wrong:
    - "Chuỗi id không có foreign key, không index được và khó JOIN; DB không chặn được id sai hay trùng."
    - "Một cột `student_id` chỉ chứa được một sinh viên cho mỗi khoá; thêm `UNIQUE` thì thành quan hệ 1–1."
    - "Lưu ở hai nơi thì hai bản dễ lệch nhau, và id trong JSON vẫn không có foreign key."
---

## Trả lời ngắn

**1–N**: cột tham chiếu ở bảng con; **1–1**: ở bảng sinh sau kèm `UNIQUE`; **N–N**: **bảng trung gian**. Foreign key (FK) là **constraint** trên cột đó; mặc định **giữ FK** khi cùng database.

```mermaid
flowchart TD
  R{"Quan hệ?"} -->|"1–N"| A["FK ở bảng con"]
  R -->|"1–1"| B["FK ở bảng sau<br/>+ UNIQUE"]
  R -->|"N–N"| C["Bảng trung gian<br/>PK ghép 2 FK"]
  A --> K{"Cha con khác<br/>shard/service?"}
  K -->|"có"| D["Bỏ FK, đối soát"]
```

**3 ý phải nói:**

1. N–N cần bảng trung gian.
2. FK chặn dữ liệu mồ côi.
3. Chỉ bỏ FK khi khác shard.

## 1. Đặt cột tham chiếu ở đâu?

Giống sổ lớp: mỗi học sinh ghi tên lớp của mình (1–N); còn câu lạc bộ thì cần một danh sách riêng "ai ở CLB nào" (N–N).

| Quan hệ | Đặt ở | Ví dụ |
|---|---|---|
| 1–N | bảng con | `order_item.order_id` |
| 1–1 | bảng sinh sau, `UNIQUE` | `payment_txn.order_id UNIQUE` |
| N–N | bảng trung gian, primary key ghép | `enrollments(student_id, course_id)` |

Danh sách id trong một cột (`course_ids = '1,4,7'`) không có FK, khó JOIN và khó hỏi chiều ngược.

## 2. FK tốn gì?

Kiểm FK chỉ là **một lần tra index** trên bảng cha. Nhưng:
- **InnoDB** khoá dòng cha tới hết transaction, chặn `UPDATE` dòng cha; dòng cha nóng dễ thành chỗ chờ khoá.
- **PostgreSQL** khoá nhẹ hơn, chỉ chặn xoá và đổi khoá cha.

## 3. Khi nào bỏ FK?

- Cha con ở **shard hoặc service khác**.
- **Lock contention đã đo được**.

Bỏ thì vẫn giữ index trên cột tham chiếu và có **job tìm dòng mồ côi**.

## Câu hỏi nối tiếp

- **PostgreSQL có tự index cột FK không?** Không; thiếu index thì xoá dòng cha phải quét cả bảng con.
- **Bảng trung gian chứa gì thêm?** Thuộc tính của quan hệ: ngày đăng ký, điểm đánh giá; thêm index `(course_id)` cho chiều ngược.
- **Bẫy:** "FK làm chậm, production không dùng." Trong một database, chi phí thường không đáng kể so với rủi ro dữ liệu mồ côi.
