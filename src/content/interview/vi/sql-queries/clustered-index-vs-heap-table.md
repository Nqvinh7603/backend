---
title: "Clustered index là gì? Mô hình lưu trữ của InnoDB và PostgreSQL ảnh hưởng thế nào đến thiết kế index?"
level: mid
access: pro
order: 450
subtopic: indexes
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
---

## Trả lời ngắn

**InnoDB** lưu bảng **chính là clustered index** theo primary key: tầng lá là dòng dữ liệu, xếp theo khoá. **PostgreSQL** lưu bảng dạng **heap** (không thứ tự); mọi index, kể cả PK, chỉ trỏ tới vị trí vật lý của dòng (TID).

```mermaid
flowchart TD
  S["InnoDB<br/>secondary index"] -->|"lưu PK"| C["Clustered index PK<br/>lá = dòng dữ liệu"]
  P["PostgreSQL<br/>mọi index, kể cả PK"] -->|"lưu TID"| H["Heap<br/>không thứ tự"]
```

**3 ý phải nói:**

1. InnoDB: bảng là **clustered index theo PK**, secondary index lưu PK; nên PK phải **ngắn và tăng dần** (UUIDv4 chèn ngẫu nhiên, chậm).
2. PostgreSQL: bảng là **heap**, mọi index trỏ **TID**; giữ **HOT update** bằng `fillfactor` và ít index trên cột hay đổi.
3. **Rebuild index khi đo thấy bloat**, không theo lịch.

## 1. Hai mô hình khác nhau ra sao?

| Tiêu chí | InnoDB (MySQL) | PostgreSQL |
|---|---|---|
| Bảng lưu theo | Clustered index trên PK | Heap, không thứ tự |
| Secondary index chứa | Giá trị PK | TID (vị trí vật lý) |
| Tra theo secondary | Hai lần duyệt cây | Một lần duyệt rồi tới heap |
| Không có PK | Lấy unique NOT NULL đầu tiên, hoặc row id ẩn | Không ảnh hưởng |

## 2. Vì sao secondary index của InnoDB lưu PK?

Khi page tách (page split), dòng bị dời chỗ. Nếu secondary lưu địa chỉ thì phải sửa hết; lưu PK thì **chỉ clustered index đổi**. Hệ quả:

- **PK nên ngắn**: mọi secondary index đều mang theo nó.
- **PK nên tăng dần**: chèn vào cuối, ít page split. UUIDv4 chèn ngẫu nhiên nên chậm.
- Truy vấn theo **khoảng PK** rất nhanh vì dòng liền kề nằm cùng page.

## 3. Điểm yếu của heap trong PostgreSQL là gì?

Do MVCC, `UPDATE` tạo **phiên bản dòng mới ở vị trí mới**, nên về lý thuyết phải sửa mọi index. **HOT update** (Heap-Only Tuple) tránh việc đó khi:

- không cột nào có index bị đổi, và
- page hiện tại còn chỗ trống.

```sql
ALTER TABLE orders SET (fillfactor = 85);  -- chừa chỗ cho HOT update
SELECT n_tup_upd, n_tup_hot_upd FROM pg_stat_user_tables WHERE relname = 'orders';
```

## 4. Có cần rebuild index định kỳ không?

**Không cần lịch mù quáng.** B+tree không mất cân bằng, nhưng có thể **bloat** (phình, page rỗng một nửa sau nhiều xoá/sửa). Đo bằng `pgstattuple`; cao thì `REINDEX CONCURRENTLY` (PostgreSQL 12+) hoặc `OPTIMIZE TABLE` ở MySQL.

## Câu hỏi nối tiếp

- **Vì sao UUIDv4 làm PK InnoDB chậm?** Chèn ngẫu nhiên vào clustered index gây page split và cache kém; UUIDv7 tăng theo thời gian nên đỡ hơn.
- **Mô hình nào tốt hơn?** InnoDB nhanh khi tra PK; PostgreSQL rẻ khi tra secondary nhưng nặng hơn khi update.
- **Bẫy:** "PostgreSQL có clustered index qua lệnh `CLUSTER`." `CLUSTER` chỉ sắp lại bảng một lần; dữ liệu mới không giữ thứ tự.

::::deep[Covering ngầm, HOT và cột updated_at]
Secondary index InnoDB tự covering cho cột PK, vì giá trị PK đã nằm trong lá. Ở PostgreSQL, index trên cột hay đổi như `updated_at` sẽ phá HOT cho mọi lần update; chỉ index nó khi có truy vấn thật cần. Theo dõi tỉ lệ `n_tup_hot_upd / n_tup_upd` để biết `fillfactor` 80–90 có giúp không.
::::
