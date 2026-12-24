---
title: "ACID khác BASE thế nào, và eventual consistency trông ra sao trong sản phẩm?"
level: mid
access: pro
order: 720
subtopic: choose-database
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr, cap-theorem-in-system-design]
quiz:
  question: "Trong định lý CAP, chữ C (consistency) nghĩa là gì?"
  options:
    - "Giống C của ACID: dữ liệu luôn thoả mọi constraint và quy tắc nghiệp vụ"
    - "Linearizability: mọi lần đọc thấy lần ghi mới nhất như thể chỉ có một bản sao"
    - "Concurrency: hệ thống cho nhiều transaction chạy song song an toàn"
    - "Capacity: hệ thống scale ngang được khi thêm node mới"
  answer: 1
  why: "C của CAP là linearizability giữa các bản sao, khác C của ACID (giữ constraint và invariant nghiệp vụ). Nhầm hai chữ C là lỗi hay gặp khi bàn CAP."
  wrong:
    - "C của ACID nói về constraint và invariant trong một database. C của CAP nói về việc các bản sao có trả cùng dữ liệu mới nhất không."
    - "Chạy song song an toàn là isolation, chữ I của ACID, không phải C của CAP."
    - "Scale ngang là khả năng mở rộng, CAP không có chữ nào cho nó. Ba chữ là consistency, availability, partition tolerance."
---

## Trả lời ngắn

**ACID**: mỗi transaction trọn vẹn, nhất quán, cô lập, bền. **BASE**: chấp nhận các bản sao **tạm lệch nhau** để luôn phục vụ. Hệ phân tán đổi chác theo **CAP/PACELC**.

```mermaid
flowchart TD
  Q["Hệ phân tán"] --> P{"Mạng bị chia?"}
  P -->|"có"| CA["Chọn C hoặc A"]
  P -->|"không"| LC["Chọn latency<br/>hoặc consistency"]
  CA --> X["CAP"]
  LC --> Y["PACELC"]
```

**3 ý phải nói:**

1. BASE: lệch tạm rồi hội tụ.
2. C của CAP khác C của ACID.
3. Chọn CP hay AP theo từng luồng.

## 1. ACID và BASE khác nhau thế nào?

Giống sổ tiết kiệm và bảng tin lớp: sổ tiết kiệm phải đúng từng đồng ngay (ACID); bảng tin cập nhật chậm vài phút cũng không sao (BASE).

| Tiêu chí | ACID | BASE |
|---|---|---|
| Ưu tiên | đúng, nhất quán | luôn phục vụ, scale ngang |
| Bản sao | đồng bộ hoặc một node | có thể lệch tạm |
| Ví dụ | PostgreSQL, MySQL | Cassandra, DynamoDB |

## 2. Eventual consistency trông ra sao?

Ngừng ghi thì các bản sao sẽ giống nhau, nhưng **không hứa khi nào**: vừa sửa profile, tải lại vẫn thấy bản cũ. Ứng dụng tự lo: đọc từ primary ngay sau khi ghi, job đối soát.

## 3. CAP và PACELC nói gì?

- **CAP**: khi mạng bị chia, chọn **A** (vẫn trả lời, có thể cũ) hoặc **C** (từ chối để không sai). C ở đây là "mọi lần đọc thấy lần ghi mới nhất", khác C của ACID (giữ constraint dữ liệu).
- **PACELC**: lúc bình thường vẫn phải chọn **nhanh** hay **nhất quán**. Cassandra ưu tiên nhanh; Spanner, CockroachDB ưu tiên nhất quán, trả giá bằng độ trễ.

## Câu hỏi nối tiếp

- **Hệ của bạn chọn CP hay AP?** Theo từng luồng: thanh toán CP, feed/like AP.
- **MySQL một node có nằm trong CAP không?** Không, nó không phân tán.
- **Bẫy:** coi consistency là công tắc bật/tắt. Nó là một phổ: mạnh nhất, theo nhân quả, đọc thấy mình ghi, cuối cùng.
