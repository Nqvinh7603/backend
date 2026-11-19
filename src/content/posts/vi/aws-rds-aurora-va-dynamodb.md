---
title: "AWS RDS, Aurora và DynamoDB: database được quản lý cho service Spring Boot"
description: "RDS quản lý giúp gì và không giúp gì, Multi-AZ khác read replica, backup và point-in-time restore, parameter group, giới hạn kết nối và RDS Proxy với HikariCP, Aurora tóm tắt; DynamoDB với partition key, sort key, capacity mode, GSI và khi nào chọn thay RDS; ElastiCache trong một đoạn."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, rds, aurora, dynamodb, database, spring-boot]
---

"Database trên AWS bạn dùng gì, cấu hình sao để không mất dữ liệu?" gần như chắc được hỏi khi JD ghi AWS. Bài này đi qua RDS, Aurora, DynamoDB và những chỗ service Spring Boot hay vấp khi nối vào.

:::summary
- **RDS** là MySQL/PostgreSQL do AWS vận hành: vá, backup, failover. Schema, query và số kết nối vẫn là việc của bạn.
- **Multi-AZ** để **sẵn sàng**: standby đồng bộ ở AZ khác, tự failover. **Read replica** để **chia tải đọc**: bất đồng bộ, có độ trễ.
- Backup tự động cho khôi phục về một thời điểm bất kỳ (PITR), luôn ra một **instance mới**.
- `max_connections` tính theo RAM của instance: tổng pool của mọi instance app phải nhỏ hơn nó.
- **Aurora**: tương thích MySQL/PostgreSQL, storage dùng chung, failover nhanh, replica gần như không trễ.
- **DynamoDB**: key-value, thiết kế bảng theo câu truy vấn đã biết trước.
- Bẫy số 1: tưởng read replica hay Multi-AZ là backup.

**Hình dung:** RDS là thuê xe kèm bảo dưỡng: hãng lo sửa chữa, đổi xe khi hỏng, còn lái thế nào và chở bao nhiêu người vẫn do bạn.
:::

## Sơ đồ tóm tắt

```mermaid
flowchart LR
  A["Spring Boot + HikariCP"] -->|"ghi và đọc mới nhất"| P["Primary (AZ a)"]
  P -->|"đồng bộ"| S["Standby (AZ b), không đọc được"]
  P -->|"bất đồng bộ"| R["Read replica"]
  A -->|"đọc chấp nhận trễ"| R
  P -->|"snapshot + log"| B["Backup trên S3"]
```

::::sheet
### RDS quản lý gì
RDS là **database quan hệ được quản lý**: AWS chạy máy và engine, bạn dùng qua một endpoint, không có SSH.

| AWS lo | Bạn vẫn lo |
| --- | --- |
| Cài đặt, vá, thay máy hỏng | Schema, index, câu query |
| Backup, failover | Connection pool, số kết nối |
| Metric, log cơ bản | Chọn cỡ instance, security group |

### Multi-AZ và read replica
**Multi-AZ** giữ một standby đồng bộ để tự failover. **Read replica** nhận thay đổi bất đồng bộ để phục vụ câu đọc.

```mermaid
flowchart TD
  A["App"] --> P["Primary"]
  P -->|"đồng bộ"| S["Standby: chỉ để failover"]
  P -->|"bất đồng bộ"| R["Replica: đọc, có trễ"]
  A -.->|"SELECT báo cáo"| R
```

### Kết nối từ Spring Boot
Mỗi kết nối tốn RAM của database, nên `max_connections` có hạn. **Số instance × pool** phải nhỏ hơn giới hạn đó.

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10     # 8 task = 80 kết nối
  max-lifetime: 1500000     # 25 phút
  connection-timeout: 3000  # 3 giây
