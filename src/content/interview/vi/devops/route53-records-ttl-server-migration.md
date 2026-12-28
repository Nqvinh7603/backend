---
status: hidden
title: "Chuyển app sang server mới với downtime gần như bằng 0: bản ghi Route 53 (A, CNAME, alias) và TTL cần làm gì?"
level: senior
access: pro_only
order: 1380
subtopic: aws-ops
tags: [aws, route53, dns, migration]
posts: []
related: [aws-ec2-resize-instance-safely, vps-docker-compose-blue-green-rollback, blue-green-vs-canary-deployment]
quiz:
  question: "Bản ghi A có TTL 86400 (1 ngày). Tối nay chuyển server. Bước nào phải làm từ hôm trước?"
  options:
    - "Hạ TTL xuống 60 giây ít nhất 1 ngày trước khi đổi IP"
    - "Xoá bản ghi A rồi tạo lại để resolver quên IP cũ ngay"
    - "Đổi sang bản ghi CNAME vì CNAME không bị cache"
    - "Tắt server cũ sớm để người dùng buộc phải hỏi lại DNS"
  answer: 0
  why: "Resolver giữ IP cũ tới hết TTL cũ, nên phải hạ TTL trước ít nhất bằng TTL cũ. CNAME cũng bị cache; tắt server cũ sớm chỉ gây lỗi."
  wrong:
    - "Resolver đã cache thì vẫn giữ IP cũ tới hết TTL; xoá bản ghi chỉ tạo thêm khoảng trống không resolve được."
    - "CNAME cũng có TTL và bị cache y như bản ghi A."
    - "Resolver không biết server đã tắt nên vẫn trả IP cũ tới hết TTL; người dùng chỉ gặp lỗi."
---

## Trả lời ngắn

Resolver giữ câu trả lời DNS trong TTL giây. Hạ TTL xuống 60 trước một TTL cũ, chạy cả hai server, đổi bản ghi, chờ server cũ hết traffic rồi mới tắt.

| Bản ghi | Trỏ tới | Ghi chú |
|---|---|---|
| A / AAAA | IPv4 / IPv6 | EC2 có Elastic IP |
| CNAME | một tên khác | không dùng cho domain gốc |
| Alias (riêng AWS) | ALB, CloudFront, S3 | dùng được ở domain gốc, không tính phí truy vấn |

**3 ý phải nói:**

1. Hạ TTL trước, đủ lâu.
2. Hai server cùng chạy.
3. Server cũ hết request mới tắt.

## 1. Hạ TTL trước khi đổi bản ghi

Với TTL 86400, resolver hỏi `api.example.com` lúc 21:59 sẽ nhớ IP cũ tới 21:59 hôm sau. Đổi bản ghi lúc 22:00 thì người dùng qua đó vẫn vào server cũ gần trọn ngày. Vì vậy hạ TTL từ hôm trước:

1. T−1 ngày: đổi TTL từ 86400 xuống 60.
2. T−1 giờ: server mới chạy, thử bằng `curl --resolve api.example.com:443:<IP mới> https://api.example.com/actuator/health`.
3. T: đổi bản ghi A sang IP mới.
4. T+30 phút: log server cũ hết request thì tắt, nâng TTL lên 3600.

Trong lúc chuyển, hai server ghi chung một DB. Dời DB là migration riêng.

## 2. Kiểm tra DNS bằng `dig`

```bash
dig +short api.example.com              # IP đang trả về
dig api.example.com @8.8.8.8            # hỏi resolver của Google, xem TTL còn lại
dig api.example.com @ns-123.awsdns-15.com   # hỏi thẳng name server của Route 53
```

Route 53 trả IP mới mà `8.8.8.8` còn trả IP cũ thì chờ cache hết hạn.

## 3. Chuyển dần traffic bằng weighted routing

Weighted routing trỏ 10% sang server mới, lỗi không tăng thì nâng dần. Nếu còn đổi server nhiều lần, đặt load balancer phía trước để chỉ phải đổi target.

## Câu hỏi nối tiếp

- **Hạ TTL xong có hiệu lực ngay không?** Không, resolver đã cache vẫn giữ tới hết TTL cũ.
- **Java có tự cache DNS không?** Có, theo `networkaddress.cache.ttl`, JDK mặc định 30 giây. Client nào đặt dài hơn, hoặc giữ kết nối keep-alive, sẽ còn gọi IP cũ.
- **Bẫy:** Đổi bản ghi xong tắt luôn server cũ thì ai còn cache IP cũ sẽ gặp lỗi, dù `dig` trên máy bạn đã ra IP mới.
