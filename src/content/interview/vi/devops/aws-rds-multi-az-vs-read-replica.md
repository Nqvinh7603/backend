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
  why: "Multi-AZ ghi đồng bộ sang standby ở AZ khác và tự failover bằng cách đổi DNS endpoint. Read replica nhận dữ liệu bất đồng bộ nên có lag và không tự thay primary."
  wrong:
    - "Read replica nhận dữ liệu bất đồng bộ nên có thể trễ, và muốn thay primary phải promote bằng tay."
    - "Restore tay mất nhiều thời gian, không tự chuyển, và mất mọi dữ liệu ghi sau snapshot."
    - "Máy to hơn vẫn là một máy: phần cứng hỏng thì không có gì để chuyển sang."
---

## Trả lời ngắn

RDS là database do AWS vận hành: backup, vá lỗi, failover có sẵn. Multi-AZ để primary chết thì có máy thay, read replica để chia bớt tải đọc.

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

## 1. RDS và PostgreSQL tự cài trên EC2

Postgres trên EC2 chạy được ngay, việc còn lại mới nhiều: đặt lịch backup và thử restore, vá bản mới, dựng standby, viết cách failover, gắn giám sát. Đổi lại bạn có toàn quyền trên máy và cài extension nào cũng được.

RDS làm hộ gần hết phần đó. Bạn không SSH được và chỉ dùng extension trong danh sách cho phép. Team nhỏ nên chọn RDS hoặc Aurora, trừ khi cần extension RDS không có.

## 2. Failover: Multi-AZ khác read replica

Có Multi-AZ thì mỗi lần commit đều được ghi đồng bộ sang standby ở AZ khác. Primary hỏng thì RDS tự trỏ DNS của endpoint sang standby, thường mất một đến hai phút, app giữ nguyên chuỗi kết nối.

Chỉ có read replica thì phải tự promote. Replica nhận dữ liệu bất đồng bộ, nên vài giao dịch cuối có thể chưa kịp sang.

## 3. Chuyển query báo cáo sang read replica

Trong Spring Boot, khai hai datasource: ghi vào primary, báo cáo và tìm kiếm đọc từ replica. Vừa ghi xong thì đọc lại ở primary, vì replica có thể chưa có dòng đó.

## Câu hỏi nối tiếp

- **Lỡ `DELETE` nhầm thì cứu bằng gì?** Point-in-time restore, ra một instance mới, không ghi đè cái cũ. Standby và replica đã chép luôn lệnh sai.
- **App cần làm gì khi failover?** Retry, và để pool mở connection mới theo DNS mới.
- **Multi-AZ DB cluster khác gì?** Có một writer và hai standby đọc được, failover nhanh hơn.
- **Bẫy:** Thấy có replica là yên tâm về HA. Primary chết lúc nửa đêm thì app đứng chờ có người dậy promote.
