---
title: "AWS VPC: subnet public và private, route table, NAT gateway và security group"
description: "Mạng trên AWS cho backend dev: VPC và CIDR, subnet public và private, route table, internet gateway, NAT gateway, security group (stateful) so với network ACL (stateless), bố cục 3 tầng trên 2 AZ, bastion hay Session Manager, và VPC endpoint."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, vpc, networking, security-group, subnet]
---

"App không nối được database trên AWS" thường là chuyện mạng: sai subnet, thiếu route, hoặc security group chưa mở. Bài này giúp bạn vẽ được bố cục mạng 3 tầng và giải thích từng mảnh ghép. Nền IP, TCP, DNS đã có ở bài [mạng máy tính cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

:::summary
- **VPC** là mạng riêng trong một region, có dải IP dạng CIDR (`10.0.0.0/16`); **subnet** là một phần dải đó, nằm trong đúng một AZ.
- Subnet là **public** khi route table có đường `0.0.0.0/0` tới **internet gateway**; không có thì là private.
- Máy ở private subnet ra Internet qua **NAT gateway** (chỉ chiều đi ra).
- **Security group** gắn vào từng máy, stateful, chỉ có allow; **network ACL** gắn vào subnet, stateless, có cả deny.
- Bố cục chuẩn: load balancer ở public subnet, app và database ở private subnet, trên ít nhất 2 AZ.
- Bẫy số 1: mở port 22 hay port database cho `0.0.0.0/0`.

**Hình dung:** VPC là khu chung cư có tường rào, subnet là từng toà, internet gateway là cổng chính; security group là khoá cửa từng căn, network ACL là bảo vệ ở sảnh mỗi toà.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  U["Người dùng"] --> IGW["Internet gateway"]
  subgraph VPC["VPC 10.0.0.0/16"]
    subgraph PUB["Public subnet (AZ a, AZ b)"]
      ALB["Load balancer"]
      NAT["NAT gateway"]
    end
    subgraph APP["Private subnet app (AZ a, AZ b)"]
      S["Spring Boot"]
    end
    subgraph DB["Private subnet data (AZ a, AZ b)"]
      R[("RDS")]
    end
  end
  IGW --> ALB
  ALB -->|"8080"| S
  S -->|"5432"| R
  S -.->|"gọi API ngoài"| NAT
  NAT -.-> IGW
```

::::sheet
### VPC, CIDR và subnet
**VPC** là mạng riêng trong một region. **CIDR** `10.0.0.0/16` nghĩa là 16 bit đầu cố định, còn 65.536 địa chỉ. **Subnet** là một lát của dải đó, nằm trong một AZ.

- AZ (Availability Zone): cụm data center độc lập
- `/24` có 256 địa chỉ, AWS giữ lại 5
- Mỗi tầng một subnet ở mỗi AZ
- CIDR các VPC cần nối nhau không được trùng

### Public và private subnet
Khác nhau ở **route table**: public có đường `0.0.0.0/0` tới **internet gateway**; private đi ra qua **NAT gateway** và không ai từ ngoài gọi vào được.

```mermaid
flowchart TD
  I["Internet"] <--> G["Internet gateway"]
  G <--> P["Public subnet: ALB, NAT"]
  P --> A["Private subnet: app"]
  A --> D["Private subnet: database"]
  A -.->|"đi ra"| P
```

### Security group và network ACL
**Security group** là tường lửa của từng máy; **network ACL** là tường lửa của cả subnet. Hầu hết việc hằng ngày chỉ cần security group.

| | Security group | Network ACL |
| --- | --- | --- |
| Gắn vào | Từng máy (ENI) | Cả subnet |
| Trạng thái | Stateful: tự cho gói trả lời | Stateless: mở cả hai chiều |
| Luật | Chỉ allow | Allow và deny, theo số thứ tự |

### Chuỗi security group ba tầng
Mỗi tầng chỉ nhận từ tầng ngay trước: nguồn của luật là **security group** của tầng đó, không phải dải IP.

```text
sg-alb : 443  từ 0.0.0.0/0
sg-app : 8080 từ sg-alb
sg-db  : 5432 từ sg-app
```

### Vào máy private và gọi dịch vụ AWS
Không mở SSH ra Internet. **Session Manager** mở shell qua IAM; **VPC endpoint** cho gọi S3, SQS mà không qua NAT.

- Bastion: máy trung gian ở public subnet, phải tự vá
- Session Manager: không port vào, có log
- Gateway endpoint: S3 và DynamoDB
- Interface endpoint: phần lớn dịch vụ còn lại

### Ghi nhớ
- Public hay private là do route table quyết định.
- NAT gateway chỉ cho đi ra, không cho gọi vào.
- Security group stateful, network ACL stateless.
- App và database luôn ở private subnet, trên 2 AZ.
### Điểm phỏng vấn
- Public khác private subnet? → Có route tới internet gateway hay không.
- Security group khác network ACL? → Stateful theo máy, khác stateless theo subnet.
- Private subnet tải thư viện thế nào? → Qua NAT gateway ở public subnet.
### Lỗi thường gặp
- Mở port 22 hoặc 5432 cho `0.0.0.0/0`.
- Đặt RDS ở public subnet cho dễ nối từ máy dev.
- Chỉ một NAT gateway: AZ đó chết, các AZ khác mất đường ra.
::::

## 1. VPC, CIDR và subnet

**Ý chính:** VPC (Virtual Private Cloud) là mạng ảo tách biệt trong một region, bạn tự chọn dải IP. Subnet chia dải đó thành các phần, mỗi phần nằm trong đúng một AZ.

- **CIDR**: `10.0.0.0/16` nghĩa là 16 bit đầu cố định: 65.536 địa chỉ. VPC nhận khối từ `/16` tới `/28`.
- **AZ** (Availability Zone): cụm data center độc lập về điện và mạng trong region. Một AZ hỏng thì AZ khác vẫn chạy, nên mỗi tầng cần subnet ở ít nhất 2 AZ.
- **Subnet**: `10.0.1.0/24` có 256 địa chỉ; AWS giữ lại 5, còn 251.
- Chọn dải IP không trùng VPC khác hay mạng công ty: hai mạng trùng dải không nối được với nhau.

## 2. Public và private subnet: route table, internet gateway, NAT gateway

**Ý chính:** "public" hay "private" là kết quả của route table: có đường `0.0.0.0/0` tới internet gateway là public, không có là private.

**Route table** là bảng chỉ đường: gói tin tới dải nào thì chuyển cho ai. Mỗi subnet gắn với một route table, luôn có sẵn route `local` cho lưu lượng trong VPC.

| Route table của | Đích | Chuyển tới |
| --- | --- | --- |
| Public subnet | `10.0.0.0/16` | local |
| | `0.0.0.0/0` | internet gateway |
| Private subnet | `10.0.0.0/16` | local |
| | `0.0.0.0/0` | NAT gateway |

- **Internet gateway**: cổng hai chiều giữa VPC và Internet. Máy muốn nhận kết nối từ ngoài cần ở public subnet **và** có IP public.
- **NAT gateway**: đặt ở public subnet, cho máy private đi ra (tải thư viện, gọi API thanh toán); bên ngoài không mở kết nối vào được. Trả tiền theo giờ và theo GB đi qua.

:::tradeoff[Một NAT gateway hay mỗi AZ một cái]{level=senior}
- **Một NAT gateway**: rẻ hơn. Đổi lại AZ chứa nó hỏng thì mọi private subnet mất đường ra, và lưu lượng từ AZ khác tốn thêm phí giữa các AZ.
- **Mỗi AZ một cái**: mỗi AZ tự đứng được. Đổi lại tiền giờ chạy nhân theo số AZ.
- Production thường mỗi AZ một cái; dev dùng một cái.
:::

:::pitfall[App ở private subnet treo khi gọi ra ngoài]{level=mid}
Private subnet thiếu route `0.0.0.0/0` tới NAT gateway thì gói tin đi ra bị bỏ, không có lỗi trả về: app treo tới khi hết timeout. Triệu chứng: task ECS không kéo được image, gọi S3 hay API bên thứ ba bị `connect timed out`.
:::

## 3. Security group và network ACL

**Ý chính:** security group là tường lửa của từng máy, nhớ trạng thái kết nối, chỉ có luật cho phép. Network ACL là tường lửa của subnet, không nhớ trạng thái, có cả luật cấm. Dùng security group là chính.

| | Security group | Network ACL |
| --- | --- | --- |
| Gắn vào | Card mạng (ENI) của EC2, RDS, load balancer | Subnet |
| Trạng thái | **Stateful**: request được vào thì response tự được ra | **Stateless**: phải mở cả chiều về (port tạm 1024–65535) |
| Loại luật | Chỉ allow, gộp mọi luật | Allow và deny, khớp luật số nhỏ nhất là dừng |
| Mặc định | Chặn inbound, cho outbound | ACL mặc định cho tất cả |

Nguồn của một luật có thể là **security group khác**. "`sg-db` nhận port 5432 từ `sg-app`" đúng với mọi máy app, kể cả máy mới do auto scaling tạo, không cần biết IP.

:::pitfall[Mở port 22 hoặc port database cho 0.0.0.0/0]{level=junior}
`0.0.0.0/0` là cả Internet: port 22, 3306, 5432, 6379 mở như vậy sẽ bị bot dò mật khẩu rất nhanh. Database không cần IP public: đặt ở private subnet, nguồn là security group của app. Cần vào máy thì dùng Session Manager (phần 5).
:::

Security group chặn bằng cách **bỏ gói tin**, nên bên gọi thấy *connection timeout*, không phải *connection refused*. Với Spring Boot, [HikariCP](/posts/connection-pool-hikaricp) báo không lấy được connection sau `connectionTimeout`; "refused" nghĩa là tới được máy nhưng không process nào nghe port đó.

## 4. Bố cục 3 tầng trên 2 AZ

**Ý chính:** load balancer ở public subnet, app và database ở hai tầng private subnet riêng; mỗi tầng có subnet ở 2 AZ. Chỉ load balancer lộ ra Internet.

| Tầng | Subnet (AZ a / AZ b) | Security group nhận từ |
| --- | --- | --- |
| Load balancer | public `10.0.0.0/24`, `10.0.1.0/24` | `0.0.0.0/0` port 443 |
| Spring Boot | private `10.0.10.0/24`, `10.0.11.0/24` | `sg-alb` port 8080 |
| RDS | private `10.0.20.0/24`, `10.0.21.0/24` | `sg-app` port 5432 |

App nối database bằng tên DNS của RDS, trả về IP private trong VPC:

```yaml
spring:
  datasource:
    url: jdbc:postgresql://orders.abc123.ap-southeast-1.rds.amazonaws.com:5432/orders
```

Load balancer và auto scaling ở bài [EC2, load balancer và auto scaling](/posts/aws-ec2-load-balancer-auto-scaling); Multi-AZ của database ở bài [RDS, Aurora và DynamoDB](/posts/aws-rds-aurora-va-dynamodb).

## 5. Vào máy private và gọi dịch vụ AWS: bastion, Session Manager, VPC endpoint

**Ý chính:** không mở SSH ra Internet. Session Manager mở shell qua IAM, không cần port vào; VPC endpoint cho app gọi dịch vụ AWS mà không qua Internet.

- **Bastion host**: một EC2 nhỏ ở public subnet, chỉ nhận SSH từ IP công ty, rồi từ đó vào máy private. Phải tự vá, tự quản SSH key.
- **Session Manager**: agent trên máy tự mở kết nối **đi ra** tới AWS. Không cần port 22 hay SSH key; ai được vào do [IAM](/posts/aws-iam-user-role-policy) quyết định, mọi phiên có log. Máy cần role có quyền SSM và đường ra tới dịch vụ SSM.

**VPC endpoint** là đường riêng từ VPC tới dịch vụ AWS, không qua NAT. *Gateway endpoint* (chỉ S3 và DynamoDB) là một dòng trong route table, không tính phí riêng. *Interface endpoint* (SQS, ECR, Secrets Manager...) là một card mạng có IP private trong subnet, tính phí theo giờ và theo GB.

## Bài tập

**Đề.** Thiết kế mạng cho service `orders` (Spring Boot trên EC2, PostgreSQL trên RDS, có gọi API thanh toán bên ngoài và đọc ghi S3) trong VPC `10.20.0.0/16`, chịu được một AZ hỏng. Liệt kê subnet, route table và luật security group.

::::deep[Lời giải: subnet, route table và security group]
**Subnet** (6 cái, 2 AZ):

| Subnet | CIDR | AZ | Chứa |
| --- | --- | --- | --- |
| public-a / public-b | `10.20.0.0/24`, `10.20.1.0/24` | a, b | ALB, NAT gateway |
| app-a / app-b | `10.20.10.0/24`, `10.20.11.0/24` | a, b | EC2 chạy Spring Boot |
| data-a / data-b | `10.20.20.0/24`, `10.20.21.0/24` | a, b | RDS (primary và standby) |

**Route table:**

- `rt-public` (2 subnet public): `10.20.0.0/16` → local, `0.0.0.0/0` → internet gateway.
- `rt-app-a`, `rt-app-b`: local, `0.0.0.0/0` → NAT gateway của cùng AZ, thêm gateway endpoint cho S3.
- `rt-data`: chỉ có local. Database không cần ra Internet.

**Security group:**

| Group | Inbound | Nguồn |
| --- | --- | --- |
| `sg-alb` | 443 | `0.0.0.0/0` |
| `sg-app` | 8080 | `sg-alb` |
| `sg-db` | 5432 | `sg-app` |

Outbound của `sg-app` có thể siết còn 5432 tới `sg-db` và 443 ra ngoài. Không có luật SSH nào: vào máy bằng Session Manager.

Giải thích khi phỏng vấn:

- Mỗi tầng 2 subnet ở 2 AZ nên một AZ hỏng vẫn còn nửa kia; mỗi AZ có NAT riêng nên đường ra không phụ thuộc AZ còn lại.
- Lưu lượng S3 đi qua gateway endpoint, không qua NAT, nên không tốn phí xử lý dữ liệu của NAT.
- Nguồn của security group là group khác, nên auto scaling thêm máy không phải sửa luật.
- Dải `/24` cho 251 địa chỉ mỗi subnet và còn nhiều khoảng trống trong `/16` để thêm tầng sau.

Thiết kế này chưa được dựng trên tài khoản AWS thật.
::::

## Ghi nhớ

- Giải thích được VPC, CIDR, subnet và vì sao mỗi tầng cần subnet ở 2 AZ.
- Nói được điều gì làm subnet thành public, NAT gateway khác internet gateway ở đâu.
- So sánh được security group với network ACL.
- Vẽ được bố cục 3 tầng và chuỗi security group ALB → app → database.
- Biết vì sao security group chặn thì thấy timeout, không phải refused.

## Câu hỏi phỏng vấn

### Junior

:::interview[Public subnet và private subnet khác nhau thế nào?]{level=junior}
**Public subnet có route `0.0.0.0/0` tới internet gateway; private subnet không có, nên bên ngoài không gọi thẳng vào được.**

Khác biệt nằm ở route table, không phải ở một cờ trên subnet. Máy ở public subnet còn cần IP public mới nhận được kết nối từ Internet. Load balancer và NAT gateway ở public subnet; app và database ở private subnet.
:::

:::interview[Security group và network ACL khác nhau thế nào?]{level=junior}
**Security group gắn vào từng máy, stateful, chỉ có luật allow; network ACL gắn vào subnet, stateless, có cả allow và deny, xét theo số thứ tự.**

Stateful nghĩa là đã cho request vào thì response tự được ra. Với network ACL phải mở cả chiều về trên dải port tạm. Thực tế dùng security group là chính; network ACL để chặn rõ ràng một dải IP ở mức subnet.
:::

### Mid

:::interview[Máy trong private subnet ra Internet bằng cách nào?]{level=mid}
**Qua NAT gateway đặt ở public subnet: route table của private subnet trỏ `0.0.0.0/0` tới NAT gateway.**

NAT gateway đổi IP nguồn thành IP public của nó rồi đi ra qua internet gateway. Chỉ chiều đi ra: bên ngoài không tự mở kết nối vào được. Gọi dịch vụ AWS như S3 thì có thể dùng VPC endpoint để không qua NAT.
:::

:::interview[Vì sao phải trải subnet trên nhiều AZ?]{level=mid}
**Vì một subnet nằm trong đúng một AZ; muốn hệ thống sống khi một AZ hỏng thì mỗi tầng phải có subnet và máy ở ít nhất hai AZ.**

Load balancer chia tải sang AZ còn lại, auto scaling tạo máy thay thế ở đó, RDS Multi-AZ chuyển sang standby. Các thành phần gắn với một AZ như NAT gateway cũng cần nhân đôi.
:::

:::interview[Spring Boot trên EC2 không nối được RDS, lỗi connection timeout. Bạn kiểm tra gì?]{level=mid}
**Timeout nghĩa là gói tin bị bỏ dọc đường, nên kiểm tra mạng trước: security group, rồi route và network ACL.**

- Security group của RDS có cho port 5432 từ security group của app không.
- App và RDS có cùng VPC không; khác VPC thì cần peering và route.
- Network ACL của hai subnet có chặn chiều về không.
- Tên DNS của RDS trả về IP private hay public.
- Nếu lỗi là *refused* hoặc sai mật khẩu thì mạng đã thông, vấn đề ở port hoặc credential.
:::

### Senior

:::interview[Bạn thiết kế mạng cho hệ thống web 3 tầng trên AWS thế nào?]{level=senior}
**Một VPC, ba tầng subnet trên ít nhất 2 AZ: public cho load balancer và NAT, private cho app, private riêng cho database; security group nối chuỗi theo từng tầng.**

- Chỉ load balancer có IP public; app và database không.
- `sg-db` chỉ nhận từ `sg-app`, `sg-app` chỉ nhận từ `sg-alb`.
- Mỗi AZ một NAT gateway cho production; gateway endpoint cho S3.
- Vào máy bằng Session Manager, không mở SSH.
- Chọn CIDR không trùng mạng khác để sau còn nối được.
:::

:::interview[Hoá đơn NAT gateway tăng vọt. Nguyên nhân thường gặp và cách giảm?]{level=senior}
**NAT gateway tính tiền theo GB đi qua, nên thủ phạm thường là lưu lượng lớn tới dịch vụ AWS đang đi vòng qua NAT.**

- Đọc ghi S3, kéo image từ ECR, đẩy log: chuyển sang VPC endpoint (gateway endpoint cho S3 không tính phí riêng).
- Lưu lượng từ AZ này qua NAT ở AZ khác: tốn thêm phí giữa các AZ; đặt NAT theo từng AZ.
- Tìm nguồn bằng VPC Flow Logs trước khi sửa, đừng đoán.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| subnet | /ˈsʌb.net/ | mạng con | "Each tier has a subnet in two Availability Zones." |
| route table | /ruːt ˈteɪ.bəl/ | bảng định tuyến | "A subnet is public because its route table points to an internet gateway." |
| NAT gateway | /næt ˈɡeɪt.weɪ/ | cổng dịch địa chỉ | "Private instances reach the Internet through a NAT gateway." |
| stateful | /ˈsteɪt.fəl/ | có nhớ trạng thái | "Security groups are stateful, so return traffic is allowed automatically." |
| inbound rule | /ˈɪn.baʊnd ruːl/ | luật chiều vào | "The database's inbound rule only allows the app's security group." |
| bastion host | /ˈbæs.tʃən hoʊst/ | máy trung gian | "We replaced the bastion host with Session Manager." |
| ephemeral port | /ɪˈfem.ɚ.əl pɔːrt/ | port tạm | "With a network ACL you must open the ephemeral ports for replies." |
| VPC endpoint | /ˌviː.piːˈsiː ˈend.pɔɪnt/ | đường riêng tới dịch vụ AWS | "S3 traffic goes through a gateway endpoint instead of the NAT." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
