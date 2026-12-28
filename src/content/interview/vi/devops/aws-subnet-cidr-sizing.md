---
title: "Chia CIDR cho VPC và subnet thế nào? Subnet /24 trên AWS dùng được bao nhiêu IP?"
level: junior
order: 1230
subtopic: aws
access: pro
tags: [aws, vpc, network, cidr]
related: [aws-vpc-subnet-security-group, aws-multi-az-high-availability, aws-site-to-site-vpn-vs-client-vpn-direct-connect]
quiz:
  question: "Một subnet `10.0.1.0/26` trên AWS gán được tối đa bao nhiêu IP cho EC2, ALB, RDS?"
  options:
    - "64"
    - "59"
    - "62"
    - "26"
  answer: 1
  why: "/26 còn 32 − 26 = 6 bit, tức 2^6 = 64 địa chỉ. AWS giữ 5 địa chỉ mỗi subnet (4 đầu, 1 cuối) nên còn 59. 62 là cách tính của mạng thường, chỉ trừ địa chỉ mạng và broadcast."
  wrong:
    - "64 là tổng số địa chỉ của /26, chưa trừ 5 địa chỉ AWS giữ lại trong mỗi subnet."
    - "Trừ 2 (địa chỉ mạng và broadcast) là cách tính của mạng thường. AWS giữ 5 địa chỉ mỗi subnet."
    - "26 là số bit cố định của prefix, không phải số IP. Số địa chỉ là 2^(32 − 26) = 64 rồi mới trừ."
---

## Trả lời ngắn

Số sau dấu `/` là số bit cố định. Số IP = 2^(32 − số đó), rồi trừ 5 IP AWS giữ trong mỗi subnet.

| CIDR | Tổng IP | Dùng được trên AWS |
|---|---|---|
| /28 (nhỏ nhất) | 16 | 11 |
| /26 | 64 | 59 |
| /24 | 256 | 251 |
| /20 | 4.096 | 4.091 |
| /16 (lớn nhất) | 65.536 | 65.531 |

**3 ý phải nói:**

1. 2^(32 − prefix), trừ 5.
2. Mỗi AZ có subnet riêng.
3. Không trùng dải với VPC khác hay văn phòng.

## 1. Vì sao subnet /24 chỉ có 251 IP

Bạn tạo `10.0.0.0/24`, chưa chạy máy nào mà console đã báo còn 251 địa chỉ. Còn 8 bit tự do nên có 256, trừ đi năm địa chỉ AWS giữ: `.0` là địa chỉ mạng, `.1` là router của VPC, `.2` dành cho DNS, `.3` để dành, `.255` là broadcast. AWS không hỗ trợ broadcast nhưng vẫn giữ.

## 2. Chia VPC /16 thành subnet cho hai AZ

App cần nhiều IP nhất nên nhận `/20`, còn ALB và RDS chỉ cần `/24`:

```text
VPC             10.0.0.0/16
public  AZ a    10.0.0.0/24     ALB, NAT gateway
public  AZ b    10.0.1.0/24
private AZ a    10.0.16.0/20    app: cần nhiều IP
private AZ b    10.0.32.0/20
DB      AZ a    10.0.48.0/24    RDS
DB      AZ b    10.0.49.0/24
```

`/20` nhảy 16 ở số thứ ba: 0, 16, 32, 48. Từ `10.0.50.0` trở đi còn trống, để dành cho AZ thứ ba. Không chắc dải kết thúc ở đâu thì hỏi Python:

```bash
python3 -c "import ipaddress as i; print(i.ip_network('10.0.16.0/20')[-1])"   # 10.0.31.255
```

## 3. Trùng CIDR với văn phòng hoặc VPC khác

Văn phòng cũng dùng `10.0.0.0/16` thì VPN không biết gói tin tới `10.0.1.5` phải đi bên nào. Hai VPC trùng CIDR thì AWS không cho tạo peering luôn.

Lỗi này khó sửa vì subnet tạo rồi không đổi CIDR được, phải dựng subnet mới và chuyển máy sang. VPC hết chỗ thì dễ hơn: gắn thêm CIDR phụ rồi tạo subnet trong đó.

## Câu hỏi nối tiếp

- **Ngoài EC2, thứ gì dùng IP?** ALB, RDS, NAT gateway, interface endpoint, mỗi task Fargate một IP.
- **Subnet hết IP thì thấy gì?** Tạo instance hay task mới báo lỗi thiếu địa chỉ; Auto Scaling không thêm máy được.
- **Bẫy:** Con số 254 cho `/24` là của mạng thường, chỉ trừ 2. Trên AWS trừ 5, còn 251.
