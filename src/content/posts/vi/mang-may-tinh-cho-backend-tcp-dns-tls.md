---
title: "Mạng máy tính cho backend: DNS, TCP, TLS và cách debug kết nối"
description: "Một lần gọi API đi qua DNS, TCP, TLS 1.3 và keep-alive ra sao, những điều TCP phải biết, connect và read timeout, load balancer L4/L7, NAT, MTU, mTLS, và bộ công cụ dig, curl, ss, tcpdump, openssl."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [networking, tcp, dns, tls, load-balancer, debugging]
---

:::summary
```mermaid
flowchart LR
  D["DNS"] --> T["TCP: 1 RTT"] --> S["TLS 1.3: 1 RTT"] --> H["HTTP: 1 RTT"]
  H --> K["Keep-alive: lần sau chỉ còn 1 RTT"]
  K -.->|"rảnh lâu hơn idle timeout"| R["NAT/LB xoá: Connection reset"]
```

- HTTPS mới tốn DNS + 3 RTT (TCP, TLS 1.3, request): ~166 ms; dùng lại connection ~52 ms.
- JVM cache DNS 30 giây; connection đang mở không bao giờ hỏi lại DNS.
- Refused: không ai nghe port. Connect timeout: SYN vào hư không. Reset: ai đó huỷ connection.
- TIME_WAIT chỉ làm cạn port ở bên gọi nhiều connection ngắn; sửa bằng keep-alive, không bằng kernel.
- LB, NAT, firewall lặng lẽ xoá connection rảnh; đặt tuổi thọ pool ngắn hơn idle timeout.

**Đọc tiếp nếu:** service của bạn báo `Connection reset` lác đác mỗi sáng, hoặc query treo 15 phút sau một đêm rảnh.
:::

::::sheet
### Một lần gọi API
Trước byte đầu tiên của request, client phải tìm IP (**DNS**), mở kết nối (**TCP**) và thoả thuận mã hoá (**TLS**). Mỗi bước tốn khoảng một vòng đi về (RTT).

```mermaid
sequenceDiagram
  participant C as Client
  participant D as DNS
  participant S as Server
  C->>D: api.example.com?
  D-->>C: IP, TTL
  C->>S: TCP SYN, SYN-ACK, ACK (1 RTT)
  C->>S: TLS 1.3 ClientHello (1 RTT)
  C->>S: GET /orders (1 RTT)
```

### Dùng lại connection
Keep-alive bỏ được DNS, TCP và TLS, nên HTTP client và JDBC đều dùng **connection pool**. Đo thật với RTT ~48 ms:

| Lần gọi | Tổng |
| --- | --- |
| Connection mới, DNS đã cache | 166 ms |
| Connection mới, DNS chưa cache | 217 ms |
| Request thứ hai, cùng connection | 52 ms |

### TCP: những điều phải biết
TCP là đường ống tin cậy giữa hai `IP:port`. Vài chi tiết nhỏ gây phần lớn sự cố ở backend.

- **Ephemeral port** 32768–60999: nhiều connection ngắn thì cạn
- **TIME_WAIT** 60 giây ở bên đóng trước
- **Nagle** + delayed ACK: trễ hàng chục ms, bật `TCP_NODELAY`
- **Backlog** đầy: Linux bỏ SYN, client connect timeout

### Đọc đúng tên lỗi
Mỗi lỗi mạng chỉ ra một tầng. **Connect timeout** đặt 1–2 giây; **read timeout** đặt theo p99 của bên kia.

| Java báo | Nghĩa là |
| --- | --- |
| `Connection refused` | Tới được máy, không ai nghe port |
| `Connect timed out` | SYN vào hư không: firewall DROP, IP sai |
| `Read timed out` | Connection ổn, bên kia chậm |
| `Connection reset` | Bên kia hoặc thiết bị giữa đường gửi RST |

### Idle timeout giữa đường
Load balancer, NAT, firewall đều giữ trạng thái connection và **lặng lẽ xoá** connection rảnh. NAT Gateway, NLB: 350 giây; TCP keepalive Linux: 7200 giây, quá muộn.

```mermaid
flowchart TD
  P["Pool JDBC, connection rảnh 10 phút"] --> N["NAT xoá dòng sau 350 giây"]
  N --> Q["Query tiếp theo: không ai trả lời"]
  Q --> H["TCP gửi lại, treo khoảng 15 phút"]
  H --> F["Sửa: maxLifetime ngắn hơn timeout"]
```

### Bộ công cụ debug
Đi từ dưới lên: tên ra IP chưa, mở TCP và TLS mất bao lâu, socket ở trạng thái nào, vẫn chưa rõ thì xem gói thật.

- `dig +noall +answer host`: IP và TTL
- `curl -w '...time_connect...'`: chậm ở pha nào
- `openssl s_client -servername host`: certificate, TLS
- `ss -tan`, `tcpdump`: trạng thái socket, ai gửi RST

