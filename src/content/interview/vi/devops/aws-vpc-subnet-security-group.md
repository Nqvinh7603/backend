---
title: "VPC là gì? Public subnet và private subnet khác nhau thế nào, security group khác NACL ra sao?"
level: junior
access: free
order: 1220
subtopic: aws
tags: [aws, vpc, network]
related: [docker-network-drivers-dns]
quiz:
  question: "Bạn cần cho EC2 trong private subnet gọi API bên ngoài internet nhưng không cho ai từ ngoài vào. Làm gì?"
  options:
    - "Gán public IP cho instance và mở security group cho mọi nguồn"
    - "Chuyển instance sang public subnet cho tiện"
    - "Route `0.0.0.0/0` của private subnet qua NAT gateway đặt ở public subnet"
    - "Thêm rule deny vào NACL của subnet"
  answer: 2
  why: "NAT gateway cho kết nối đi ra internet, còn kết nối từ ngoài đi vào thì không tạo được. Public IP hay public subnet làm instance bị lộ, NACL deny không giúp instance ra được internet."
  wrong:
    - "Mở security group cho mọi nguồn là mời bên ngoài vào, trái hẳn yêu cầu."
    - "Ở public subnet instance có đường vào thẳng từ internet, chỉ còn security group che."
    - "Deny chỉ chặn thêm. Instance vẫn không có đường nào ra internet."
---

## Trả lời ngắn

VPC là mạng riêng của bạn trên AWS, chia thành các subnet. Subnet có route ra internet gateway là public, không có là private.

```mermaid
flowchart TD
  N["Internet"] --> I["Internet gateway"]
  I --> A["ALB: public subnet"]
  A --> B["App: private subnet"]
  B --> D["RDS: private subnet"]
  B -.->|"đi ra"| T["NAT gateway: public subnet"]
  T --> I
```

**3 ý phải nói:**

1. ALB ở public, app và DB ở private.
2. Private ra internet qua NAT gateway.
3. Security group bảo vệ instance, NACL bảo vệ subnet.

## 1. Route table quyết định subnet public hay private

Lúc tạo subnet, AWS không hỏi bạn muốn public hay private. Thứ quyết định là route table: có dòng `0.0.0.0/0` trỏ tới internet gateway thì subnet đó public, không có thì là private.

Máy ở public subnet còn cần public IP mới nói chuyện được với internet. Máy ở private thì từ ngoài không có đường vào, nên app và RDS nằm ở đây. Mỗi subnet thuộc đúng một AZ, muốn chịu được một AZ hỏng thì tạo subnet ở ít nhất hai AZ.

## 2. Private subnet ra internet qua NAT gateway

App vẫn phải gọi API bên ngoài. Cho `0.0.0.0/0` của private subnet trỏ tới NAT gateway đặt ở public subnet: app mở kết nối ra được, còn bên ngoài không tự mở kết nối vào. NAT tính tiền theo giờ và theo GB.

## 3. Security group stateful, NACL stateless

NACL là stateless. Cho request vào port 443 rồi, bạn còn phải mở chiều ra cho gói trả lời. Security group thì stateful: cho vào là tự cho về.

Security group gắn vào từng network interface và chỉ có rule allow. NACL gắn vào cả subnet, có cả deny, xét theo số thứ tự. Hằng ngày nên dùng security group, để NACL mặc định; cần chặn hẳn một dải IP mới động tới NACL.

## Câu hỏi nối tiếp

- **DB chỉ cho app vào thế nào?** Rule inbound 5432 với nguồn là security group của app, không dùng dải IP.
- **Rule security group có thứ tự không?** Không, chỉ cần một rule khớp.
- **Bẫy:** Mở port 22 hay port DB cho `0.0.0.0/0` "tạm một lúc" là đủ để máy quét trên internet tìm ra.
