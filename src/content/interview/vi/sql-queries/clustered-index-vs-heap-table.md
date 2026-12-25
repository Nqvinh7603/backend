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

**InnoDB** lưu bảng **chính là index theo primary key** (clustered index): dòng xếp theo khoá. **PostgreSQL** lưu bảng dạng **heap** (không thứ tự); mọi index chỉ trỏ tới vị trí của dòng.

```mermaid
flowchart TD
  S["InnoDB<br/>secondary index"] -->|"lưu PK"| C["Clustered index PK<br/>lá = dòng dữ liệu"]
  P["PostgreSQL<br/>mọi index, kể cả PK"] -->|"lưu TID"| H["Heap<br/>không thứ tự"]
```


**3 ý phải nói:**

1. InnoDB: PK nên ngắn và tăng dần.
2. PostgreSQL: heap, giữ HOT update.
3. Rebuild index khi đo thấy phình.

## 1. Hai cách lưu khác nhau ra sao?

Giống thư viện: InnoDB xếp sách lên kệ theo mã số (PK); PostgreSQL để sách đâu cũng được và dùng thẻ mục lục ghi vị trí.

| | InnoDB | PostgreSQL |
|---|---|---|
| Bảng xếp theo | PK | không thứ tự |
| Index phụ chứa | giá trị PK | vị trí dòng |
| Tra qua index phụ | duyệt hai cây | một cây rồi tới bảng |

## 2. Vì sao PK của InnoDB nên ngắn và tăng dần?

- Mọi index phụ đều chứa PK, PK dài thì index nào cũng phình.
- PK tăng dần thì chèn vào cuối; **UUIDv4 ngẫu nhiên** chèn vào giữa, phải tách trang (page split), chậm.
- UUIDv7 tăng theo thời gian nên đỡ hơn.

## 3. Điểm yếu của heap là gì?

`UPDATE` tạo bản dòng mới ở chỗ mới, nên phải sửa mọi index. **HOT update** tránh được khi cột đổi không có index và trang còn chỗ.

```sql
ALTER TABLE orders SET (fillfactor = 85);  -- chừa chỗ cho HOT update
```

## Câu hỏi nối tiếp

- **Có cần rebuild index định kỳ?** Không theo lịch; đo thấy phình mới `REINDEX CONCURRENTLY`.
- **Mô hình nào tốt hơn?** InnoDB nhanh khi tra theo PK; PostgreSQL rẻ khi tra index phụ nhưng nặng hơn khi update.
- **Bẫy:** "PostgreSQL có clustered index qua lệnh `CLUSTER`." `CLUSTER` chỉ sắp bảng một lần; dữ liệu mới không giữ thứ tự.
