---
title: "Clustered index là gì? Mô hình lưu trữ của InnoDB và PostgreSQL ảnh hưởng thế nào đến thiết kế index?"
level: mid
access: pro
order: 340
tags: [index, innodb, postgresql, storage]
posts: [index-ben-trong-b-tree-clustered-heap]
related: [uuid-vs-auto-increment-primary-key, covering-index-and-scan-types, primary-key-vs-unique-key]
---

## Trả lời ngắn

Clustered index là index mà lá của nó *chính là* dòng dữ liệu, nên bảng được lưu theo thứ tự khoá. InnoDB luôn tổ chức bảng theo clustered index trên primary key (không có PK thì lấy unique NOT NULL đầu tiên, hoặc tạo row id ẩn), không cho chọn cột khác. PostgreSQL lưu bảng dạng heap không có thứ tự; mọi index, kể cả PK, đều là index phụ trỏ tới vị trí vật lý (TID).

## Giải thích sâu

**InnoDB:** secondary index lưu giá trị PK chứ không lưu địa chỉ dòng. Tra theo secondary = hai lần duyệt cây (secondary → PK → clustered). Lý do: khi dòng di chuyển do page split, chỉ clustered index thay đổi, secondary không phải cập nhật. Hệ quả thiết kế:

- PK nên **ngắn** (mọi secondary index đều mang theo nó) và **tăng dần** (chèn vào cuối, tránh page split).
- Truy vấn theo khoảng PK rất nhanh vì dòng liền kề nằm cùng page.
- Secondary index tự động covering cho cột PK.

**PostgreSQL:** index trỏ thẳng TID, tra một lần là tới heap. Nhưng do MVCC, `UPDATE` tạo phiên bản dòng mới ở vị trí mới → về lý thuyết phải cập nhật *mọi* index. **HOT update** (Heap-Only Tuple) tránh điều đó khi (1) không cột nào có index bị đổi và (2) page còn chỗ trống. Tăng tỉ lệ HOT: đặt `fillfactor = 80–90` cho bảng update nhiều, không index cột hay đổi như `updated_at` nếu không cần. Theo dõi `n_tup_hot_upd` trong `pg_stat_user_tables`. Lệnh `CLUSTER` chỉ sắp lại bảng một lần, không duy trì.

**Rebuild index:** B+tree không mất cân bằng; nhưng có thể **bloat** (page rỗng một nửa sau nhiều delete/update). Đo bằng `pgstattuple`; nếu bloat cao thì `REINDEX CONCURRENTLY` (PG 12+) hoặc `OPTIMIZE TABLE` ở MySQL. Không cần lịch rebuild định kỳ mù quáng.

## Mẹo trả lời / Câu hỏi nối tiếp

- So sánh được hai mô hình là ý senior: InnoDB nhanh cho tra PK, PostgreSQL rẻ cho tra secondary nhưng nặng khi update.
- Hỏi tiếp: "Vì sao UUIDv4 làm PK InnoDB chậm?" → chèn ngẫu nhiên vào clustered index.
- Nhắc `fillfactor` và HOT cho thấy kinh nghiệm vận hành PostgreSQL.
- **Hiểu lầm thường gặp:** "PostgreSQL có clustered index qua lệnh `CLUSTER`" — đó là sắp xếp một lần, dữ liệu mới không giữ thứ tự.
