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

VPC là mạng riêng của bạn trên AWS, chia thành các subnet. Subnet có route ra **internet gateway** là public, không có là private.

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

## 1. Public và private subnet

- Public: route table có `0.0.0.0/0` trỏ tới internet gateway, instance có public IP.
- Private: không có route đó, không ai từ internet vào được.
- Mỗi subnet nằm trong đúng một AZ, nên cần subnet ở nhiều AZ.

## 2. NAT gateway

App trong private subnet cần gọi ra ngoài (cập nhật, API bên thứ ba). NAT gateway đặt ở public subnet, cho đi ra nhưng chặn đi vào. NAT tính tiền theo giờ và theo GB.

## 3. Security group và NACL

| | Security group | NACL |
|---|---|---|
| Gắn vào | instance (network interface) | subnet |
| Trạng thái | stateful: cho vào là tự cho về | stateless: phải mở cả hai chiều |
| Loại rule | chỉ allow | allow và deny, xét theo số thứ tự |

## Câu hỏi nối tiếp

- **DB chỉ cho app vào thế nào?** Rule inbound 5432 với nguồn là security group của app, không dùng dải IP.
- **Rule security group có thứ tự không?** Không, chỉ cần một rule khớp.
- **Bẫy:** mở `0.0.0.0/0` cho port 22 hoặc port DB. Cả internet quét được ngay.