```

### DynamoDB và khoá
DynamoDB là bảng key-value. **Partition key** quyết định item nằm ở đâu; **sort key** sắp xếp các item cùng partition.

| Thành phần | Vai trò | Ví dụ |
| --- | --- | --- |
| Partition key | Băm để chia dữ liệu | `customerId` |
| Sort key | Sắp xếp, lọc theo khoảng | `createdAt` |
| GSI | Truy vấn theo khoá khác | `status` |

### Chọn RDS hay DynamoDB
Mặc định là **RDS/Aurora**. Chọn DynamoDB khi cách truy vấn đơn giản, biết trước, và tải rất lớn hoặc thất thường.

- Cần JOIN, transaction phức tạp, báo cáo: RDS
- Tra theo khoá, tải lớn, ít vận hành: DynamoDB
- Cache, session, đếm: ElastiCache

### Ghi nhớ
- Multi-AZ để sẵn sàng, read replica để chia tải đọc.
- PITR luôn tạo instance mới, endpoint mới.
- DynamoDB: thiết kế khoá theo câu truy vấn.
### Điểm phỏng vấn
- Multi-AZ khác read replica? → Đồng bộ để failover, bất đồng bộ để đọc.
- Lỗi "too many connections"? → Tổng pool vượt `max_connections`, giảm pool hoặc RDS Proxy.
- Khi nào dùng DynamoDB? → Truy vấn theo khoá, biết trước, tải lớn.
### Lỗi thường gặp
- Coi read replica hay Multi-AZ là backup.
- Đọc từ replica ngay sau khi ghi, thấy dữ liệu cũ.
- Dùng `Scan` của DynamoDB thay cho `Query` theo khoá.
::::

## 1. RDS quản lý gì và không quản lý gì

**Ý chính:** RDS chạy hộ bạn một engine quen thuộc (PostgreSQL, MySQL, MariaDB, Oracle, SQL Server) và lo phần vận hành máy. Mọi thứ thuộc về dữ liệu và cách dùng vẫn là của bạn.

- **AWS lo**: dựng instance, vá hệ điều hành và engine, backup, thay máy hỏng, failover, metric.
- **Bạn lo**: schema, index, query chậm, connection pool, cỡ instance, ai được nối vào.
- **Bạn không có**: SSH và quyền superuser thật; cấu hình engine đi qua parameter group (phần 3).

App nối vào một **endpoint** là tên DNS; khi failover, tên đó trỏ sang máy mới. Database nằm trong private subnet, security group chỉ mở port cho service ([VPC](/posts/aws-vpc-subnet-security-group)).

## 2. Multi-AZ và read replica: hai mục đích khác nhau

**Ý chính:** Multi-AZ trả lời "máy chết thì sao", read replica trả lời "đọc nhiều quá thì sao".

| | Multi-AZ | Read replica |
| --- | --- | --- |
| Mục đích | sẵn sàng (availability) | chia tải đọc |
| Sao chép | đồng bộ | bất đồng bộ, có độ trễ |
| Đọc được không | không (bản một standby) | có, qua endpoint riêng |
| Khi primary chết | tự failover, giữ nguyên endpoint | phải promote bằng tay |

Failover Multi-AZ thường mất 1–2 phút; kết nối đang mở bị đứt, app phải nối lại. Cơ chế sao chép và cách tách đọc ghi trong Spring có ở bài [replication và tách đọc ghi](/posts/replication-primary-replica-va-tach-doc-ghi).

:::pitfall[Đọc từ read replica ngay sau khi ghi]{level=mid}
Người dùng bấm "Lưu" rồi tải lại trang; câu SELECT tới replica chưa kịp nhận thay đổi nên họ thấy dữ liệu cũ. Độ trễ thường nhỏ nhưng tăng vọt khi primary ghi nặng. Sửa: câu đọc cần thấy dữ liệu vừa ghi thì đi primary; chỉ đẩy báo cáo, tìm kiếm sang replica; theo dõi metric `ReplicaLag`.
:::

## 3. Backup, point-in-time restore và parameter group

**Ý chính:** RDS chụp snapshot hằng ngày và lưu transaction log, nên khôi phục được về một giây bất kỳ trong thời gian lưu giữ (tối đa 35 ngày), trên một instance mới.

- **Backup tự động**: snapshot hằng ngày + log; mốc khôi phục gần nhất thường cách hiện tại khoảng 5 phút.
- **Snapshot thủ công**: giữ tới khi bạn xoá; chụp trước migration rủi ro.
- **Parameter group**: bộ cấu hình engine (`max_connections`, slow query log). Tham số *dynamic* áp dụng ngay, *static* cần reboot. Group mặc định không sửa được, phải tạo group riêng.

Multi-AZ và replica **không phải backup**: câu `DELETE` thiếu `WHERE` được sao chép sang cả hai trong tích tắc. Chỉ PITR cứu được.

## 4. Kết nối từ Spring Boot: HikariCP, giới hạn kết nối và RDS Proxy

**Ý chính:** mỗi kết nối tốn RAM phía database, nên RDS đặt `max_connections` theo RAM của instance. Tổng pool của mọi instance app phải nằm dưới con số đó, kể cả lúc đang deploy.

```yaml
spring:
  datasource:
    url: jdbc:postgresql://orders.abc123.ap-southeast-1.rds.amazonaws.com:5432/orders
    username: ${DB_USER}
    password: ${DB_PASSWORD}        # lấy từ Secrets Manager, không ghi cứng
    hikari:
      maximum-pool-size: 10
      max-lifetime: 1500000         # 25 phút
      connection-timeout: 3000      # chờ 3 giây rồi báo lỗi
