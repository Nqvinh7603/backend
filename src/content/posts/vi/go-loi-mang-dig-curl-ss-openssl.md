---
status: hidden
title: "Bộ công cụ gỡ lỗi mạng cho DevOps: dig, curl, ss, openssl"
description: "Khách báo \"web không vào được\", server rảnh, log app sạch, và mất 40 phút mới ra là DNS trỏ nhầm server cũ. Đi lần lượt từ tên miền tới app bằng bốn lệnh dig, ss, openssl và curl, kèm cách đọc câu lỗi để biết dừng ở đâu."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [linux, networking, dns, tls, troubleshooting]
---

:::summary
Khi có người báo không vào được web, request thường còn chưa tới app nên log app không giúp gì. Đi theo đúng đường của nó: tên miền trỏ về đâu, cổng có ai nghe không, chứng chỉ có ổn không, rồi mới tới HTTP và app. Mỗi chặng có một lệnh, và câu lỗi của curl cho biết bạn đang kẹt ở chặng nào.
:::

Chín giờ sáng thứ Hai, khách nhắn "web không vào được". CPU của server 5%, log app không có dòng lỗi nào. Bạn đọc lại log lần nữa, restart app cho chắc, hỏi khách thử lại, vẫn không được. 40 phút sau mới có người nghĩ tới việc xem DNS: bản ghi vừa bị đổi về IP của server cũ.

Log app sạch vì chưa có request nào tới được app. Request phải đi qua DNS, TCP, TLS và HTTP rồi mới tới app. Hãy kiểm tra theo đúng thứ tự đó, vì chặng trước hỏng thì chặng sau chưa chạy:

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: ss, curl -v"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, mã lỗi"]
  H --> A["App: log, journalctl"]
```

## Kiểm tra DNS của tên miền bằng dig

```bash
dig +short api.example.com              # 203.0.113.10 -> có đúng IP server không?
dig api.example.com @8.8.8.8 | grep -A1 'ANSWER SECTION'   # cột thứ 2 là TTL còn lại
getent hosts api.example.com            # kết quả resolver của hệ điều hành, gồm cả /etc/hosts (dig bỏ qua file này)
```

So từng số của IP ở dòng đầu với IP thật của server. Sự cố ở đầu bài sẽ được tìm ra ngay ở bước này. Vừa sửa DNS xong mà vẫn ra IP cũ thì xem TTL, đó là số giây bản cũ còn nằm trong cache.

Có khi `dig` đã ra IP mới mà app vẫn gọi IP cũ. `dig` hỏi thẳng DNS, còn app đi qua hệ điều hành, nơi `/etc/hosts` có thể đang ghi đè. App cũng có thể đang giữ những kết nối mở từ trước lúc đổi, khi đó phải làm mới connection pool.

## Kiểm tra cổng bằng ss và đọc câu lỗi của curl

```bash
sudo ss -ltnp | grep ':443'             # LISTEN 0.0.0.0:443 users:(("nginx",...))
sudo ss -ltnp | grep ':8080'            # 127.0.0.1:8080 -> chỉ nhận từ chính máy
```

Hai lệnh này chạy trên server. Lệnh dưới kiểm app Spring Boot nằm sau Nginx, app này chỉ nghe ở `127.0.0.1` là đúng. Nếu Nginx mà cũng chỉ nghe ở `127.0.0.1` thì bên ngoài không ai vào được.

Cổng đã có tiến trình nghe thì từ ngoài vẫn có thể chưa vào được, vì lệnh chạy trên server không đi qua firewall hay security group. Hãy chạy thêm `curl` từ máy của bạn và đọc câu lỗi:

| curl báo | Đang kẹt ở đâu |
| --- | --- |
| `Could not resolve host` | DNS |
| `Connection refused`, `Could not connect to server` (hiện ra ngay) | TCP: tới được máy nhưng không có tiến trình nào nghe cổng đó |
| `Connection timed out` (treo một lúc) | TCP: gói tin bị chặn, hoặc sai IP |
| `SSL certificate problem` | TLS: chứng chỉ có lỗi, request chưa tới app |
| HTTP 502, 504 | HTTP: đã tới Nginx, nhưng app không chạy hoặc trả lời chậm |

Curl bản mới viết "Could not connect to server" ở dòng cuối, muốn thấy chữ "Connection refused" thì thêm `-v`.

## Kiểm tra chứng chỉ TLS bằng openssl s_client

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -ext subjectAltName   # notAfter=..., DNS:api.example.com
```

