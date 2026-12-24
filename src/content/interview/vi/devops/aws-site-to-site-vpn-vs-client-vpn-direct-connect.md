---
title: "Nối văn phòng với VPC: Site-to-Site VPN, Client VPN hay Direct Connect? VPN đã Up mà vẫn không ping được thì kiểm gì?"
level: mid
order: 1470
subtopic: aws-deep
access: pro
tags: [aws, vpn, network, hybrid]
related: [aws-subnet-cidr-sizing, ssm-session-manager-vs-ssh-bastion, aws-vpc-subnet-security-group]
quiz:
  question: "Tunnel Site-to-Site VPN báo UP, nhưng máy văn phòng không tới được EC2 private. Nghi gì trước?"
  options:
    - "EC2 thiếu public IP"
    - "Phải mua thêm Direct Connect"
    - "Route table của subnet thiếu đường về dải văn phòng, hoặc security group chưa cho dải đó"
    - "Tunnel chỉ chạy được một chiều"
  answer: 2
  why: "UP chỉ nói đường hầm đã nối. Gói tin vẫn cần route ở cả hai phía và security group cho phép dải IP văn phòng. Đi qua VPN dùng IP private nên không cần public IP."
  wrong:
    - "Qua VPN hai bên gọi nhau bằng IP private, nên EC2 không cần public IP."
    - "Direct Connect là đường truyền riêng thay cho VPN qua internet, không phải điều kiện để VPN chạy."
    - "Tunnel chạy được cả hai chiều. Gói trả lời không về được là do thiếu route hoặc security group chặn."
---

## Trả lời ngắn

**Site-to-Site VPN** nối cả mạng văn phòng với VPC. **Client VPN** nối từng laptop. **Direct Connect** là đường truyền riêng, không đi qua internet.

| | Nối gì | Đường đi | Mã hoá |
|---|---|---|---|
| Site-to-Site | mạng với mạng | internet | IPsec |
| Client VPN | laptop với VPC | internet | TLS |
| Direct Connect | mạng với AWS | cáp riêng | mặc định không |

**3 ý phải nói:**

1. Hai tunnel, cấu hình cả hai.
2. Route phải có ở hai phía.
3. Dải IP không được trùng.

## 1. Site-to-Site gồm những gì?

Như xây hầm nối hai toà nhà: mỗi đầu một cửa, và biển chỉ đường ở cả hai bên.

- **Customer gateway**: khai báo thiết bị phía văn phòng.
- **Virtual private gateway** (một VPC) hoặc **Transit Gateway** (nhiều VPC).
- Mỗi kết nối có **2 tunnel** để dự phòng; một tunnel thường tối đa 1,25 Gbps.
- Route tĩnh hoặc **BGP** (hai bên tự báo route cho nhau).

## 2. Tunnel Up mà không thông?

Kiểm lần lượt:

1. Route table của subnet: dải văn phòng trỏ tới gateway VPN chưa?
2. Phía văn phòng: có route về CIDR của VPC không?
3. Security group và NACL: cho dải IP văn phòng chưa? Ping cần mở ICMP.
4. Hai bên có trùng CIDR không?

## 3. Khi nào chọn Direct Connect?

Khi cần băng thông lớn và độ trễ ổn định, chờ được thời gian kéo đường. Cần mã hoá thì chạy VPN bên trên, hoặc dùng MACsec.

## Câu hỏi nối tiếp

- **Chỉ cần vào một EC2?** Dùng [Session Manager](https://steelreed.com/interview/devops/ssm-session-manager-vs-ssh-bastion/), không cần VPN.
- **Tunnel Down thì xem gì?** Pre-shared key, tham số IKE, firewall có cho UDP 500 và ESP (UDP 4500 nếu đi qua NAT).
- **Bẫy:** chỉ cấu hình một tunnel. AWS bảo trì tunnel đó là mất kết nối.