```

8 task × pool 10 = 80 kết nối; rolling deploy chạy tạm 16 task là 160. Cách chọn cỡ pool ở bài [HikariCP](/posts/connection-pool-hikaricp); cách đưa mật khẩu vào ở bài [triển khai](/posts/aws-trien-khai-spring-boot-ecs-lambda-sqs).

**RDS Proxy** là connection pool do AWS chạy, đứng giữa app và database: nhiều kết nối từ app dùng chung ít kết nối thật. Hợp với Lambda (mỗi instance hàm mở kết nối riêng) và hệ có rất nhiều instance.

:::pitfall[Tổng pool của các instance vượt max_connections]{level=senior}
Mỗi instance đặt pool 30 "cho chắc"; auto scaling tăng từ 4 lên 20 instance đúng lúc tải cao, 600 kết nối vượt giới hạn, instance mới không khởi động nổi vì `FATAL: too many connections`. Sửa: tính `số instance tối đa × pool`, chừa chỗ cho deploy và quản trị; giảm pool; vẫn thiếu thì thêm RDS Proxy.
:::

## 5. Aurora tóm tắt

**Ý chính:** Aurora là engine của AWS, tương thích MySQL và PostgreSQL nên app không đổi code. Khác biệt nằm ở tầng lưu trữ dùng chung cho cả cluster.

- Storage giữ **6 bản sao trên 3 AZ**, tự lớn dần; các instance compute gắn vào cùng storage đó.
- Tới 15 replica đọc chung storage nên độ trễ rất thấp; replica nào cũng thay được writer khi failover, thường nhanh hơn RDS Multi-AZ.
- Hai endpoint: **cluster endpoint** trỏ tới writer, **reader endpoint** chia đều các replica.
- **Aurora Serverless v2** tự co giãn compute theo tải.

Đổi lại Aurora thường đắt hơn ở hệ nhỏ.

## 6. DynamoDB: partition key, sort key, capacity và GSI

**Ý chính:** DynamoDB là database key-value không có instance để quản lý, scale ngang bằng cách băm partition key. Chỉ truy vấn nhanh được theo khoá, nên phải thiết kế bảng theo câu truy vấn.

- **Partition key** (PK) được băm để chọn partition. **Sort key** (SK) tuỳ chọn, sắp xếp các item cùng PK.
- **Query** đọc một PK, lọc SK theo khoảng: nhanh. **Scan** đọc cả bảng: chậm và đắt.
- **GSI** (global secondary index): bản sao của bảng với PK/SK khác, để truy vấn theo thuộc tính khác; cập nhật bất đồng bộ.
- **Capacity**: *on-demand* trả theo request; *provisioned* đặt trước số đọc/ghi mỗi giây, rẻ hơn khi tải đều, vượt thì bị throttle.
- Đọc mặc định là nhất quán cuối cùng, có tuỳ chọn đọc nhất quán mạnh. Một item tối đa 400 KB.

Ví dụ bảng `Orders`: PK `customerId`, SK `createdAt#orderId` trả lời "đơn của khách X trong tháng 11" bằng một Query. Muốn tìm theo `status` thì thêm GSI.

:::tradeoff[RDS hay DynamoDB]{level=mid}
- **RDS/Aurora**: SQL, JOIN, transaction nhiều bảng, truy vấn tự do. Đổi lại scale ghi chủ yếu là nâng cỡ máy, và phải quản kết nối, instance.
- **DynamoDB**: độ trễ ổn định ở mọi quy mô, không có instance để lo, hợp với Lambda. Đổi lại không JOIN, đổi cách truy vấn sau này tốn công.
- Dữ liệu nghiệp vụ có quan hệ: RDS. Giỏ hàng, session, tra theo ID ở tải lớn: DynamoDB. Tiêu chí chung ở bài [chọn database](/posts/chon-database-sql-nosql-newsql).
:::

