---
title: "Mạng máy tính cho backend: DNS, TCP, TLS và cách debug kết nối"
description: "Sáng nào service cũng báo vài chục lỗi Connection reset rồi tự hết, còn job báo cáo thì treo 15 phút ở câu query đầu tiên. Lần theo hai lỗi đó để hiểu một lần gọi API đi qua DNS, TCP, TLS ra sao, và vì sao một kết nối để yên qua đêm lại hỏng."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [networking, tcp, dns, tls, load-balancer, debugging]
---

:::summary
Mở một kết nối HTTPS mới tốn ba vòng đi về trước khi có câu trả lời, nên ứng dụng nào cũng giữ kết nối lại để dùng tiếp. Phiền ở chỗ load balancer, NAT và firewall quên những kết nối nằm yên quá lâu mà không báo cho bạn. Đặt tuổi thọ của kết nối trong pool ngắn hơn thời gian đó, luôn có timeout, và học cách đọc tên lỗi để biết hỏng ở chặng nào.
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
Load balancer, NAT, firewall đều giữ trạng thái connection và **xoá** connection rảnh mà không báo trước. TCP keepalive của Linux 7200 giây mới dò, quá muộn.

- ALB 60 giây; NAT Gateway, NLB 350 giây
- NAT Gateway, NLB trả RST ở lần gửi sau: `Connection reset`
- Firewall vứt gói im lặng: TCP gửi lại, treo khoảng 15 phút
- Sửa: tuổi thọ pool ngắn hơn timeout, có `socketTimeout`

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

Tám giờ sáng, service gọi API nội bộ qua một ALB của AWS báo vài chục lỗi `Connection reset` trong hai phút, rồi tự hết. Cùng giờ đó, job báo cáo treo 15 phút ở câu query đầu tiên tới PostgreSQL rồi mới chịu báo lỗi. Chỉ buổi sáng mới bị, chạy lại thì được.

Hai lỗi này có chung một gốc: có kết nối nằm yên cả đêm.

## Trước câu trả lời đầu tiên đã mất ba vòng

Muốn biết vì sao người ta giữ kết nối qua đêm thì xem mở một cái mới tốn gì. Lệnh này đo từng chặng của một lần gọi HTTPS:

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} new=%{num_connects}\n' https://example.com/
# dns=0.0019 connect=0.0479 tls=0.1066 ttfb=0.1660 new=1   (mốc cộng dồn: lấy hiệu từng pha)
```

Các số cộng dồn, nên lấy hiệu của hai số cạnh nhau. Hỏi DNS gần như không mất gì vì đã có trong cache. Mở kết nối TCP mất 46 ms. Thoả thuận mã hoá TLS thêm 59 ms, rồi gửi request và chờ byte đầu tiên thêm 59 ms nữa. Mỗi chặng xấp xỉ một vòng đi về tới server, ở đây khoảng 48 ms. Tổng là 166 ms.

Gọi lần thứ hai trên cùng kết nối thì chỉ còn chặng cuối, đo được 52 ms. Vì vậy HTTP client và JDBC đều giữ sẵn một nhóm kết nối đang mở, gọi là connection pool.

```mermaid
flowchart LR
  D["DNS"] --> T["TCP: 1 RTT"] --> S["TLS 1.3: 1 RTT"] --> H["HTTP: 1 RTT"]
  H --> K["Keep-alive: lần sau chỉ còn 1 RTT"]
  K -.->|"rảnh lâu hơn idle timeout"| R["NAT/LB xoá: Connection reset"]
