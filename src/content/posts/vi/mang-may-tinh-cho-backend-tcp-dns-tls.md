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
### Các bước DNS, TCP, TLS của một lần gọi API
Trước khi gửi request, client phải hỏi DNS, mở TCP và thoả thuận TLS. Mỗi bước tốn khoảng một vòng đi về (**RTT**).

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

### Dùng lại kết nối với keep-alive và connection pool
Kết nối đang mở không phải làm lại DNS, TCP và TLS, nên HTTP client và JDBC đều dùng **connection pool**. Bảng này đo với RTT khoảng 48 ms.

| Lần gọi | Tổng |
| --- | --- |
| Connection mới, DNS đã cache | 166 ms |
| Connection mới, DNS chưa cache | 217 ms |
| Request thứ hai, cùng connection | 52 ms |

### Ephemeral port, TIME_WAIT, Nagle và backlog của TCP
Bốn chi tiết dưới đây của TCP hay gây sự cố ở backend.

- Mở nhiều kết nối ngắn thì hết ephemeral port (32768–60999)
- Bên đóng trước giữ cổng ở **TIME_WAIT** 60 giây
- Nagle và delayed ACK gây trễ hàng chục ms, nên bật `TCP_NODELAY`
- Backlog đầy thì Linux bỏ SYN, client bị connect timeout

### Ý nghĩa của Connection refused, timed out và reset
Tên lỗi cho biết kết nối hỏng ở đâu. Bạn đặt connect timeout 1–2 giây, read timeout cao hơn p99 của bên kia.

| Java báo | Nghĩa là |
| --- | --- |
| `Connection refused` | Tới được máy, không có app nghe ở cổng đó |
| `Connect timed out` | SYN không có hồi âm do firewall hoặc sai IP |
| `Read timed out` | Đã nối được, bên kia trả lời chậm |
| `Connection reset` | Bên kia hoặc thiết bị giữa đường gửi RST |

### Idle timeout của load balancer, NAT và firewall
Các thiết bị này xoá kết nối rảnh quá **idle timeout** mà không báo. TCP keepalive của Linux sau 7200 giây mới dò nên quá muộn.

- ALB mặc định 60 giây, NAT Gateway và NLB 350 giây
- NAT Gateway và NLB trả RST ở lần gửi sau, Java báo `Connection reset`
- Firewall bỏ gói tin thì TCP gửi lại, treo khoảng 15 phút
- Đặt tuổi thọ kết nối ngắn hơn idle timeout và đặt `socketTimeout`

### Debug mạng bằng dig, curl, openssl, ss và tcpdump
Bạn kiểm DNS, thời gian mở TCP và TLS, trạng thái socket, rồi mới bắt gói tin.

- `dig +noall +answer host` cho biết IP và TTL
- `curl -w '...time_connect...'` cho biết bước nào chậm
- `openssl s_client -servername host` hiện chứng chỉ
- `ss -tan` hiện trạng thái socket, `tcpdump` cho biết ai gửi RST

### Ghi nhớ
- JVM nhớ kết quả DNS 30 giây, kết nối đang mở không hỏi lại DNS.
- Load balancer L4 chia tải theo kết nối, L7 chia theo request.
- HTTP/2 thường dùng một kết nối mỗi host nên L4 không chia đều được.
- Chứng chỉ hết hạn là sự cố mTLS rất hay gặp.
### Điểm phỏng vấn
- Connect khác read timeout? → Connect timeout tính lúc mở TCP, read timeout tính lúc chờ dữ liệu.
- TIME_WAIT là vấn đề khi nào? → Khi client mở nhiều kết nối ngắn, không keep-alive.
- DB failover mà service lỗi vài phút? → Pool vẫn giữ kết nối tới IP cũ, cần đặt `maxLifetime` ngắn.
### Lỗi thường gặp
- Không đặt connect timeout thì Linux thử lại SYN khoảng 2 phút.
- Pool giữ kết nối rảnh lâu hơn keep-alive timeout của server nên bị reset.
- Chỉnh `tcp_tw_reuse` thay vì dùng chung một client có keep-alive.
::::