## 7. ElastiCache trong một đoạn

**Ý chính:** ElastiCache là Redis (hoặc Valkey, Memcached) được quản lý, đặt trong VPC, để cache và giữ dữ liệu tạm.

AWS lo vá, replica và failover. Dùng cho cache trước RDS, session, rate limit. Cách dùng không khác Redis tự chạy: xem [cache-aside](/posts/cache-aside-va-invalidation) và [Redis replication, cluster](/posts/redis-persistence-replication-cluster).

::::deep[Đào sâu: hot partition của DynamoDB và PITR tạo instance mới]
:::pitfall[Partition key ít giá trị tạo hot partition]{level=senior}
Chọn PK là `status` hay `ngày` thì phần lớn request dồn vào vài partition. Triệu chứng: bị throttle dù tổng capacity còn thừa. Sửa: chọn PK nhiều giá trị và truy cập đều (`customerId`, `orderId`); thuộc tính ít giá trị chỉ làm khoá của GSI khi lượng truy vấn nhỏ, hoặc ghép thêm hậu tố để chia đều.
:::

:::til[Point-in-time restore không ghi đè database đang chạy]{level=mid}
PITR và restore từ snapshot luôn tạo **một instance mới với endpoint mới**; instance cũ vẫn chạy với dữ liệu hỏng. Các bước sau sự cố xoá nhầm: restore về thời điểm ngay trước sự cố, kiểm tra dữ liệu, rồi hoặc chép phần bị mất về instance cũ, hoặc đổi cấu hình app sang endpoint mới. Instance mới không tự mang theo mọi thiết lập: kiểm lại security group và parameter group. Thời gian restore tăng theo kích thước dữ liệu, nên phải diễn tập để biết RTO thật.
:::
::::

## Bài tập

**Đề.** Service `orders` (Spring Boot, PostgreSQL) chạy 6 task ECS, auto scaling tối đa 12. Yêu cầu: chết một AZ không mất dữ liệu; trang báo cáo nặng không làm chậm đặt hàng; giỏ hàng cần đọc ghi vài mili giây theo `userId`. Chọn cấu hình database và tính connection pool, giả sử `max_connections` là 400.

::::deep[Lời giải: Multi-AZ, một read replica, pool 12 và bảng DynamoDB cho giỏ hàng]
Chưa chạy trên tài khoản AWS thật; đây là thiết kế theo tài liệu.

1. **Sẵn sàng**: RDS PostgreSQL Multi-AZ (hoặc Aurora với một replica ở AZ khác). Backup tự động 7–14 ngày để có PITR.
2. **Báo cáo**: một read replica; `DataSource` thứ hai trỏ vào endpoint của replica, chỉ dùng cho câu đọc chấp nhận trễ.
3. **Pool**: lúc rolling deploy có thể chạy 24 task. Chừa 40 kết nối cho quản trị và migration: (400 − 40) / 24 = 15, chọn `maximum-pool-size: 12`. Replica có giới hạn riêng nên pool báo cáo tính riêng, ví dụ 5.
4. **Failover**: `connection-timeout` 3 giây, `max-lifetime` 25 phút; đặt TTL cache DNS của JVM ngắn (`networkaddress.cache.ttl=30`) để nhận địa chỉ mới của endpoint.
5. **Giỏ hàng**: bảng DynamoDB `Carts`, PK `userId`, SK `productId`, on-demand, bật TTL để tự xoá giỏ bỏ quên. Đọc cả giỏ là một Query theo `userId`.

Kiểm chứng nên làm trên môi trường thử: reboot có failover (`aws rds reboot-db-instance --db-instance-identifier orders --force-failover`) khi đang chạy tải, đo số request lỗi và thời gian hồi phục.
::::

## Ghi nhớ

- Nói được RDS lo gì và phần nào vẫn là việc của bạn.
- Phân biệt Multi-AZ với read replica, và vì sao cả hai không phải backup.
- Tính được tổng kết nối từ số instance và cỡ pool, biết khi nào cần RDS Proxy.
- Thiết kế được partition key, sort key cho một cách truy vấn cho trước.

## Câu hỏi phỏng vấn

:::interview[RDS khác gì so với tự cài PostgreSQL trên EC2?]{level=junior}
**RDS là dịch vụ được quản lý: AWS lo cài đặt, vá, backup, thay máy hỏng và failover; tự cài trên EC2 thì bạn làm hết những việc đó, đổi lại có toàn quyền với máy.**

