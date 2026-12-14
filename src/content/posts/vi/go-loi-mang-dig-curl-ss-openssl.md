---
status: hidden
title: "Bộ công cụ gỡ lỗi mạng cho DevOps: dig, curl, ss, openssl"
description: "Khi khách báo \"web không vào được\", đi từng lớp DNS, TCP, TLS, HTTP rồi tới app bằng bốn lệnh dig, ss, openssl và curl: mỗi lớp hỏi một câu, đọc kết quả thế nào và lỗi thường gặp ở đâu."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [linux, networking, dns, tls, troubleshooting]
---

:::summary
```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: ss, curl -v"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, mã lỗi"]
  H --> A["App: log, journalctl"]
```

- Gỡ lỗi mạng theo **lớp**: DNS → TCP → TLS → HTTP → app; lớp dưới hỏng thì lớp trên không cần xem.
- **`dig +short`** trả lời "tên miền đang trỏ về IP nào"; so với IP server thật.
- **`ss -ltnp`** trên server trả lời "có ai đang nghe port này không, nghe ở địa chỉ nào".
- **`openssl s_client`** xem chứng chỉ: hết hạn, sai tên miền, thiếu chain trung gian.
- **`curl -v`** cho thấy cả bốn lớp trong một lệnh; `--resolve` thử thẳng một IP mà không cần sửa DNS.

**Đọc tiếp nếu:** bạn hay bắt đầu gỡ lỗi bằng cách đọc log app, trong khi request còn chưa tới được app.
:::

## 1. Vấn đề

Thứ hai 9 giờ, khách nhắn "web không vào được". Server CPU 5%, log app không có lỗi nào. Mất 40 phút mới thấy bản ghi DNS vừa bị đổi sang IP của server cũ.

## 2. Ý chính

Request đi như một lá thư: tra địa chỉ (DNS), tới đúng nhà (TCP), mở khoá cửa (TLS), đưa thư (HTTP), rồi người trong nhà mới đọc (app). Gỡ lỗi là đi **từ dưới lên**, mỗi lớp một câu hỏi có/không.

| Lớp | Câu hỏi | Lệnh | Lỗi hay gặp |
| --- | --- | --- | --- |
| DNS | Tên trỏ về đâu? | `dig +short`, `dig @8.8.8.8` | IP cũ, TTL (thời gian cache) chưa hết, `/etc/hosts` ghi đè |
| TCP | Port có mở không? | `ss -ltnp`, `curl -v` | app nghe `127.0.0.1`, firewall/security group chặn |
| TLS | Chứng chỉ đúng không? | `openssl s_client` | hết hạn, sai tên, thiếu chain |
| HTTP | Proxy trả gì? | `curl -v` | 502 (app chết), 504 (app chậm) |
| App | App nói gì? | `journalctl -u`, `docker logs` | exception, hết connection DB |

### 2.1 Đọc lỗi của curl thế nào?

- `Could not resolve host`: lỗi **DNS**.
- `Connection refused`: tới được máy nhưng **không ai nghe** port đó.
- `Connection timed out`: gói tin bị **chặn hoặc lạc** (firewall, security group, sai IP).
- `SSL certificate problem`: lỗi **TLS**; app còn chưa nhận request.

### 2.2 Khi nào dùng bộ này?

| Dùng khi | Không dùng khi |
| --- | --- |
| "Không vào được", lỗi SSL, timeout | đã có lỗi 500 kèm stack trace trong log app |
| vừa đổi DNS, đổi server, gia hạn chứng chỉ | lỗi chỉ ở một tính năng, các trang khác vẫn chạy |
| chỉ một số người dùng bị lỗi (cache DNS, mạng riêng) | cần đo hiệu năng: dùng k6, không phải curl |

### 2.3 Chỗ nào hay bị lừa?

- **Trình duyệt mở được, `curl` và Java báo lỗi**: server chỉ gửi chứng chỉ của mình, thiếu chứng chỉ trung gian. Trình duyệt tự tải hoặc đã cache bản thiếu; `curl` và JVM thì không. `openssl s_client` in `Verify return code: 21 (unable to verify the first certificate)`. Sửa: dùng `fullchain.pem`, không dùng `cert.pem`.
- **`dig` ra IP mới mà app vẫn gọi IP cũ**: `dig` hỏi thẳng DNS; app đi qua `/etc/hosts`, cache cục bộ, hoặc connection pool mở từ trước khi đổi. Kiểm bằng `getent hosts`, rồi làm mới pool.
- **Trên server chạy được, từ ngoài bị timeout**: lệnh chạy trên server không đi qua firewall hay security group. Thử lại từ đúng chỗ người dùng đứng.