```

## Kết nối nằm yên thì bị quên

Giữa bạn và server còn có load balancer, NAT, firewall. Mỗi thiết bị nhớ các kết nối đi qua nó trong một cái bảng, và bảng có hạn nên kết nối nào im lâu quá thì bị xoá. ALB mặc định xoá sau 60 giây, NAT Gateway và NLB của AWS là 350 giây. Pool trong app thường không hay biết, vẫn tưởng kết nối đó dùng được.

Sáng ra, request đầu tiên trên mỗi kết nối cũ gửi vào chỗ không còn ai nhận. ALB, NAT Gateway và NLB trả lời bằng một gói RST, và Java báo `Connection reset`. Hết đám kết nối cũ thì cũng hết lỗi.

Cách sửa là để pool bỏ kết nối trước khi thiết bị kia quên nó. Đi qua ALB 60 giây thì cho HTTP client bỏ kết nối đã rảnh quá 50 giây. Thêm một lần thử lại cho những request gọi hai lần cũng không sao, như GET. Đừng làm vậy với lệnh tạo đơn hàng.

## Vì sao job kia treo tới 15 phút

Nhiều firewall không gửi RST. Nó chỉ lặng lẽ vứt gói tin đi. Job báo cáo mở một kết nối riêng từ hôm trước rồi giữ luôn, sáng ra gửi câu query và không có ai trả lời. Hệ điều hành tưởng mất gói nên gửi lại, giãn dần ra, và Linux chỉ bỏ cuộc sau khoảng 15 phút.

Mình sẽ cho job mượn kết nối từ HikariCP như phần còn lại của app, và đặt:

```properties
# HikariCP: tuổi thọ ngắn hơn idle timeout giữa đường (NAT Gateway, NLB: 350 s)
# 5 phút
spring.datasource.hikari.max-lifetime=300000
# thăm dò connection rảnh mỗi 30 s
spring.datasource.hikari.keepalive-time=30000
spring.datasource.hikari.connection-timeout=2000
# PostgreSQL: query treo không chờ tcp_retries2 (~15 phút)
spring.datasource.url=jdbc:postgresql://db:5432/app?socketTimeout=30
```

HikariCP kiểm tra kết nối trước khi đưa cho bạn, nên cái đã chết bị loại ngay từ đầu. `keepalive-time` chạm vào kết nối rảnh mỗi 30 giây để không thiết bị nào kịp quên. `socketTimeout` là chốt cuối: 30 giây không có gì trả về thì báo lỗi. Có báo cáo chạy lâu hơn thế thì cho nó một datasource riêng với số lớn hơn.

## Đọc tên lỗi trước khi đoán

`Connection refused` hiện ra gần như tức thì. Bạn đã tới được máy, nhưng không ai nghe ở cổng đó, thường là app chưa chạy hoặc sai cổng. `Connect timed out` thì ngược lại, gói tin đi rồi không có hồi âm, thường do firewall, security group hoặc sai IP. `Read timed out` là đã nối được, bên kia trả lời quá chậm.

Hai lỗi sau tương ứng với hai cái timeout bạn phải tự đặt. Connect timeout 1 tới 2 giây là đủ. Read timeout thì nhìn p99 của bên kia rồi cộng thêm một ít. Đừng để trống, vì nhiều client Java mặc định chờ mãi mãi. Khi vẫn không rõ ai cắt kết nối thì `tcpdump` cho thấy gói RST tới từ địa chỉ nào.

## Giữ quá lâu, hoặc không giữ gì

Database chuyển sang máy dự phòng bằng cách đổi DNS, mà service vẫn lỗi thêm vài phút. DNS chỉ được hỏi khi mở kết nối mới, và JVM còn nhớ câu trả lời thêm 30 giây. Những kết nối đang mở cứ bám máy cũ cho tới khi hết tuổi thọ, thêm một lý do để `max-lifetime` ngắn.

Không giữ kết nối thì cũng có giá. Mỗi request mở một cái mới thì bên gọi hết cổng, lỗi là `Cannot assign requested address`. Mỗi kết nối đóng xong còn chiếm cổng 60 giây ở trạng thái TIME_WAIT. Dùng chung một HTTP client cho cả app là hết, khỏi phải chỉnh kernel.

## Bài tập

### Bài 1: Bốn mươi lỗi lúc tám giờ

Service gọi API nội bộ qua ALB, sáng nào lúc 8:00 cũng có khoảng 40 lỗi `Connection reset` trong 2 phút đầu. Pool của HTTP client không đặt hạn cho kết nối rảnh. AI đề xuất tăng số lần thử lại lên 5. Bạn trả lời thế nào?

::::deep[Lời giải Bài 1]
Thử lại 5 lần có thể vẫn trúng 5 kết nối chết liên tiếp, vì cả pool đều nằm yên từ đêm. Nó cũng nguy hiểm với POST: bạn không biết request trước đã được xử lý hay chưa.

ALB bỏ kết nối rảnh sau 60 giây còn pool thì giữ mãi. Cho pool bỏ kết nối đã rảnh quá 50 giây, và thử lại đúng một lần trên kết nối mới, chỉ với request gọi lại được an toàn.

Muốn chắc thì xem lỗi có rơi đúng vào request đầu tiên của mỗi kết nối không, và `tcpdump` có thấy RST tới từ địa chỉ của ALB không.
::::

### Bài 2: Lỗi sau khi đổi security group

Vừa đổi security group xong, service báo `Connect timed out` khi nối tới database. Vì sao lại là timeout mà không phải refused, và bạn kiểm theo thứ tự nào?

::::deep[Lời giải Bài 2]
Security group vứt gói tin đi mà không trả lời gì, nên bên gọi chỉ biết chờ. Muốn có refused thì gói tin phải tới được máy, rồi máy đó trả lời là không ai nghe cổng này.

Xem `dig` tên database có ra đúng IP không. Rồi chạy `nc -vz -w 2 db-host 5432` ngay từ máy chạy app, vì chạy từ laptop thì đi đường khác. Vẫn treo thì mở rule inbound của database, xem có cho security group của app vào cổng 5432 không.
::::

Phần chọn số cho pool có ở [Connection pool và HikariCP](https://steelreed.com/posts/connection-pool-hikaricp/).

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
