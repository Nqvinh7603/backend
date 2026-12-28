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

ACID giữ mỗi transaction trọn vẹn và đúng luật. BASE cho các bản sao tạm lệch nhau để luôn phục vụ được. CAP và PACELC nói về cái giá của lựa chọn đó.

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

## 1. Khi nào dùng ACID, khi nào BASE

Chuyển tiền là hai lệnh `UPDATE`: trừ ví A, cộng ví B. Lệnh sau lỗi thì lệnh đầu phải được huỷ, nên chỗ này dùng transaction ACID trên PostgreSQL hoặc MySQL.

Lượt like chậm vài giây thì không ai mất gì. Cassandra hay DynamoDB nhận lệnh ghi rồi chép sang bản sao khác sau, bù lại dễ thêm máy. Mặc định cứ chọn ACID, chỉ chuyển luồng nào cần scale và chịu được số cũ.

## 2. Eventual consistency và đọc dữ liệu cũ

Sửa tên xong, tải lại vẫn thấy tên cũ, vì đọc từ bản sao chưa cập nhật. Eventual consistency chỉ hứa rằng ngừng ghi thì các bản sao sẽ giống nhau, không hứa khi nào. Thường chữa bằng cách cho người vừa sửa đọc từ primary.

## 3. CAP và PACELC: nhất quán, sẵn sàng, độ trễ

Theo CAP, khi đứt mạng, chọn A thì vẫn trả lời, có thể bằng dữ liệu cũ. Chọn C thì từ chối, vì C đòi mọi lần đọc thấy lần ghi mới nhất (linearizability). C của ACID là chuyện khác: dữ liệu luôn thoả constraint.

PACELC thêm rằng mạng tốt vẫn phải chọn. Cassandra mặc định nghiêng về nhanh; Spanner và CockroachDB nghiêng về nhất quán, chịu thêm độ trễ.

## Câu hỏi nối tiếp

- **Hệ của bạn chọn CP hay AP?** Theo từng luồng: thanh toán CP, feed và like AP.
- **MySQL một node có nằm trong CAP không?** Không, nó không phân tán.
- **Bẫy:** Coi consistency là công tắc bật tắt thì dễ chọn quá tay. Ở giữa còn có causal và read-your-writes, nhiều màn hình chỉ cần vậy.
