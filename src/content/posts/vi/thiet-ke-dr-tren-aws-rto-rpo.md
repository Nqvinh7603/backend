---
status: hidden
title: "Thiết kế DR trên AWS: RTO, RPO và 4 chiến lược"
description: "Chọn chiến lược disaster recovery trên AWS theo RTO và RPO: backup & restore, pilot light, warm standby và multi-site; dịch vụ dùng cho từng cách, failover bằng Route 53, và những lý do khiến DR không chạy khi cần."
date: 2026-12-11
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [aws, disaster-recovery, availability, rto, rpo]
---

:::summary
```mermaid
flowchart TD
  B["Business: RTO, RPO, ngân sách"] --> C{"RPO dưới vài phút?"}
  C -->|"không"| BR["Backup & restore"]
  C -->|"có"| R{"RTO dưới vài phút?"}
  R -->|"không"| PL["Pilot light"]
  R -->|"có"| W{"RTO gần 0?"}
  W -->|"không"| WS["Warm standby"]
  W -->|"có"| MS["Multi-site"]
```

- **RTO**: bao lâu thì chạy lại. **RPO**: mất tối đa bao nhiêu phút dữ liệu.
- Bốn chiến lược đi từ rẻ, chậm (backup & restore) tới đắt, nhanh (multi-site).
- Chọn cái **rẻ nhất vẫn đạt** con số business ký, không chọn cái "xịn" nhất.
- Multi-AZ chống mất một AZ, **không** phải DR cho mất region hay xoá nhầm.
- DR chưa diễn tập là DR chưa có: restore thử ít nhất mỗi quý.

**Đọc tiếp nếu:** sếp hỏi "region Singapore sập thì sao?" và bạn chưa có con số để trả lời.
:::

## 1. Vấn đề

Một shop online chạy ở một region, RDS Multi-AZ, mỗi ngày một snapshot tay; backup tự động (khôi phục theo thời điểm) đang tắt. Một lần xoá nhầm bảng đơn hàng: Multi-AZ chép luôn lệnh xoá, restore snapshot mất 4 giờ và mất 18 giờ đơn hàng. Không ai từng thử restore.

## 2. Ý chính

DR giống phương án mất điện của bệnh viện. Phòng khám nhỏ có hộp nến; bệnh viện lớn có máy phát chạy sẵn. Câu hỏi không phải "cách nào tốt nhất" mà "mất điện bao lâu thì chấp nhận được, và trả bao nhiêu cho điều đó".

| Chiến lược | Region phụ có gì | RTO / RPO gần đúng | Chi phí thêm |
| --- | --- | --- | --- |
| Backup & restore | backup copy sang | giờ / giờ | thấp nhất |
| Pilot light | DB replicate, app tắt | chục phút / phút | DB phụ |
| Warm standby | bản thu nhỏ đang chạy | phút / giây | DB + vài máy |
| Multi-site | bản đầy đủ nhận traffic | gần 0 / gần 0 | gần gấp đôi |

### 2.1 Mỗi cách dùng dịch vụ gì?

- **Backup & restore**: AWS Backup copy sang region khác, Terraform dựng lại toàn bộ.
- **Pilot light**: RDS cross-region read replica hoặc Aurora Global Database; S3 Cross-Region Replication.
- **Warm standby**: thêm ASG hoặc ECS service ở region phụ với số máy nhỏ.
- **Multi-site**: Route 53 latency routing, DynamoDB global tables hoặc thiết kế ghi tránh xung đột.

### 2.2 Chọn thế nào?

| Dùng khi | Không dùng khi |
| --- | --- |
| Pilot light: RPO phút, RTO chục phút, ngân sách vừa | chỉ là tool nội bộ chịu được nửa ngày |
| Multi-site: mỗi phút ngừng mất rất nhiều tiền | team chưa xử lý được ghi trùng giữa hai region |

### 2.3 Người phỏng vấn hay xoáy vào đâu?