### Ghi nhớ
- JVM cache DNS 30 giây; connection đang mở không hỏi lại DNS.
- L4 cân bằng theo connection, L7 theo request.
- HTTP/2 thường một connection mỗi host; L4 LB không chia được.
- Certificate hết hạn là sự cố mTLS phổ biến nhất.
### Điểm phỏng vấn
- Connect khác read timeout? → Connect: mở TCP; read: chờ giữa hai lần nhận dữ liệu.
- TIME_WAIT là vấn đề khi nào? → Client mở nhiều connection ngắn, không keep-alive.
- DB failover mà service lỗi vài phút? → Pool giữ connection tới IP cũ; cần `maxLifetime`.
### Lỗi thường gặp
- Không đặt connect timeout: Linux thử lại SYN khoảng 2 phút.
- Pool giữ connection rảnh lâu hơn keep-alive timeout của server: reset sau khoảng rảnh.
- Chỉnh `tcp_tw_reuse` thay vì dùng chung client và keep-alive.
::::

## 1. Vấn đề

Sáng nào service cũng báo vài chục lỗi `Connection reset` khi gọi API nội bộ qua ALB, rồi tự hết. Cùng lúc, job báo cáo đầu ngày treo 15 phút trên query đầu tiên tới PostgreSQL.

## 2. Ý chính

Gọi API như gửi hàng: tra địa chỉ (**DNS**), qua cổng (**TCP**), trình giấy tờ (**TLS**), rồi chở hàng (**HTTP**). Mỗi bước tốn khoảng một **RTT**. Với RTT 48 ms: connection mới ~166 ms, dùng lại (**keep-alive**) ~52 ms. Vì thế cần **connection pool**.

Hai hệ quả:

- **DNS chỉ được hỏi khi mở connection mới.** JVM còn cache kết quả 30 giây (`networkaddress.cache.ttl` trong `java.security`). DB failover bằng đổi CNAME thì pool vẫn giữ IP cũ tới khi connection hết `maxLifetime`.
- **Thiết bị giữa đường quên connection rảnh.** AWS NAT và NLB xoá sau 350 giây, ALB 60 giây; TCP keepalive Linux chờ 7200 giây. Lần dùng sau bị reset hoặc treo.

### 2.1 Tên lỗi nói gì?

| Java báo | Nghĩa là | Thường do |
| --- | --- | --- |
| `Connection refused` (vài ms) | tới được máy, không ai nghe port | app chưa chạy, sai port |
| `Connect timed out` | SYN đi vào hư không | firewall/security group DROP, IP sai, backlog đầy |
| `Read timed out` | đã kết nối, bên kia không trả lời kịp | upstream chậm hoặc treo |
| `Connection reset` | bên kia (hoặc LB) gửi RST | connection cũ trong pool, server crash |
| `read()` trả `-1`, rồi `Broken pipe` | bên kia đóng lịch sự (FIN) | server đóng keep-alive rảnh |

**Connect timeout** đặt 1–2 giây; **read timeout** theo p99 của bên kia.

### 2.2 TIME_WAIT và load balancer

| Chủ đề | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Chỉnh kernel (`tcp_tw_reuse`) | đã dùng keep-alive mà vẫn thiếu port | thay cho keep-alive, pool |
| LB **L4** (NLB, kube-proxy) | TCP thuần, cân bằng theo **connection** | gRPC, HTTP/2: connection sống lâu bám một backend |
| LB **L7** (ALB, Nginx, Envoy) | cân bằng theo **request**, định tuyến theo URL | cần TLS passthrough |

**TIME_WAIT**: bên đóng trước giữ socket 60 giây. Mỗi request một connection tới cùng đích là cạn port: `Cannot assign requested address`.

## 3. Cấu hình mẫu

