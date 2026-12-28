---
title: "Clustered index là gì? Mô hình lưu trữ của InnoDB và PostgreSQL ảnh hưởng thế nào đến thiết kế index?"
level: mid
access: pro
order: 460
subtopic: indexes
tier: extended
tags: [index, innodb, postgresql, storage]
posts: [index-ben-trong-b-tree-clustered-heap]
related: [uuid-vs-auto-increment-primary-key, covering-index-and-scan-types, primary-key-vs-unique-key]
quiz:
  question: "Vì sao dùng UUIDv4 làm primary key cho bảng InnoDB lớn thường làm INSERT chậm đi?"
  options:
    - "Bảng là clustered index theo PK, khoá ngẫu nhiên chèn rải khắp cây và gây tách page"
    - "InnoDB không tạo index được trên cột UUID nên phải quét bảng để kiểm trùng"
    - "Dòng có PK UUID được lưu ở heap riêng, nên mỗi INSERT phải ghi hai nơi"
    - "InnoDB sắp xếp lại toàn bộ bảng sau mỗi INSERT để giữ thứ tự PK"
  answer: 0
  why: "InnoDB lưu dòng ngay trong lá của clustered index theo PK, nên khoá ngẫu nhiên chèn vào giữa cây, tách page và làm secondary index (vốn lưu PK) phình to. Không có chuyện sắp lại cả bảng; chỉ page bị chèn mới tách."
  wrong:
    - "InnoDB index cột UUID bình thường, và kiểm trùng PK chỉ là một lần tìm trong index, không quét bảng."
    - "InnoDB không có heap riêng: dòng nằm ngay trong lá của clustered index theo PK."
    - "Không có chuyện sắp lại cả bảng. Chỉ page nhận dòng mới bị tách khi đầy."
---

## Trả lời ngắn

InnoDB lưu bảng ngay trong index theo primary key (clustered index), dòng xếp theo khoá. PostgreSQL lưu dòng trong heap không thứ tự, mọi index chỉ giữ vị trí dòng.

```mermaid
flowchart TD
  S["InnoDB<br/>secondary index"] -->|"lưu PK"| C["Clustered index PK<br/>lá = dòng dữ liệu"]
  P["PostgreSQL<br/>mọi index, kể cả PK"] -->|"lưu TID"| H["Heap<br/>không thứ tự"]
```

**3 ý phải nói:**

1. InnoDB: PK nên ngắn và tăng dần.
2. PostgreSQL: heap, giữ HOT update.
3. Rebuild index khi đo thấy phình.

## 1. Tra theo email qua clustered index và qua heap

Xét câu `SELECT * FROM users WHERE email = ?`, cột `email` có index. Ở InnoDB, index đó chỉ cho ra giá trị PK, ví dụ 42. Database duyệt tiếp cây PK để tìm 42, và dòng dữ liệu nằm ngay trong lá của cây này.

PostgreSQL cũng duyệt index `email`, nhưng nhận được TID, tức số page và vị trí trong page, rồi đọc thẳng page đó trong heap. Tra theo PK cũng vậy.

## 2. PK của InnoDB nên ngắn và tăng dần

Index phụ nào cũng chép PK vào từng mục của nó. Đổi PK từ `BIGINT` 8 byte sang UUID 16 byte thì bảng 100 triệu dòng tốn thêm khoảng 800 MB cho mỗi index phụ.

PK tăng dần thì dòng mới luôn vào cuối cây. UUIDv4 ngẫu nhiên rơi vào giữa, gặp page đầy phải tách đôi (page split) nên `INSERT` chậm. Cần UUID thì chọn UUIDv7, tăng theo thời gian.

## 3. HOT update giúp PostgreSQL khỏi sửa mọi index

`UPDATE` ở PostgreSQL ghi bản mới của dòng ở vị trí khác, nên thường mọi index đều phải thêm mục. Nếu cột bị đổi không có index và page còn chỗ, bản mới nằm cùng page và index giữ nguyên (HOT update). Bảng hay cập nhật thì chừa chỗ:

```sql
ALTER TABLE orders SET (fillfactor = 85);  -- chừa chỗ cho HOT update
```

## Câu hỏi nối tiếp

- **Có cần rebuild index định kỳ?** Không; đo thấy phình mới chạy `REINDEX CONCURRENTLY`.
- **Mô hình nào tốt hơn?** InnoDB lợi khi tra theo PK. PostgreSQL lợi khi tra index phụ, nhưng update nặng hơn.
- **Bẫy:** Lệnh `CLUSTER` của PostgreSQL chỉ sắp bảng một lần. Dòng ghi sau đó không theo thứ tự như ở InnoDB.