Xem `notAfter` đã qua chưa và tên miền có nằm trong danh sách `DNS:` không. Hết hạn hay sai tên thì trình duyệt cũng báo lỗi nên dễ biết.

Khó hơn là lúc trình duyệt vào bình thường mà curl và app Java của đối tác thì không. Server chỉ gửi chứng chỉ của mình, thiếu chứng chỉ trung gian nối nó với CA gốc. Trình duyệt thường tự tìm được phần thiếu, curl và JVM thì không. Chạy `openssl s_client` mà không lọc output sẽ thấy `Verify return code: 21 (unable to verify the first certificate)`. Trong cấu hình Nginx, đổi `cert.pem` thành `fullchain.pem` rồi reload Nginx là hết lỗi.

## Thử server mới bằng curl --resolve trước khi đổi DNS

```bash
curl -v https://api.example.com/health  # * Connected to ... port 443; < HTTP/1.1 200
curl -v --resolve api.example.com:443:203.0.113.20 https://api.example.com/health
                                        # thử server mới trước khi đổi DNS
```

`curl -v` đi qua cả bốn chặng trong một lệnh, nên khi đã quen bạn có thể gõ nó đầu tiên rồi mới tách ra xem kỹ chặng hỏng. `--resolve` bảo curl dùng IP bạn chỉ định cho tên miền này, chứng chỉ vẫn được kiểm như thật. Trước khi chuyển server, chạy dòng đó, thấy 200 rồi hãy đổi DNS.

Trong container thường không có mấy lệnh này. Chạy một container `nicolaka/netshoot` chung network với nó là có đủ các lệnh trên. Còn khi log app đã có stack trace thì đọc stack trace trước, không cần kiểm tra từ DNS.

## Bài tập

### Bài 1: curl báo Connection timed out sau khi chuyển server

Bạn vừa chuyển app sang server mới. Trên server mới, `curl -v http://localhost:8080/health` ra 200. Từ máy bạn, `curl -v https://api.example.com` báo `Connection timed out`. `dig +short api.example.com` ra đúng IP server mới. AI bảo app lỗi, restart đi. Bạn làm gì?

::::deep[Lời giải Bài 1]
DNS đúng, app trả 200 ngay tại chỗ, vậy restart không giúp gì.

Báo timed out, không phải refused, nghĩa là gói tin bị chặn trên đường. Xem security group (nếu là AWS) và `ufw status` đã mở 443 chưa. Server mới rất hay quên bước này.

Mở rồi mà câu lỗi đổi thành refused thì đã tới được máy, nhưng chưa có tiến trình nào nghe cổng 443. Chạy `ss -ltnp | grep ':443'` xem Nginx đã lên chưa.

Sửa xong thì thử lại từ máy bạn, đừng thử trên server, rồi mới báo khách.
::::

Muốn hiểu vì sao có những câu lỗi đó thì đọc [Mạng máy tính cho backend](https://steelreed.com/posts/mang-may-tinh-cho-backend-tcp-dns-tls/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| resolve | /rɪˈzɑːlv/ | phân giải tên miền ra IP | "First I check what the domain resolves to with dig." |
| connection refused | /kəˈnek.ʃən rɪˈfjuːzd/ | không ai nghe port | "Connection refused means nothing is listening on that port." |
| timeout | /ˈtaɪm.aʊt/ | hết thời gian chờ | "A timeout usually points to a firewall or security group." |
| certificate chain | /sɚˈtɪf.ɪ.kət tʃeɪn/ | chuỗi chứng chỉ tới CA gốc | "The server was missing the intermediate certificate in the chain." |
| layer | /ˈleɪ.ɚ/ | lớp | "I debug layer by layer, from DNS up to the app." |