## 3. Bốn lệnh theo thứ tự

```bash
dig +short api.example.com              # 203.0.113.10 -> có đúng IP server không?
getent hosts api.example.com            # kết quả resolver của hệ điều hành, gồm cả /etc/hosts (dig bỏ qua file này)
dig api.example.com @8.8.8.8 | grep -A1 'ANSWER SECTION'   # cột thứ 2 là TTL còn lại
sudo ss -ltnp | grep ':443'             # LISTEN 0.0.0.0:443 users:(("nginx",...))
sudo ss -ltnp | grep ':8080'            # 127.0.0.1:8080 -> chỉ nhận từ chính máy
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -ext subjectAltName   # notAfter=..., DNS:api.example.com
curl -v https://api.example.com/health  # * Connected to ... port 443; < HTTP/1.1 200
curl -v --resolve api.example.com:443:203.0.113.20 https://api.example.com/health
                                        # thử server mới trước khi đổi DNS
```

Nền tảng khác: trên Windows có `nslookup` và `Test-NetConnection -Port 443`; trong container thiếu lệnh thì chạy một container `nicolaka/netshoot` cùng network.

## 4. Làm việc với AI

**Giao cho AI:** đọc output dài của `curl -v` hoặc `openssl s_client` và chỉ ra lớp hỏng.

**Tự kiểm:**

- [ ] Đã so IP từ `dig` với IP public thật của server.
- [ ] `ss -ltnp` cho thấy port nghe đúng địa chỉ (`0.0.0.0` hay `127.0.0.1`) như thiết kế.
- [ ] `notAfter` của chứng chỉ còn trên 14 ngày, `subject` hoặc SAN có đúng tên miền.
- [ ] Thử lại từ ngoài server (máy mình), không chỉ `curl localhost` trên server.

## 5. Bài tập

### Bài 1: Đọc sự cố

Sau khi chuyển app sang server mới, bạn chạy trên server mới `curl -v http://localhost:8080/health` ra 200. Từ máy bạn, `curl -v https://api.example.com` báo `Connection timed out`. `dig +short api.example.com` ra đúng IP server mới. AI bảo: "app lỗi, restart app". Bạn làm gì?

::::deep[Lời giải Bài 1]
- DNS đúng, app trả 200 tại chỗ: app không lỗi, restart không giúp gì.
- **Timed out** (không phải refused) nghĩa là gói tin bị chặn trước khi tới máy: kiểm **security group** (AWS) hoặc `ufw status` có mở 443 chưa.
- Mở rồi mà vẫn lỗi: `ss -ltnp | grep :443` xem Nginx đã chạy và nghe `0.0.0.0:443` chưa; nếu không ai nghe thì lỗi sẽ là `refused`.
- Sửa xong, thử lại từ ngoài bằng `curl -v`, rồi mới báo khách.
::::

## Tóm tắt

- Đi từ dưới lên: DNS → TCP → TLS → HTTP → app.
- `dig` cho IP và TTL; `ss -ltnp` cho biết ai nghe port nào.
- `refused` là không ai nghe; `timed out` là bị chặn.
- `openssl s_client ... | openssl x509 -noout -dates` cho ngày hết hạn chứng chỉ.
- `curl --resolve` thử server mới mà không đụng DNS.

Đọc thêm: [Mạng máy tính cho backend: DNS, TCP, TLS và cách debug kết nối](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| resolve | /rɪˈzɑːlv/ | phân giải tên miền ra IP | "First I check what the domain resolves to with dig." |
| connection refused | /kəˈnek.ʃən rɪˈfjuːzd/ | không ai nghe port | "Connection refused means nothing is listening on that port." |
| timeout | /ˈtaɪm.aʊt/ | hết thời gian chờ | "A timeout usually points to a firewall or security group." |
| certificate chain | /sɚˈtɪf.ɪ.kət tʃeɪn/ | chuỗi chứng chỉ tới CA gốc | "The server was missing the intermediate certificate in the chain." |
| layer | /ˈleɪ.ɚ/ | lớp | "I debug layer by layer, from DNS up to the app." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
