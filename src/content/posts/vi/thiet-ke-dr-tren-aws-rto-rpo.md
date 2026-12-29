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

Một shop online chạy ở region Singapore, database là RDS bật Multi-AZ, mỗi ngày có người bấm một bản snapshot. Backup tự động thì đang tắt. Một buổi chiều, ai đó xoá nhầm bảng đơn hàng. Multi-AZ chép ngay lệnh xoá đó sang bản dự phòng. Restore từ snapshot mất 4 giờ, và 18 giờ đơn hàng kể từ lúc bấm snapshot thì mất hẳn. Trước hôm đó chưa ai từng thử restore.

Bản sao nào chép theo thời gian thực cũng chép luôn cả lỗi. Multi-AZ giữ cho bạn khi một trung tâm dữ liệu hỏng, còn xoá nhầm thì phải có backup tự động của RDS để quay về đúng phút trước khi lệnh xoá chạy. Nên bật nó ngay, trước khi bàn tới region thứ hai.

## Hỏi RTO và RPO trước khi chọn dịch vụ AWS

Rồi sếp hỏi "Singapore sập cả region thì sao". Đừng trả lời bằng tên dịch vụ vội. Hỏi lại hai điều. Ngừng bao lâu thì chịu được, con số đó là RTO. Mất bao nhiêu phút dữ liệu thì chịu được, con số đó là RPO. Ở vụ vừa rồi, RTO thực tế là 4 giờ, RPO là 18 giờ, chỉ là chẳng ai từng đồng ý với hai số đó.

Ai cũng sẽ nói "không được mất gì cả". Đưa kèm giá tiền thì họ trả lời thực tế hơn nhiều. Chốt xong thì ghi lại, có người ký.

## Bốn chiến lược DR trên AWS, từ rẻ tới đắt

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

Rẻ nhất là backup and restore. AWS Backup chép bản sao sang region khác, có chuyện thì dựng lại tất cả bằng Terraform. Mất vài giờ, và mất dữ liệu từ lần backup cuối. Công cụ nội bộ thì chừng này là đủ.

Pilot light giữ sẵn phần khó dựng nhất là dữ liệu: một read replica ở region kia, hoặc Aurora Global Database. App thì tắt, khi cần mới bật lên. Dữ liệu mất vài giây tới vài phút, chạy lại sau vài chục phút, tiền thêm chủ yếu là cái database phụ. Phần lớn hệ thống bán hàng cỡ vừa mình sẽ bắt đầu ở đây.

Warm standby là pilot light mà app đã chạy sẵn vài máy, chuyển sang chỉ còn là tăng số máy, mất vài phút. Đắt nhất là multi-site, hai region cùng nhận khách. Chi phí gần gấp đôi, và khi hai region cùng ghi một đơn hàng thì phải có cách quyết định bản nào đúng. Chỉ nên chọn mức này khi thiệt hại do ngừng hệ thống lớn hơn chi phí đó.

## Runbook chuyển region cho mô hình pilot light

Khi sự cố xảy ra, ai cũng vội và dễ làm sót, nên từng bước chuyển region phải viết sẵn trong một runbook:

```text
# Pilot light: ap-southeast-1 sập, chuyển sang ap-southeast-2
1. Xác nhận sự cố ở mức region (AWS Health, nhiều AZ cùng lỗi)   # không failover vì một AZ
2. Promote read replica ở ap-southeast-2 thành DB chính          # ghi lại giờ, đối soát sau
3. terraform apply -var="dr_active=true" trong envs/dr            # nâng số task ECS từ 0; ALB đã có sẵn
4. Kiểm /actuator/health, chạy smoke test đặt hàng
5. Xem Route 53 đã trỏ sang ALB của region phụ chưa (dig)         # health check tự chuyển, TTL thấp đặt sẵn
6. Báo khách, theo dõi lỗi và độ trễ 1 giờ đầu
```

Bước 5 cố tình không có ai sửa DNS bằng tay. API sửa bản ghi của Route 53 chạy ở us-east-1, đúng lúc sự cố lớn có thể không gọi được. Bản ghi failover kèm health check thì đặt sẵn từ trước, và việc chuyển hướng theo health check vẫn chạy khi API đó hỏng. Vì vậy ALB ở region phụ cũng phải dựng sẵn, có chỗ cho bản ghi trỏ tới.

Để ý luôn state của Terraform. Nếu bucket state nằm ở Singapore thì lúc Singapore sập, bước 3 không chạy được.

## Lỗi thường gặp khi failover sang region phụ

Thứ thiếu ở region phụ thường rất nhỏ: image chưa chép sang ECR bên đó, secret chưa có, key KMS không dùng được, hoặc quota EC2 của account ở region ấy chỉ đủ vài máy. Đọc sơ đồ thì không thấy, chạy thử mới thấy.

Nguy hiểm hơn là region Singapore hoạt động lại trong lúc bạn đã ghi dữ liệu ở region mới. Hai database cùng nhận ghi thì dữ liệu lệch nhau và rất khó gộp lại. Phải chặn ghi ở bản cũ trước khi đưa bản mới lên làm chính. Lúc quay về cũng vậy, dựng bản cũ thành replica của bản mới, đợi nó đuổi kịp rồi chuyển vào một giờ đã hẹn. Những đơn chưa kịp chép sang lúc sự cố thì phải đối soát tay.

Mỗi quý chạy thử một lần, bấm giờ, ghi số đo được bên cạnh số đã ký. Lần đầu thường không đạt, và phát hiện trong buổi diễn tập vẫn tốt hơn là lúc có sự cố thật. Các câu hay bị hỏi thêm về phần này có ở [trang phỏng vấn DR](https://steelreed.com/interview/devops/aws-disaster-recovery-strategies-rto-rpo/).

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
