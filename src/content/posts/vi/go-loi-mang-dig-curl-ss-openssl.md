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

Chín giờ sáng thứ Hai, khách nhắn "web không vào được". CPU của server 5%, log app không có lỗi. 40 phút sau mới có người xem DNS: bản ghi vừa bị đổi về IP của server cũ, nên chưa request nào tới được app. Hãy kiểm tra theo đúng thứ tự request đi, chặng trước hỏng thì chặng sau chưa chạy:

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: ss, curl -v"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, mã lỗi"]
  H --> A["App: log, journalctl"]
```

## Kiểm tra DNS của tên miền bằng dig

**So IP mà `dig` trả về với IP thật của server trước tiên, sự cố ở đầu bài lộ ra ngay ở bước này.**

```bash
dig +short api.example.com              # 203.0.113.10 -> có đúng IP server không?
dig api.example.com @8.8.8.8 | grep -A1 'ANSWER SECTION'   # cột thứ 2 là TTL còn lại
getent hosts api.example.com            # kết quả resolver của hệ điều hành, gồm cả /etc/hosts (dig bỏ qua file này)
```

| Thấy gì | Nguyên nhân có thể |
| --- | --- |
| Vừa sửa DNS mà vẫn ra IP cũ | Bản cũ còn trong cache, TTL là số giây còn lại |
| `dig` ra IP mới, app gọi IP cũ | `/etc/hosts` đang ghi đè, vì app đi qua hệ điều hành. Hoặc app giữ kết nối mở từ trước, phải làm mới connection pool |

## Kiểm tra cổng bằng ss và đọc câu lỗi của curl

**`ss` cho biết cổng có ai nghe không, còn từ ngoài có vào được không thì phải chạy `curl` ở máy khác.**

```bash
sudo ss -ltnp | grep ':443'             # LISTEN 0.0.0.0:443 users:(("nginx",...))
sudo ss -ltnp | grep ':8080'            # 127.0.0.1:8080 -> chỉ nhận từ chính máy
```

App Spring Boot nằm sau Nginx chỉ nghe ở `127.0.0.1` là đúng. Nginx mà cũng vậy thì bên ngoài không ai vào được.

Lệnh chạy trên server không đi qua firewall hay security group, nên hãy chạy thêm `curl` từ máy của bạn:

| curl báo | Đang kẹt ở đâu |
| --- | --- |
| `Could not resolve host` | DNS |
| `Connection refused`, `Could not connect to server` (hiện ra ngay) | TCP: tới được máy nhưng không có tiến trình nghe cổng đó |
| `Connection timed out` (treo một lúc) | TCP: gói tin bị chặn, hoặc sai IP |
| `SSL certificate problem` | TLS: chứng chỉ có lỗi, request chưa tới app |
| HTTP 502, 504 | HTTP: đã tới Nginx, app không chạy hoặc trả lời chậm |

## Kiểm tra chứng chỉ TLS bằng openssl s_client

**Trình duyệt vào được mà curl và app Java báo lỗi thì thường là server gửi thiếu chứng chỉ trung gian.**

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -ext subjectAltName   # notAfter=..., DNS:api.example.com
```

- Hết hạn (`notAfter` đã qua) hoặc sai tên (không có trong danh sách `DNS:`): trình duyệt cũng báo lỗi.
- Thiếu chứng chỉ trung gian: `openssl s_client` không lọc output báo `Verify return code: 21 (unable to verify the first certificate)`. Trong Nginx, đổi `cert.pem` thành `fullchain.pem` rồi reload.

Chứng chỉ trung gian nối chứng chỉ của server với CA gốc. Trình duyệt thường tự tìm được phần thiếu, curl và JVM thì không.

## Thử server mới bằng curl --resolve trước khi đổi DNS

**`--resolve` cho bạn thử server mới bằng đúng tên miền thật, thấy 200 rồi hãy đổi DNS.**

```bash
curl -v https://api.example.com/health  # * Connected to ... port 443; < HTTP/1.1 200
curl -v --resolve api.example.com:443:203.0.113.20 https://api.example.com/health
                                        # thử server mới trước khi đổi DNS
```

Chứng chỉ vẫn được kiểm như thật. `curl -v` đi qua cả bốn chặng, quen rồi thì gõ nó đầu tiên.

- Container thường không có các lệnh này: chạy một container `nicolaka/netshoot` chung network.
- Log app đã có stack trace: đọc nó trước, không cần kiểm tra từ DNS.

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
