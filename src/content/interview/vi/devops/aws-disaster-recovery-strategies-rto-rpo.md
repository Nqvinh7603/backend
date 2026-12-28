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

RTO là bao lâu thì chạy lại, RPO là mất tối đa bao nhiêu dữ liệu. Chọn cách rẻ nhất vẫn đạt hai số đó.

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

## 1. Chọn chiến lược DR theo RPO và RTO

Region mất lúc 13:00, snapshot cuối lúc 2:00 thì mất 11 giờ đơn hàng. Chấp nhận được thì backup & restore là đủ: AWS Backup copy sang region khác, Terraform dựng lại.

Chỉ được mất một phút dữ liệu thì DB phải replicate liên tục, bằng RDS cross-region read replica hoặc Aurora Global Database; file thì có S3 Cross-Region Replication. App chưa bật: đây là pilot light, hợp RTO cỡ 30 phút.

Cần quay lại trong vài phút thì chạy sẵn ASG nhỏ ở region phụ (warm standby). Multi-site chạy đủ hai region, chỉ đáng khi gần như không được dừng.

## 2. Failover sang region phụ

Promote replica thành DB chính, ghi thời điểm để đối soát phần chưa kịp chép. Scale app rồi chuyển traffic bằng Route 53 failover routing, theo health check hoặc người trực bấm theo runbook.

Đừng để bước nào cần API của region đang sập.

## 3. Lỗi thường phát hiện khi diễn tập DR

- Backup restore không được, hoặc thiếu quyền KMS ở region phụ.
- Quota ở region phụ quá thấp, không mở đủ máy.
- Secret, AMI, image ECR chỉ có ở region chính.

## Câu hỏi nối tiếp

- **Multi-AZ có phải DR?** Không, nó chỉ chống mất một AZ.
- **Xoá nhầm dữ liệu?** Replica chép luôn cả lệnh xoá; cần point-in-time restore.
- **Bẫy:** Chọn multi-site cho hệ thống nội bộ thì trả gần gấp đôi cho mức RTO không ai cần.
