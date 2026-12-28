---
title: "Partition khác sharding thế nào, khi nào thêm replica không đủ và phải shard?"
level: mid
access: pro
order: 610
subtopic: partition-sharding
tags: [sharding, partitioning, scaling]
posts: [sharding-chon-shard-key-va-resharding, replication-primary-replica-va-tach-doc-ghi]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, primary-replica-replication-lag]
quiz:
  question: "Primary đã bão hoà vì lượng ghi. Thêm replica hoặc partition bảng có giải quyết được không?"
  options:
    - "Không: replica chỉ giúp đọc, partition vẫn trên một máy; phải giảm ghi hoặc shard"
    - "Có: mỗi replica nhận một phần lệnh ghi từ ứng dụng"
    - "Có: partition rải các mảnh ra nhiều server nên scale được ghi"
    - "Có: sau khi partition, mỗi partition có một primary riêng"
  answer: 0
  why: "Mọi lệnh ghi vẫn đi qua một primary dù có bao nhiêu replica, và partition chỉ chia bảng trên cùng một server. Muốn scale ghi phải giảm ghi hoặc shard ra nhiều máy."
  wrong:
    - "Replica chỉ phát lại log từ primary và phục vụ đọc; mọi lệnh ghi vẫn đi qua một primary."
    - "Partition chia bảng ngay trên cùng một server. Rải dữ liệu ra nhiều server là sharding."
    - "Mọi partition vẫn thuộc một instance, chung CPU, đĩa và log ghi; không có primary riêng cho từng partition."
---

## Trả lời ngắn

Partition chia bảng trên cùng một server: xoá dữ liệu cũ rẻ, sức ghi vẫn thế. Shard chia ra nhiều server nên ghi được nhiều hơn, đổi lại mất transaction và JOIN chung.

```mermaid
flowchart TD
  B{"Nghẽn ở đâu?"} -->|"truy vấn chậm"| Q["Sửa query, index"]
  B -->|"đọc nhiều"| R["Cache, replica"]
  B -->|"bảng lớn theo thời gian"| P["Partition"]
  B -->|"ghi vượt một máy"| S["Shard"]
```

**3 ý phải nói:**

1. Partition một máy, shard nhiều máy.
2. Replica chỉ giúp đọc.
3. Shard là bước cuối cùng.

## 1. Vì sao replica và partition không giảm tải ghi

Mọi `INSERT` vẫn vào một primary, rồi từng replica phát lại đủ các lệnh đó. Có thêm máy để đọc, còn tải ghi không giảm.

Partition bảng cũng không giảm tải ghi. Các mảnh vẫn dùng chung CPU, đĩa và log ghi của một instance. Nó hợp với bảng phình theo thời gian: bỏ dữ liệu tháng cũ bằng cách drop cả partition, transaction và JOIN vẫn như trước.

Chỉ có shard mới đưa bớt lệnh ghi sang máy khác, vì mỗi shard có primary riêng. Đổi lại, transaction và JOIN chạm hai shard rất đắt.

## 2. Những việc làm trước khi shard

1. Sửa query và index.
2. Cache những gì đọc lặp lại.
3. Thêm replica cho đọc, đưa báo cáo nặng sang kho phân tích.
4. Partition bảng lớn theo thời gian.
5. Giảm ghi: gom lô, đẩy việc không gấp qua hàng đợi.
6. Shard khi lượng ghi hoặc dung lượng vượt một máy.

## 3. Chia theo hash hay theo khoảng thời gian

Shard thì nên bắt đầu với hash, vì nó rải lệnh ghi đều ra các máy. Chia theo thời gian dồn hết đơn mới vào mảnh mới nhất, nên để dành cho partition.

## Câu hỏi nối tiếp

- **Partition PostgreSQL có giới hạn gì?** Primary key và unique phải chứa cột partition; truy vấn thiếu cột đó phải xem mọi partition.
- **Biện minh việc shard thế nào?** Đưa ngưỡng cụ thể: bao nhiêu TB, bao nhiêu lệnh ghi mỗi giây, restore mất bao lâu.
- **Bẫy:** Đề xuất partition để chữa nghẽn ghi. Làm xong một đợt migration lớn, primary vẫn nhận đúng từng ấy lệnh ghi.