Tám giờ sáng, service gọi API nội bộ qua một ALB của AWS báo vài chục lỗi `Connection reset` trong hai phút, rồi tự hết. Cùng giờ đó, job báo cáo treo 15 phút ở câu query đầu tiên tới PostgreSQL rồi mới báo lỗi. Chỉ buổi sáng mới bị, chạy lại thì được.

Hai lỗi này có chung một nguyên nhân là kết nối để không cả đêm.

## Mở kết nối HTTPS mới tốn ba vòng đi về (RTT)

Muốn biết vì sao người ta giữ kết nối qua đêm thì xem mở một kết nối mới tốn bao lâu. Lệnh này đo từng chặng của một lần gọi HTTPS:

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

## Idle timeout của ALB, NAT gây lỗi Connection reset

Giữa bạn và server còn có load balancer, NAT, firewall. Mỗi thiết bị nhớ các kết nối đi qua nó trong một bảng. Bảng có giới hạn nên kết nối nào quá lâu không truyền dữ liệu thì bị xoá, khoảng thời gian đó gọi là idle timeout. ALB mặc định xoá sau 60 giây, NAT Gateway và NLB của AWS là 350 giây. Pool trong app thường không hay biết, vẫn tưởng kết nối đó dùng được.

Buổi sáng, request đầu tiên trên mỗi kết nối cũ đi tới thiết bị đã xoá kết nối đó. ALB, NAT Gateway và NLB trả lời bằng một gói RST, và Java báo `Connection reset`. Khi pool đã bỏ hết các kết nối cũ thì lỗi cũng hết.

Cách sửa là để pool bỏ kết nối trước khi thiết bị kia xoá nó. Đi qua ALB 60 giây thì cho HTTP client bỏ kết nối đã rảnh quá 50 giây. Thêm một lần thử lại cho những request gọi hai lần cũng không sao, như GET. Đừng làm vậy với lệnh tạo đơn hàng.

## Firewall bỏ gói tin làm query treo 15 phút

Nhiều firewall không gửi RST khi gặp gói tin của kết nối đã xoá. Chúng bỏ gói tin và không báo gì. Job báo cáo mở một kết nối riêng từ hôm trước rồi giữ luôn, sáng ra gửi câu query và không có ai trả lời. Hệ điều hành tưởng mất gói nên gửi lại, giãn dần ra, và Linux chỉ bỏ cuộc sau khoảng 15 phút.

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

HikariCP kiểm tra kết nối trước khi đưa cho bạn, nên cái đã chết bị loại ngay từ đầu. `keepalive-time` kiểm tra kết nối rảnh mỗi 30 giây, nên thiết bị giữa đường luôn thấy kết nối có dữ liệu và không xoá. `socketTimeout` là giới hạn cuối cùng, quá 30 giây không có dữ liệu trả về thì báo lỗi. Có báo cáo chạy lâu hơn thế thì cho nó một datasource riêng với số lớn hơn.

## Phân biệt Connection refused, Connect timed out, Read timed out

`Connection refused` hiện ra gần như tức thì. Bạn đã tới được máy, nhưng không ai nghe ở cổng đó, thường là app chưa chạy hoặc sai cổng. `Connect timed out` thì ngược lại, gói tin đi rồi không có hồi âm, thường do firewall, security group hoặc sai IP. `Read timed out` là đã nối được, bên kia trả lời quá chậm.

Hai lỗi sau tương ứng với hai cái timeout bạn phải tự đặt. Connect timeout 1 tới 2 giây là đủ. Read timeout thì nhìn p99 của bên kia rồi cộng thêm một ít. Đừng để trống, vì nhiều client Java mặc định chờ mãi mãi. Khi vẫn không rõ ai cắt kết nối thì `tcpdump` cho thấy gói RST tới từ địa chỉ nào.

## Đặt max-lifetime cho DNS failover và tránh hết cổng do TIME_WAIT

Database chuyển sang máy dự phòng bằng cách đổi DNS, mà service vẫn lỗi thêm vài phút. DNS chỉ được hỏi khi mở kết nối mới, và JVM còn nhớ câu trả lời thêm 30 giây. Những kết nối đang mở vẫn nối tới máy cũ cho tới khi hết tuổi thọ. Đây là thêm một lý do để đặt `max-lifetime` ngắn.

