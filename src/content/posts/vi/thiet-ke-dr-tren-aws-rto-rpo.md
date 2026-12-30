---
status: hidden
title: "Thiết kế DR trên AWS: RTO, RPO và 4 chiến lược"
description: "Một shop online xoá nhầm bảng đơn hàng, restore mất 4 giờ và mất luôn 18 giờ đơn. Cách hỏi ra hai con số RTO và RPO, chọn một trong bốn mức dự phòng trên AWS cho vừa tiền, và những chỗ khiến lúc chuyển region không chạy."
date: 2026-12-11
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [aws, disaster-recovery, availability, rto, rpo]
---

:::summary
Trước khi chọn dịch vụ nào, hỏi người làm kinh doanh hai câu: ngừng bao lâu thì chịu được, và mất bao nhiêu phút dữ liệu thì chịu được. Có hai con số đó và ngân sách thì chọn mức rẻ nhất còn đạt. Multi-AZ không cứu được khi xoá nhầm hay khi mất cả region, và bản dự phòng chưa từng diễn tập thì đừng tính là có.
:::

Một shop online chạy ở region Singapore, database là RDS bật Multi-AZ, backup tự động thì tắt, mỗi ngày có người bấm một bản snapshot. Một buổi chiều, ai đó xoá nhầm bảng đơn hàng, và Multi-AZ chép ngay lệnh xoá sang bản dự phòng. Restore từ snapshot mất 4 giờ, 18 giờ đơn hàng mất hẳn. Hãy bật backup tự động trước khi bàn tới region thứ hai, vì chỉ nó mới quay về được đúng phút trước lệnh xoá.

## Hỏi RTO và RPO trước khi chọn dịch vụ AWS

**Chốt hai con số với người chịu trách nhiệm trước: ngừng bao lâu thì chịu được, và mất bao nhiêu dữ liệu thì chịu được.**

| | Câu hỏi | Trong sự cố trên |
| --- | --- | --- |
| RTO | Ngừng bao lâu thì chịu được? | 4 giờ |
| RPO | Mất bao nhiêu phút dữ liệu thì chịu được? | 18 giờ |

Ai cũng nói "không được mất gì cả" cho tới khi thấy giá tiền. Chốt xong thì ghi lại, có người ký.

## Bốn chiến lược DR trên AWS, từ rẻ tới đắt

**Chọn mức rẻ nhất vẫn đạt RTO và RPO đã chốt. Hệ thống bán hàng cỡ vừa thường nên bắt đầu ở pilot light.**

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

| Chiến lược | Có sẵn ở region phụ | Chạy lại sau | Mất dữ liệu |
| --- | --- | --- | --- |
| Backup and restore | Bản sao AWS Backup, dựng lại bằng Terraform | Vài giờ | Từ lần backup cuối |
| Pilot light | Read replica hoặc Aurora Global Database, app tắt | Vài chục phút | Vài giây tới vài phút |
| Warm standby | Như trên, app chạy sẵn vài máy | Vài phút | Như pilot light |
| Multi-site | Cả hai region cùng nhận khách | Gần 0 | Gần 0, nhưng phải có cách xử lý khi hai bên cùng ghi một đơn |

Công cụ nội bộ thì backup and restore là đủ. Multi-site tốn gần gấp đôi, chỉ chọn khi thiệt hại do ngừng hệ thống lớn hơn chi phí đó.

## Runbook chuyển region cho mô hình pilot light

**Viết sẵn từng bước chuyển region, vì lúc có sự cố ai cũng vội và dễ làm sót.**

