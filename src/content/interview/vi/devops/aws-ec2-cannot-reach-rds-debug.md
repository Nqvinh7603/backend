---
title: "App trên EC2 không kết nối được RDS thì kiểm tra theo thứ tự nào?"
level: senior
access: max
order: 1360
subtopic: aws
tags: [aws, rds, vpc, troubleshooting]
related: [aws-vpc-subnet-security-group, aws-rds-multi-az-vs-read-replica]
quiz:
  question: "Từ EC2, `nc -zv <rds-endpoint> 5432` bị treo rồi timeout. Điều gì khả dĩ nhất?"
  options:
    - "Sai password của user database"
    - "Bảng chưa được tạo trong schema"
    - "Hết connection trong pool của app"
    - "Security group của RDS chưa cho inbound 5432 từ EC2 (hoặc thiếu route)"
  answer: 3
  why: "Timeout nghĩa là gói tin không tới hoặc bị chặn lặng lẽ: security group, NACL hoặc route. Sai password, thiếu bảng hay hết pool chỉ xảy ra sau khi kết nối TCP đã thành công."
  wrong:
    - "Sai password thì TCP vẫn nối được và `nc` báo thành công. Lỗi chỉ hiện ở bước đăng nhập."
    - "Thiếu bảng là lỗi SQL sau khi đã đăng nhập. `nc` chỉ thử mở kết nối TCP."
    - "`nc` không đi qua pool của app, nó mở thẳng một kết nối TCP tới RDS."
---

## Trả lời ngắn

Đi từ ngoài vào trong: DNS, route, security group, rồi mới tới database. Timeout: mạng chặn. Refused: port đó không ai nghe. Auth failed: đã tới DB.

```mermaid
flowchart LR
  D["DNS"] --> R["Route"] --> S["Security group / NACL"] --> P["Port DB"] --> A["Auth"]
```

**3 ý phải nói:**

1. Timeout thì nghi security group, NACL, route.
2. Refused thì nghi sai port, DB chưa chạy.
3. Mỗi bước kiểm bằng một lệnh.

## 1. DNS và vị trí mạng

- `nslookup <endpoint>`: có ra IP private không?
- App và RDS cùng VPC chưa? Khác VPC cần peering hoặc Transit Gateway, kèm route ở cả hai phía.

## 2. Security group và NACL

- Security group của RDS có inbound 5432 từ security group của EC2 chưa?
- NACL stateless: có chặn port 5432 hay port tạm của chiều về không?
- `nc -zv <endpoint> 5432` từ EC2 để biết mạng thông chưa. VPC Reachability Analyzer chỉ ra chỗ bị chặn.

## 3. Sau khi TCP thông

Kiểm username và password (secret vừa rotate?), SSL bắt buộc, `too many connections` do pool quá lớn so với `max_connections`, tên database đúng chưa.

## Câu hỏi nối tiếp

- **Từ laptop vào được mà từ app thì không?** Hai nguồn khác security group và subnet.
- **Mới chạy tốt, giờ timeout?** Ai đó sửa security group hay route; xem CloudTrail.
- **Bẫy:** mở security group của DB ra `0.0.0.0/0` để "test cho nhanh" rồi quên đóng.