Không dùng lại kết nối thì gặp lỗi khác. Mỗi request mở một kết nối mới thì bên gọi hết cổng, lỗi là `Cannot assign requested address`. Mỗi kết nối đóng xong còn chiếm cổng 60 giây ở trạng thái TIME_WAIT. Dùng chung một HTTP client cho cả app là tránh được lỗi này, không cần chỉnh kernel.

## Bài tập

### Bài 1: Lỗi Connection reset qua ALB lúc 8 giờ sáng

Service gọi API nội bộ qua ALB, sáng nào lúc 8:00 cũng có khoảng 40 lỗi `Connection reset` trong 2 phút đầu. Pool của HTTP client không đặt hạn cho kết nối rảnh. AI đề xuất tăng số lần thử lại lên 5. Bạn trả lời thế nào?

::::deep[Lời giải Bài 1]
Thử lại 5 lần có thể vẫn trúng 5 kết nối chết liên tiếp, vì cả pool đều để không từ đêm. Nó cũng nguy hiểm với POST: bạn không biết request trước đã được xử lý hay chưa.

ALB bỏ kết nối rảnh sau 60 giây còn pool thì giữ mãi. Cho pool bỏ kết nối đã rảnh quá 50 giây, và thử lại đúng một lần trên kết nối mới, chỉ với request gọi lại được an toàn.

Muốn chắc thì xem lỗi có rơi đúng vào request đầu tiên của mỗi kết nối không, và `tcpdump` có thấy RST tới từ địa chỉ của ALB không.
::::

### Bài 2: Lỗi Connect timed out sau khi đổi security group

Vừa đổi security group xong, service báo `Connect timed out` khi nối tới database. Vì sao lại là timeout mà không phải refused, và bạn kiểm theo thứ tự nào?

::::deep[Lời giải Bài 2]
Security group bỏ gói tin mà không trả lời gì, nên bên gọi chỉ biết chờ. Muốn có refused thì gói tin phải tới được máy, rồi máy đó trả lời là không ai nghe cổng này.

Xem `dig` tên database có ra đúng IP không. Rồi chạy `nc -vz -w 2 db-host 5432` ngay từ máy chạy app, vì chạy từ laptop thì đi đường khác. Vẫn treo thì mở rule inbound của database, xem có cho security group của app vào cổng 5432 không.
::::

Phần chọn số cho pool có ở [Connection pool và HikariCP](https://steelreed.com/posts/connection-pool-hikaricp/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| round trip time (RTT) | /raʊnd trɪp taɪm/ | thời gian một vòng đi về | "A fresh HTTPS call costs about three round trips before the first byte." |
| ephemeral port | /ɪˈfem.ər.əl pɔːrt/ | port tạm phía client | "We ran out of ephemeral ports because every request opened a new connection." |
| connection reset | /kəˈnek.ʃən ˌriːˈset/ | kết nối bị huỷ bằng RST | "The reset came from the load balancer, not from our service." |
| black-holed | /ˈblæk.hoʊld/ | gói tin bị bỏ, không có phản hồi | "Our SYNs were black-holed by the security group, so we saw connect timeouts." |
| idle timeout | /ˈaɪ.dəl ˈtaɪm.aʊt/ | thời gian rảnh tối đa | "The NAT gateway's idle timeout is shorter than our pool's max lifetime." |
| TLS termination | /ˌtiː.elˈes ˌtɝː.mɪˈneɪ.ʃən/ | giải mã TLS tại một điểm | "We terminate TLS at the ingress and use mTLS inside the mesh." |
| head-of-line blocking | /hed əv laɪn ˈblɑː.kɪŋ/ | nghẽn đầu hàng | "HTTP/2 still suffers TCP-level head-of-line blocking on lossy networks." |
| path MTU discovery | /pæθ ˌem.tiːˈjuː dɪˈskʌv.ər.i/ | dò kích thước gói tối đa | "Blocking ICMP broke path MTU discovery, so large responses hung." |
