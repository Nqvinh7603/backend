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

1–N đặt cột tham chiếu ở bảng con. 1–1 đặt ở bảng sinh sau, kèm `UNIQUE`. N–N cần bảng trung gian. Foreign key (FK) là constraint trên cột đó; cùng database thì giữ.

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
3. Khác shard, khác service mới bỏ FK.

## 1. Cột tham chiếu nằm ở bảng nào

Một đơn có nhiều dòng hàng, nên `order_item` giữ cột `order_id`. `payment_txn` cũng có `order_id`, nhưng mỗi đơn chỉ được một giao dịch nên cột này thêm `UNIQUE`, thành 1–1.

Sinh viên học nhiều khoá, khoá có nhiều sinh viên, nên mỗi lượt đăng ký là một dòng ở bảng riêng:

```sql
CREATE TABLE enrollments (
  student_id BIGINT REFERENCES students(id),
  course_id  BIGINT REFERENCES courses(id),
  PRIMARY KEY (student_id, course_id)
);
```

Primary key ghép chặn đăng ký trùng. Nếu nhét `course_ids = '1,4,7'` vào `students` thì DB không kiểm được khoá 7 có thật hay không, và câu "ai đang học khoá 4" rất khó viết.

## 2. Foreign key khoá dòng cha khi chèn dòng con

Mỗi lần chèn, DB tra index bảng cha một lần, khá rẻ. Đáng để ý hơn là khoá: InnoDB giữ khoá trên dòng cha tới hết transaction, ai muốn `UPDATE` dòng đó phải chờ. PostgreSQL khoá nhẹ hơn, chỉ chặn xoá dòng cha và đổi khoá của nó.

Đo thấy các transaction chờ nhau ở dòng cha thì mới tính chuyện bỏ FK. Trường hợp còn lại là cha con nằm ở shard hoặc service khác nhau, DB không kiểm được.

Bỏ rồi vẫn giữ index trên cột tham chiếu, và chạy định kỳ job tìm dòng mồ côi.

## Câu hỏi nối tiếp

- **PostgreSQL có tự index cột FK không?** Không. Thiếu index thì mỗi lần xoá dòng cha phải quét cả bảng con.
- **Bảng trung gian chứa thêm gì?** Thuộc tính của quan hệ, như ngày đăng ký hay điểm đánh giá. Thêm index `(course_id)` để hỏi chiều ngược.
- **Bẫy:** Bỏ FK chỉ vì nghe nói production không ai dùng. Chi phí kiểm thường rất nhỏ, còn dòng mồ côi thì phải dọn bằng tay.