Với RDS bạn không có SSH hay superuser thật, cấu hình qua parameter group. Phần lớn team chọn RDS vì vận hành database là việc khó và rủi ro. Tự cài chỉ khi cần extension hay cấu hình mà RDS không hỗ trợ.
:::

:::interview[Multi-AZ và read replica khác nhau thế nào?]{level=junior}
**Multi-AZ là bản standby sao chép đồng bộ ở AZ khác để tự failover; read replica là bản sao bất đồng bộ để chia tải đọc.**

Standby của Multi-AZ (bản một standby) không nhận query; endpoint giữ nguyên khi failover. Replica đọc được qua endpoint riêng, có độ trễ, muốn thành primary phải promote. Hệ production thường dùng cả hai.
:::

:::interview[Read replica có thay được backup không?]{level=mid}
**Không. Replica sao chép mọi thay đổi, kể cả lệnh xoá nhầm, chỉ sau vài mili giây.**

Backup bảo vệ khỏi lỗi logic và lỗi con người: PITR đưa dữ liệu về trước thời điểm sự cố, trên một instance mới. Replica và Multi-AZ chỉ bảo vệ khỏi hỏng máy hoặc mất AZ. Cần cả hai, và phải diễn tập restore.
:::

:::interview[Service báo "too many connections" khi scale ra. Bạn xử lý thế nào?]{level=mid}
**Tổng số kết nối (số instance × cỡ pool) đã vượt `max_connections` của database, vốn tính theo RAM của instance.**

Xem metric `DatabaseConnections`. Giảm `maximum-pool-size` (pool nhỏ thường đủ nếu query nhanh), tìm kết nối bị giữ lâu do transaction dài, tính lại cho lúc deploy và scale tối đa. Nếu số instance buộc phải lớn hoặc dùng Lambda, thêm RDS Proxy để dùng chung kết nối.
:::

:::interview[Khi nào bạn chọn DynamoDB thay cho RDS?]{level=mid}
**Khi cách truy vấn đơn giản, biết trước, chủ yếu theo khoá, và cần độ trễ ổn định ở tải rất lớn hoặc thất thường mà không muốn vận hành instance.**

Ví dụ: session, giỏ hàng, trạng thái thiết bị, bảng idempotency key. Không chọn khi cần JOIN, báo cáo tự do, transaction nhiều thực thể, hoặc khi chưa biết sẽ truy vấn thế nào.
:::

:::interview[Bảng DynamoDB bị throttle dù capacity tổng còn thừa. Vì sao?]{level=senior}
**Vì hot partition: phần lớn request dồn vào một vài giá trị partition key, trong khi giới hạn thông lượng áp theo từng partition.**

- Kiểm tra phân bố khoá bằng CloudWatch Contributor Insights.
- Sửa thiết kế: PK nhiều giá trị hơn, hoặc ghép hậu tố để chia một khoá nóng thành nhiều partition.
- GSI có PK ít giá trị cũng bị nóng và làm throttle ngược lại bảng chính khi ghi.
- Kiểm tra xem code có đang `Scan` hay không.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| managed service | /ˈmæn.ɪdʒd ˈsɝː.vɪs/ | dịch vụ được quản lý | "RDS is a managed service, but query tuning is still on us." |
| failover | /ˈfeɪlˌoʊ.vɚ/ | chuyển sang máy dự phòng | "Multi-AZ failover keeps the same endpoint." |
| read replica | /riːd ˈrep.lɪ.kə/ | bản sao để đọc | "Reports go to a read replica and tolerate some lag." |
| replication lag | /ˌrep.ləˈkeɪ.ʃən læɡ/ | độ trễ sao chép | "We alarm on replication lag above a few seconds." |
| point-in-time restore | /rɪˈstɔːr/ | khôi phục về một thời điểm | "Point-in-time restore creates a new instance." |
| parameter group | /pəˈræm.ə.t̬ɚ ɡruːp/ | bộ cấu hình engine | "Static parameters need a reboot to apply." |
| partition key | /pɑːrˈtɪʃ.ən kiː/ | khoá chia dữ liệu | "A low-cardinality partition key creates a hot partition." |
| throttling | /ˈθrɑː.t̬əl.ɪŋ/ | bị chặn vì vượt hạn mức | "Throttling with spare capacity usually means a hot key." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
