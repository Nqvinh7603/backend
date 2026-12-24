---
status: hidden
title: "RDS khác tự cài Postgres trên EC2 thế nào? Multi-AZ khác read replica ra sao?"
level: mid
access: pro
order: 1300
subtopic: aws
tags: [aws, rds, database, high-availability]
related: [db-migration-during-rolling-deploy]
quiz:
  question: "Primary RDS chết do lỗi phần cứng và bạn muốn app tự chuyển sang máy khác trong vài phút. Cấu hình nào đáp ứng?"
  options:
    - "Một read replica, vì nó luôn có dữ liệu mới nhất"
    - "Multi-AZ: standby đồng bộ ở AZ khác, tự failover"
    - "Snapshot hằng đêm rồi restore thủ công"
    - "Tăng instance type của primary"
  answer: 1
  why: "Multi-AZ ghi đồng bộ sang standby ở AZ khác và tự failover bằng cách đổi DNS endpoint. Read replica đồng bộ không đồng thời nên có lag và không tự thay primary."
  wrong:
    - "Read replica đồng bộ không đồng thời nên có thể trễ, và muốn thay primary phải promote bằng tay."
    - "Restore tay mất nhiều thời gian, không tự chuyển, và mất mọi dữ liệu ghi sau snapshot."
    - "Máy to hơn vẫn là một máy: phần cứng hỏng thì không có gì để chuyển sang."
---

## Trả lời ngắn

RDS là database do AWS vận hành: backup, vá lỗi, failover có sẵn, bạn chỉ lo schema và query. **Multi-AZ** để chịu lỗi, **read replica** để chia tải đọc.

```mermaid
flowchart LR
  A["App"] --> P["Primary (AZ-a)"]
  P -->|"đồng bộ"| S["Standby (AZ-b)"]
  P -->|"bất đồng bộ"| R["Read replica"]
  A -.->|"query đọc"| R
```

**3 ý phải nói:**

1. Multi-AZ cho HA, replica cho đọc nhiều.
2. Standby của Multi-AZ instance không nhận query.
3. Replica có lag, đọc có thể cũ.

## 1. RDS hay tự cài trên EC2?

- Tự cài: toàn quyền OS và extension, nhưng tự lo backup, vá, failover, giám sát.
- RDS: không SSH vào máy, extension theo danh sách cho phép, đổi lại bớt hẳn việc vận hành.
- Team nhỏ thường chọn RDS (hoặc Aurora).

## 2. Multi-AZ và read replica

| | Multi-AZ | Read replica |
|---|---|---|
| Mục đích | chịu lỗi | tăng khả năng đọc |
| Đồng bộ | đồng bộ | bất đồng bộ, có lag |
| Failover | tự động | thăng cấp thủ công |

## 3. Dùng replica trong Spring Boot

Tách hai datasource: ghi vào primary, báo cáo và tìm kiếm đọc từ replica. Không đọc replica ngay sau khi ghi.

## Câu hỏi nối tiếp

- **Failover mất bao lâu?** Thường một đến hai phút; endpoint DNS đổi, app cần retry và pool tự tạo lại connection.
- **Backup khôi phục thế nào?** Point-in-time restore tạo ra một instance mới, không ghi đè instance cũ. Lỡ `DELETE` nhầm cũng phải dùng nó: standby và replica chép luôn lệnh sai.
- **Multi-AZ DB cluster khác gì?** Một writer và hai standby đọc được, failover nhanh hơn. Multi-AZ instance thì standby không đọc được.
- **Bẫy:** "Có replica là đã HA." Replica không tự thay primary; HA là việc của Multi-AZ.
