---
status: hidden
title: "Disaster recovery trên AWS: backup & restore, pilot light, warm standby hay multi-site? Chọn theo RTO và RPO thế nào?"
level: senior
access: max
order: 1510
subtopic: aws-deep
tags: [aws, disaster-recovery, rto, rpo, availability]
posts: [thiet-ke-dr-tren-aws-rto-rpo]
related: [aws-multi-az-high-availability, aws-rds-multi-az-vs-read-replica, availability-99-5-to-99-95]
quiz:
  question: "Yêu cầu: mất region thì chạy lại trong 30 phút, mất tối đa 1 phút dữ liệu, ngân sách vừa phải. Chiến lược hợp nhất?"
  options:
    - "Backup & restore: snapshot hằng ngày copy sang region khác"
    - "Pilot light: DB replicate liên tục sang region phụ, app dựng khi cần"
    - "Multi-site active/active ở hai region"
    - "Multi-AZ trong một region là đủ"
  answer: 1
  why: "RPO 1 phút cần replicate liên tục, snapshot ngày không đạt. RTO 30 phút đủ để dựng app bằng IaC ở region phụ, nên không cần trả tiền chạy cả bản thứ hai. Multi-AZ không chịu được mất region."
  wrong:
    - "Snapshot hằng ngày có thể mất tới 24 giờ dữ liệu, xa mức RPO 1 phút; restore cũng khó xong trong 30 phút."
    - "Đạt cả RTO lẫn RPO nhưng phải trả tiền chạy đủ hai region, quá tay so với yêu cầu 30 phút và ngân sách vừa phải."
    - "Multi-AZ chỉ chịu được mất một AZ. Mất cả region thì mọi AZ trong đó cùng mất."
---

## Trả lời ngắn

**RTO** là bao lâu thì chạy lại; **RPO** là mất tối đa bao nhiêu phút dữ liệu. Bốn chiến lược đi từ rẻ, chậm tới đắt, nhanh. Chọn cái **rẻ nhất vẫn đạt** mức business ký.

| Chiến lược | Region phụ có gì | RTO / RPO gần đúng |
|---|---|---|
| Backup & restore | chỉ backup | giờ / giờ |
| Pilot light | DB replicate, app tắt | chục phút / phút |
| Warm standby | bản thu nhỏ đang chạy | phút / giây |
| Multi-site | bản đầy đủ nhận traffic | gần 0 / gần 0 |

**3 ý phải nói:**

1. Business chốt RTO, RPO trước.
2. Rẻ nhất mà vẫn đạt.
3. Chưa diễn tập thì chưa có DR.

## 1. Mỗi cái hợp khi nào?

Như dự phòng điện: hộp nến (backup), máy phát chưa nổ (pilot light), máy phát chạy không tải (warm standby), hai lưới điện cùng cấp (multi-site).

- **Backup & restore**: AWS Backup copy sang region khác, dựng lại bằng Terraform.
- **Pilot light**: RDS cross-region read replica hoặc Aurora Global Database, S3 Cross-Region Replication.
- **Warm standby**: ASG ở region phụ chạy min nhỏ, failover xong thì scale lên.

## 2. Failover thế nào?

- Route 53 **failover routing** với health check, hoặc người bấm theo runbook.
- Promote replica thành DB chính, ghi thời điểm để đối soát.
- Đừng dựa vào API của region đang sập: chuẩn bị sẵn ở region phụ.

## 3. Bẫy làm DR không chạy

- Chưa restore thử: backup hỏng, thiếu quyền KMS ở region phụ.
- Quota region phụ thấp, không đủ máy khi cần.
- Secret, AMI, image ECR chỉ có ở region chính.

## Câu hỏi nối tiếp

- **Multi-AZ có phải DR?** Không; nó chỉ chống mất một AZ.
- **Xoá nhầm dữ liệu?** Replicate chép cả lỗi; cần point-in-time restore.
- **Bẫy:** chọn multi-site cho hệ thống nội bộ, trả tiền gấp đôi cho RTO không ai cần.