- **Failover phụ thuộc chính region đang hỏng**: sửa bản ghi DNS bằng tay cần control plane của Route 53, vốn chạy ở us-east-1. Nên dùng bản ghi failover kèm health check đặt sẵn: chúng tự chuyển ở data plane, không cần gọi API.
- **Split brain**: region cũ sống lại mà vẫn nhận ghi thì có hai primary lệch nhau. Chặn bản cũ (dừng app, chặn ghi) trước khi promote.
- **Quay về (failback)**: sau khi promote, primary cũ đã lỗi thời. Dựng lại nó làm replica của primary mới, chờ bắt kịp, chuyển trong một khung giờ đã lên lịch, và đối soát phần ghi chưa kịp replicate.
- Đánh đổi: RPO càng nhỏ thì replication càng gần đồng bộ, trả bằng độ trễ ghi và tiền.

## 3. Runbook failover mẫu

```text
# Pilot light: ap-southeast-1 sập, chuyển sang ap-southeast-2
1. Xác nhận sự cố ở mức region (AWS Health, nhiều AZ cùng lỗi)   # không failover vì một AZ
2. Promote read replica ở ap-southeast-2 thành DB chính          # ghi lại giờ, đối soát sau
3. terraform apply -var="dr_active=true" trong envs/dr            # dựng ECS, ALB từ code
4. Kiểm /actuator/health, chạy smoke test đặt hàng
5. Route 53: đổi bản ghi failover sang ALB của region phụ          # TTL thấp đặt sẵn
6. Báo khách, theo dõi lỗi và độ trễ 1 giờ đầu
```

Nền tảng khác: GCP và Azure có cùng bốn mức; tên dịch vụ khác, cách nghĩ giống hệt.

## 4. Làm việc với AI

**Giao cho AI:** viết runbook từ sơ đồ hạ tầng, sinh Terraform cho region phụ, ước tính chi phí từng chiến lược.

**Tự kiểm:**

- [ ] RTO và RPO là con số business đã ký, ghi trong tài liệu.
- [ ] Đã restore thử backup sang region phụ trong quý này, đo được thời gian.
- [ ] Image ECR, secret, AMI, key KMS đều có ở region phụ.
- [ ] Quota EC2, RDS ở region phụ đủ cho tải thật.

## 5. Bài tập

### Bài 1: Chọn giữa hai thiết kế AI đưa

Hệ thống đặt lịch khám: RTO 1 giờ, RPO 5 phút, ngân sách DR tối đa 20% chi phí hiện tại. AI đề xuất (A) multi-site active/active, hoặc (B) snapshot RDS mỗi 4 giờ copy sang region khác. Chọn gì?

::::deep[Lời giải Bài 1]
- (A) đạt số nhưng gần gấp đôi chi phí, vượt ngân sách; ghi ở hai region còn cần xử lý xung đột lịch hẹn.
- (B) rẻ nhưng RPO tới 4 giờ, không đạt 5 phút.
- Chọn **pilot light**: Aurora Global Database hoặc RDS cross-region replica (RPO giây tới phút), app dựng bằng Terraform trong RTO 1 giờ. Điều kiện đổi lựa chọn: RTO xuống vài phút thì lên warm standby.
::::

## Tóm tắt

- Chốt RTO, RPO, ngân sách trước, rồi mới chọn chiến lược.
- Bốn mức: backup & restore, pilot light, warm standby, multi-site.
- Replicate chép cả lỗi; xoá nhầm cần point-in-time restore.
- Chưa diễn tập thì chưa có DR.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| recovery time objective | /rɪˈkʌv.ɚ.i taɪm əbˈdʒek.tɪv/ | thời gian chạy lại tối đa | "Our RTO is one hour." |
| recovery point objective | /rɪˈkʌv.ɚ.i pɔɪnt əbˈdʒek.tɪv/ | lượng dữ liệu mất tối đa | "An RPO of five minutes needs continuous replication." |
| pilot light | /ˈpaɪ.lət laɪt/ | chỉ giữ phần lõi chạy sẵn | "We run a pilot light in a second region." |
| failover | /ˈfeɪlˌoʊ.vɚ/ | chuyển sang hệ dự phòng | "Failover is a Route 53 change plus a replica promotion." |
| game day | /ɡeɪm deɪ/ | buổi diễn tập sự cố | "We run a DR game day every quarter." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
