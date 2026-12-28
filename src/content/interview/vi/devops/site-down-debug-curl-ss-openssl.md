---
status: hidden
title: "Khách báo website không vào được: bạn gỡ từng lớp bằng curl -v, ss, traceroute và openssl thế nào?"
level: senior
access: pro
order: 1630
subtopic: net-debug
tags: [networking, troubleshooting, linux, nginx, incident]
posts: [go-loi-mang-dig-curl-ss-openssl]
related: [dns-resolution-debug-dig-hosts-ttl, tls-certificate-errors-chain-expiry, linux-server-troubleshooting-disk-cpu-port, aws-ec2-cannot-reach-rds-debug]
quiz:
  question: "`curl -v https://shop.example.com` dừng lâu ở `Trying 1.2.3.4:443...` (đúng IP server) rồi timeout. Trên server, `ss -ltnp` thấy Nginx nghe `0.0.0.0:443`. Nghi ngờ tiếp theo?"
  options:
    - "Chứng chỉ TLS đã hết hạn"
    - "App Spring Boot sau Nginx bị treo"
    - "Firewall hoặc security group đang chặn port 443"
    - "Bản ghi DNS trỏ sai tên miền"
  answer: 2
  why: "Timeout ở bước kết nối TCP: gói tin bị chặn trên đường, chưa tới Nginx dù Nginx đang nghe. Lỗi TLS hay app treo chỉ xảy ra sau khi kết nối thành công; DNS sai thì đã không ra IP đúng."
  wrong:
    - "Chứng chỉ chỉ được kiểm ở bước TLS, sau khi TCP đã nối. Ở đây kết nối còn chưa mở được."
    - "App treo thì TCP tới Nginx vẫn nối được và Nginx trả 502 hoặc 504, không kẹt ở `Trying`."
    - "DNS đã phân giải xong ra `1.2.3.4`. curl kẹt ở bước kết nối TCP, là bước sau DNS."
---

## Trả lời ngắn

Đi từ ngoài vào: DNS, TCP, TLS, HTTP, app, và dừng ở lớp đầu tiên hỏng. Timeout thường là bị chặn, refused là không ai nghe port, 502 là app sau proxy chết.

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: curl -v, nc -vz"]
  T -->|"timeout"| F["Firewall, security group"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, mã lỗi"]
  H -->|"502"| A["App: ss -ltnp, log"]
```

**3 ý phải nói:**

1. Mỗi lớp một lệnh.
2. Timeout khác refused khác 502.
3. Bỏ qua từng lớp để khoanh vùng.

## 1. Tìm lớp lỗi bằng `curl -v`

`curl -v` in từng bước theo thứ tự: phân giải tên miền, nối TCP, bắt tay TLS, rồi mới gửi HTTP. Nó dừng ở đâu thì lớp đó hỏng, các lớp trước đã qua.

| Thấy | Nghĩa là |
| --- | --- |
| `Could not resolve host` | DNS |
| treo ở `Trying ...` rồi timeout | firewall, SG, routing chặn |
| `Connection refused` | tới máy nhưng không process nào nghe port |
| lỗi SSL | chứng chỉ, chain, SNI |
| `502` / `504` | proxy sống; app chết / chậm |

Lỗi SSL thì xem tiếp bằng `openssl s_client -connect shop.example.com:443 -servername shop.example.com`, nó in ra chain và chứng chỉ.

## 2. Kiểm tra riêng từng lớp bằng `curl`, `nc`, `ss`

```bash
curl -v --resolve shop.example.com:443:1.2.3.4 https://shop.example.com/  # bỏ qua DNS
nc -vz 1.2.3.4 443                       # chỉ thử TCP
sudo ss -ltnp | grep -E ':443|:8080'     # ai đang nghe port
curl -s localhost:8080/actuator/health   # bỏ qua Nginx, gọi thẳng app
```

Lệnh cuối trả `UP` mà khách vẫn gặp 502 thì app sống, hãy xem cấu hình Nginx, ví dụ trỏ sai port. Nếu `ss` thấy Nginx nghe 443 mà từ ngoài `nc` timeout, xem firewall và security group. Chỉ khách của một nhà mạng bị thì chạy thêm `mtr` hoặc `traceroute` từ phía họ.

## 3. Thông báo cho khách trong lúc xử lý sự cố

Báo ngay là đã nhận, phần nào bị ảnh hưởng, mấy giờ cập nhật tiếp. Rollback hoặc mở lại rule để site sống trước, nguyên nhân gốc tìm sau. Xong việc thì thêm uptime check cho đúng lớp vừa hỏng.

## Câu hỏi nối tiếp

- **Chỉ một số người lỗi?** Nghi DNS cache, bản ghi AAAA (IPv6) hỏng, hoặc một nhà mạng.
- **Ping không trả lời là máy chết?** Chưa chắc, nhiều server chặn ICMP. Thử TCP bằng `nc`.
- **Bẫy:** Restart cả server ngay khi nghe báo lỗi. Trạng thái lúc hỏng mất theo, còn nếu lỗi ở DNS hay firewall thì restart xong vẫn y nguyên.