```properties
# HikariCP: tuổi thọ ngắn hơn mọi idle timeout giữa đường (ALB 60 s, NAT 350 s)
spring.datasource.hikari.max-lifetime=300000      # 5 phút
spring.datasource.hikari.keepalive-time=30000     # thăm dò connection rảnh mỗi 30 s
spring.datasource.hikari.connection-timeout=2000
# PostgreSQL: query treo không chờ tcp_retries2 (~15 phút)
spring.datasource.url=jdbc:postgresql://db:5432/app?socketTimeout=30
```

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} new=%{num_connects}\n' https://example.com/
# dns=0.0019 connect=0.0479 tls=0.1066 ttfb=0.1660 new=1   (mốc cộng dồn: lấy hiệu từng pha)
```

HTTP client: cấu hình evict connection rảnh **trước** keep-alive timeout của server, và retry một lần cho request idempotent.

::::deep[Bộ công cụ debug và vài chi tiết TCP]
| Câu hỏi | Lệnh |
| --- | --- |
| Tên ra IP nào, TTL | `dig +noall +answer api.example.com` |
| Chậm ở pha nào | `curl -w` như trên, `curl -v --trace-time` |
| Certificate, TLS, ALPN | `openssl s_client -connect host:443 -servername host -alpn h2` |
| Socket ở trạng thái gì | `ss -tan state time-wait \| wc -l`, `ss -tnp dst :5432` |
| Ai gửi RST, SYN có ra không | `tcpdump -i any -nn 'port 5432 and (tcp[tcpflags] & (tcp-syn\|tcp-rst) != 0)'` |

- **Backlog**: accept queue đầy (app hết worker, GC dài) thì Linux bỏ SYN, client connect timeout. Xem `ss -lnt` cột `Recv-Q`.
- **Nagle + delayed ACK**: ghi header và body thành hai lần nhỏ có thể chậm thêm ~40 ms mỗi request; `setTcpNoDelay(true)`.
- **MTU**: firewall chặn ICMP "fragmentation needed" thì request nhỏ chạy, response lớn treo. Thử `ping -M do -s 1472 host`.
- **Kubernetes `ndots:5`**: tên ít dấu chấm được ghép với từng search domain, một lần gọi ra ngoài thành 4–5 lookup; dùng tên có dấu chấm cuối.
- **mTLS**: certificate hết hạn là sự cố phổ biến nhất; tự động xoay vòng và cảnh báo trước vài tuần.
::::

## 4. Làm việc với AI

**Giao cho AI:** đọc output `tcpdump`/`curl -v`, viết cấu hình pool và timeout, script đo latency theo pha.

**Tự kiểm:**

- [ ] Mọi client có connect timeout và read timeout.
- [ ] `maxLifetime` của pool ngắn hơn idle timeout của LB/NAT; có keepalive.
- [ ] HTTP client là bean dùng chung, không tạo mới mỗi request.
- [ ] Không "sửa" cạn port bằng chỉnh kernel khi app chưa dùng keep-alive.

## 5. Bài tập

### Bài 1: Đọc sự cố reset buổi sáng

Service gọi API nội bộ qua ALB, mỗi sáng 8:00 có ~40 lỗi `Connection reset` trong 2 phút đầu, sau đó bình thường. Pool HTTP client giữ connection rảnh tối đa 5 phút. AI đề xuất "tăng retry lên 5 lần". Chẩn đoán và sửa.

::::deep[Lời giải Bài 1]
- **Chẩn đoán:** ALB đóng connection rảnh sau 60 giây, nhưng pool giữ tới 5 phút. Sau đêm rảnh, request đầu trên mỗi connection gặp connection ALB đã quên. Lỗi chỉ ở request đầu mỗi connection; `tcpdump` thấy RST từ phía LB.
- Retry 5 lần che lỗi, và nguy hiểm với POST.
- **Sửa:** evict connection rảnh sau ~50 giây (ngắn hơn 60), retry một lần cho request idempotent khi lỗi là reset trên connection đã dùng lại.
::::

### Bài 2: Connect timeout sau khi đổi security group

Sau khi đổi security group, service báo `Connect timed out` tới DB (không phải `Connection refused`). Vì sao là timeout, và kiểm theo thứ tự nào?

::::deep[Lời giải Bài 2]
- Security group **drop** gói chứ không trả RST, nên client thấy timeout. Refused nghĩa là tới được máy mà không ai nghe port.
- Kiểm: `dig` tên DB ra đúng IP chưa; `nc -vz -w 2 db-host 5432` từ chính máy app; `tcpdump` thấy SYN đi mà không có SYN-ACK; xem rule inbound của DB có cho security group của app ở port 5432 không.
::::

## Tóm tắt

- HTTPS mới tốn 3 RTT sau DNS; keep-alive cắt khoảng 2/3.
- DNS chỉ được hỏi khi mở connection mới; JVM cache 30 giây.
- Refused, connect timeout, read timeout, reset: mỗi lỗi chỉ một tầng.
- TIME_WAIT sửa bằng keep-alive và pool trước khi chỉnh kernel.
- Tuổi thọ pool ngắn hơn idle timeout của LB/NAT; luôn có socket timeout.

Đọc thêm: [Connection pool và HikariCP](/posts/connection-pool-hikaricp).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| round trip time (RTT) | /raʊnd trɪp taɪm/ | thời gian một vòng đi về | "A fresh HTTPS call costs about three round trips before the first byte." |
| ephemeral port | /ɪˈfem.ər.əl pɔːrt/ | port tạm phía client | "We ran out of ephemeral ports because every request opened a new connection." |
| connection reset | /kəˈnek.ʃən ˌriːˈset/ | kết nối bị huỷ bằng RST | "The reset came from the load balancer, not from our service." |
| black-holed | /ˈblæk.hoʊld/ | gói bị nuốt, không phản hồi | "Our SYNs were black-holed by the security group, so we saw connect timeouts." |
| idle timeout | /ˈaɪ.dəl ˈtaɪm.aʊt/ | thời gian rảnh tối đa | "The NAT gateway's idle timeout is shorter than our pool's max lifetime." |
| TLS termination | /ˌtiː.elˈes ˌtɝː.mɪˈneɪ.ʃən/ | giải mã TLS tại một điểm | "We terminate TLS at the ingress and use mTLS inside the mesh." |
| head-of-line blocking | /hed əv laɪn ˈblɑː.kɪŋ/ | nghẽn đầu hàng | "HTTP/2 still suffers TCP-level head-of-line blocking on lossy networks." |
| path MTU discovery | /pæθ ˌem.tiːˈjuː dɪˈskʌv.ər.i/ | dò kích thước gói tối đa | "Blocking ICMP broke path MTU discovery, so large responses hung." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