```text
# Pilot light: ap-southeast-1 sập, chuyển sang ap-southeast-2
1. Xác nhận sự cố ở mức region (AWS Health, nhiều AZ cùng lỗi)   # không failover vì một AZ
2. Promote read replica ở ap-southeast-2 thành DB chính          # ghi lại giờ, đối soát sau
3. terraform apply -var="dr_active=true" trong envs/dr            # nâng số task ECS từ 0; ALB đã có sẵn
4. Kiểm /actuator/health, chạy smoke test đặt hàng
5. Xem Route 53 đã trỏ sang ALB của region phụ chưa (dig)         # health check tự chuyển, TTL thấp đặt sẵn
6. Báo khách, theo dõi lỗi và độ trễ 1 giờ đầu
```

- Bước 5 không sửa DNS bằng tay, vì API của Route 53 chạy ở us-east-1, lúc sự cố lớn có thể không gọi được. Bản ghi failover kèm health check đặt sẵn thì vẫn tự chuyển, miễn là ALB ở region phụ đã dựng sẵn.
- Bucket state của Terraform đừng để ở Singapore. Singapore sập thì bước 3 không chạy được.

## Lỗi thường gặp khi failover sang region phụ

**Chạy thử mỗi quý, vì những thứ còn thiếu ở region phụ chỉ lộ ra khi chạy thật.**

Hay thiếu: image chưa chép sang ECR bên đó, secret chưa có, key KMS không dùng được, quota EC2 chỉ đủ vài máy. Khi diễn tập, bấm giờ và ghi số đo được bên cạnh số đã ký.

Nguy hiểm hơn là Singapore hoạt động lại khi bạn đã ghi ở region mới. Hai database cùng nhận ghi thì rất khó gộp lại:

1. Chặn ghi ở bản cũ trước khi đưa bản mới lên làm chính.
2. Lúc quay về, dựng bản cũ thành replica của bản mới, đợi đuổi kịp rồi chuyển vào giờ đã hẹn.
3. Đối soát tay những đơn chưa kịp chép sang.

Các câu hay bị hỏi thêm có ở [trang phỏng vấn DR](https://steelreed.com/interview/devops/aws-disaster-recovery-strategies-rto-rpo/).

## Bài tập

### Bài 1: Chọn chiến lược DR theo RTO, RPO và ngân sách

Hệ thống đặt lịch khám cần RTO 1 giờ, RPO 5 phút, tiền thêm cho DR tối đa 20% chi phí hiện tại. AI đưa hai phương án: (A) multi-site, hai region cùng chạy; (B) snapshot RDS mỗi 4 giờ rồi chép sang region khác. Bạn chọn gì?

::::deep[Lời giải Bài 1]
Không chọn cái nào. (A) đạt cả hai số nhưng tốn gần gấp đôi, và phải giải thêm chuyện hai region cùng nhận một lịch hẹn. (B) rẻ nhưng có thể mất tới 4 giờ dữ liệu, trong khi chỉ được mất 5 phút.

Pilot light vừa với đề bài: Aurora Global Database hoặc RDS cross-region replica giữ dữ liệu trễ vài giây tới vài phút, app bật lên bằng Terraform trong vòng 1 giờ. Nhớ tính giá database phụ xem có nằm trong 20% không, và theo dõi độ trễ của replica, vượt 5 phút là phải báo động.

Nếu sau này RTO rút xuống còn vài phút thì để app chạy sẵn ở region phụ, thành warm standby.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| recovery time objective | /rɪˈkʌv.ɚ.i taɪm əbˈdʒek.tɪv/ | thời gian chạy lại tối đa | "Our RTO is one hour." |
| recovery point objective | /rɪˈkʌv.ɚ.i pɔɪnt əbˈdʒek.tɪv/ | lượng dữ liệu mất tối đa | "An RPO of five minutes needs continuous replication." |
| pilot light | /ˈpaɪ.lət laɪt/ | chỉ giữ phần lõi chạy sẵn | "We run a pilot light in a second region." |
| failover | /ˈfeɪlˌoʊ.vɚ/ | chuyển sang hệ dự phòng | "Failover is a replica promotion; Route 53 health checks move the traffic." |
| game day | /ɡeɪm deɪ/ | buổi diễn tập sự cố | "We run a DR game day every quarter." |
