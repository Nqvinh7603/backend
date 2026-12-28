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

Đi từ ngoài vào trong: DNS, route, security group, rồi mới tới database. Timeout là bị mạng chặn, refused là không ai nghe port đó, auth failed là đã tới DB.

```mermaid
flowchart LR
  D["DNS"] --> R["Route"] --> S["Security group / NACL"] --> P["Port DB"] --> A["Auth"]
```

**3 ý phải nói:**

1. Timeout thì nghi security group, NACL, route.
2. Refused thì nghi sai port, DB chưa chạy.
3. Mỗi bước kiểm bằng một lệnh.

## 1. Phân biệt timeout, refused và auth failed

`Connect timed out` nghĩa là gói tin gửi đi mà không ai trả lời, nên chưa cần đụng tới password. `Connection refused` thì đã có máy trả lời, xem lại port và trạng thái RDS. Còn `password authentication failed` là mạng đã thông, xuống thẳng mục 4.

## 2. Kiểm tra DNS và route tới RDS

Trên EC2 chạy `nslookup <endpoint>`, nên ra một IP private. App và RDS khác VPC thì cần peering hoặc Transit Gateway, kèm route ở cả hai phía.

## 3. Kiểm tra security group của RDS và NACL

Chạy `nc -zv <endpoint> 5432` từ EC2. Lệnh treo thì mở security group của RDS, tìm dòng inbound 5432 có nguồn là security group của EC2.

Dòng đó có rồi thì xem NACL. NACL là stateless, nên ngoài port 5432 nó còn phải cho các port tạm của chiều về. Vẫn chưa ra thì VPC Reachability Analyzer chỉ được chỗ chặn.

## 4. Lỗi đăng nhập và cấu hình khi mạng đã thông

`nc` thông mà app vẫn lỗi thì kiểm tra:

- Username, password: secret có vừa rotate không?
- RDS bắt SSL mà app chưa bật.
- `too many connections`: tổng pool của các instance vượt `max_connections`.
- Tên database trong URL sai.

## Câu hỏi nối tiếp

- **Từ laptop vào được mà từ app thì không?** Hai nguồn khác security group và subnet, nên phải kiểm từ chính EC2.
- **Hôm qua chạy tốt, giờ timeout?** Thường là ai đó sửa security group hay route; xem CloudTrail.
- **Bẫy:** Mở security group của DB ra `0.0.0.0/0` để thử cho nhanh rồi quên đóng. RDS mà có IP public thì cả internet dò password được.
