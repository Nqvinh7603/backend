---
title: "Mạng máy tính cho backend: DNS, TCP, TLS và cách debug kết nối"
description: "Một lần gọi API đi qua DNS, TCP, TLS 1.3 và keep-alive ra sao, những điều TCP phải biết, connect và read timeout, load balancer L4/L7, NAT, MTU, mTLS, và bộ công cụ dig, curl, ss, tcpdump, openssl."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [networking, tcp, dns, tls, load-balancer, debugging]
---

"Connection reset", "connect timed out", request treo 15 phút sau một đêm rảnh: dev backend phải tự đọc được các lỗi này. Bài này đi theo một lần gọi API từ DNS tới byte cuối và chỉ cách khoanh vùng lỗi bằng `curl`, `dig`, `ss`, `tcpdump`, `openssl`. Số liệu từ máy mình (macOS, JDK 21.0.13, curl tới `example.com`).

:::summary
- HTTPS mới tốn DNS + 3 RTT (TCP, TLS 1.3, request): ~166 ms; dùng lại connection ~52 ms.
- JVM cache DNS 30 giây; connection đang mở không bao giờ hỏi lại DNS.
- Refused: không ai nghe port. Connect timeout: SYN vào hư không. Reset: ai đó huỷ connection.
- TIME_WAIT (Linux 60 giây) chỉ làm cạn port ở bên gọi nhiều connection ngắn.
- L4 cân bằng theo connection, L7 theo request; LB, NAT, firewall lặng lẽ xoá connection rảnh.
- Bẫy số 1: connection trong pool rảnh lâu hơn idle timeout của NAT/LB; đặt tuổi thọ ngắn hơn.

**Hình dung:** gọi API như gửi hàng: tra địa chỉ (DNS), qua cổng (TCP), trình giấy tờ (TLS), rồi chở hàng (HTTP). Giữ xe cho chuyến sau (keep-alive) thì bỏ được ba bước đầu.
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

## 1. Chuyện gì xảy ra khi gọi một API

**Ý chính:** mỗi bước DNS, TCP, TLS tốn khoảng một RTT, nên dùng lại connection là cách tăng tốc rẻ nhất.

```mermaid
sequenceDiagram
  participant C as Client
  participant D as DNS resolver
  participant S as Server
  C->>D: A/AAAA api.example.com?
  D-->>C: 104.20.23.154 (TTL 300)
  C->>S: SYN
  S-->>C: SYN-ACK
  C->>S: ACK + TLS ClientHello (SNI, ALPN, key share)
  S-->>C: ServerHello + Certificate + Finished
  C->>S: Finished + GET /orders
  S-->>C: 200 OK (connection giữ lại để dùng tiếp)
```

| Lần gọi (`curl -w`) | TCP xong | TLS xong | Tổng |
| --- | --- | --- | --- |
| Connection mới, DNS đã cache | 47,9 ms | 106,6 ms | 166,1 ms |
| Cùng connection | 0 | 0 | 52,1 ms |

RTT ~48 ms. Keep-alive cắt 166 ms xuống 52 ms, nên HTTP client và JDBC đều dùng **connection pool** ([HikariCP](/posts/connection-pool-hikaricp)).

:::pitfall[JVM cache DNS, và connection đang mở không bao giờ hỏi lại DNS]{level=senior}
Cache cấu hình bằng **security property** `networkaddress.cache.ttl` trong `java.security` (không phải `-D`): JDK 21 cache **30 giây** khi không có SecurityManager, **mãi mãi** khi có; lookup lỗi cache 10 giây (`negative.ttl`).

DNS chỉ được hỏi khi **mở connection mới**: DB failover bằng đổi CNAME (như RDS) thì pool vẫn giữ IP cũ. Cần TTL ngắn và `maxLifetime`.
:::

::::deep[DNS của JVM, Kubernetes ndots và TLS 1.3 handshake]
**Số đo đầy đủ**

Đo bằng `curl -w` (mốc tính từ lúc bắt đầu, không phải từng đoạn):

| Lần gọi | DNS xong | TCP xong | TLS xong | Byte đầu (TTFB) | Tổng |
| --- | --- | --- | --- | --- | --- |
| Connection mới, DNS đã cache ở OS | 1,9 ms | 47,9 ms | 106,6 ms | 166,0 ms | 166,1 ms |
| Connection mới, DNS chưa cache | 32,2 ms | 76,5 ms | 159,6 ms | 217,0 ms | 217,2 ms |
| Request thứ hai trên cùng connection | 0 | 0 | 0 | 51,7 ms | 52,1 ms |

**DNS**
- DNS đổi tên thành IP; câu trả lời có **TTL** (được cache bao lâu). Đường đi: cache trong app → resolver của OS → recursive resolver → root → TLD → authoritative server.
- Mình đo: lookup đầu 43 ms, lần hai 0 ms.
- Đặt TTL của JVM: sửa `$JAVA_HOME/conf/security/java.security`, hoặc gọi `Security.setProperty("networkaddress.cache.ttl", "10")` trước lookup đầu tiên. `-Dsun.net.inetaddr.ttl` là cách cũ, không chính thức.
- File `java.security` của JDK 21 còn có `networkaddress.cache.stale.ttl` (mặc định 0): cho dùng tạm kết quả cũ khi resolver không trả lời.
- Kubernetes đặt `ndots:5` trong pod: tên ít hơn 5 dấu chấm được thử ghép với từng search domain trước, một lần gọi ra ngoài thành 4–5 lookup. Dùng tên có dấu chấm cuối (`api.stripe.com.`) hoặc hạ `ndots` trong `dnsConfig`.
- Ba RTT trong bảng: TCP 1 RTT, TLS 1.3 thêm 1 RTT, request thêm 1 RTT. Connection pool là bể connection mở sẵn, xem [Connection pool và HikariCP](/posts/connection-pool-hikaricp).

**TLS 1.3 handshake**
- **ClientHello** gửi kèm **key share** (khoá tạm ECDHE) ngay từ đầu, nên TLS 1.3 cần 1 RTT; TLS 1.2 cần 2.
- **SNI**: tên host gửi dạng rõ để server chọn đúng certificate; thiếu SNI dễ gặp lỗi `hostname mismatch`.
- **ALPN**: chọn `h2` hay `http/1.1` ngay trong bắt tay.
- Client kiểm tra chuỗi certificate tới CA tin cậy, hạn dùng, tên host khớp SAN.
- **0-RTT** (kết nối lại bằng session ticket) gửi dữ liệu ngay gói đầu nhưng có thể bị **phát lại** (replay): chỉ cho request idempotent.
- `openssl s_client -connect example.com:443 -servername example.com -brief` của mình in: `TLSv1.3`, cipher `TLS_AES_256_GCM_SHA384`, nhóm trao đổi khoá `X25519MLKEM768` (lai cổ điển và hậu lượng tử), `Verification: OK`.

Chi tiết về mã hoá, forward secrecy và vì sao chỉ bật TLS 1.2/1.3 ở bài [web và HTTP](/posts/web-va-rest-api).
::::

## 2. TCP: những điều backend phải biết

**Ý chính:** sáu chi tiết TCP gây phần lớn sự cố ở backend.

| Khái niệm | Nghĩa | Khi nào cắn |
| --- | --- | --- |
| **Ephemeral port** | Port nguồn client tự chọn, Linux 32768–60999 | Nhiều connection ngắn tới **cùng** đích: `Cannot assign requested address` |
| **TIME_WAIT** | Bên đóng trước giữ socket 2×MSL (Linux 60 giây) | Hàng chục nghìn socket ở client khi không keep-alive |
| **Nagle** | Gom các lần ghi nhỏ, chờ ACK | Gặp **delayed ACK**: trễ hàng chục ms; dùng `TCP_NODELAY` |
| **Backlog** | Connection đã bắt tay, app chưa `accept()` | Đầy thì Linux bỏ SYN, client connect timeout |
| **FIN** | Đóng lịch sự | Bên kia `read()` trả `-1` |
| **RST** | Huỷ ngay | Bên kia nhận `Connection reset` |

:::tradeoff[Chỉnh kernel cho TIME_WAIT hay sửa ở ứng dụng]{level=senior}
`net.ipv4.tcp_tw_reuse` và nới `ip_local_port_range` chỉ là thuốc giảm đau. Gốc bệnh thường là mỗi request một connection: dùng chung HTTP client, keep-alive tới upstream ([reverse proxy](/posts/reverse-proxy-nginx-routing)), dùng pool.
:::

::::deep[TIME_WAIT, backlog, Nagle và delayed ACK]
- TIME_WAIT giữ socket để gói lạc không lẫn vào connection mới. `tcp_tw_reuse` dùng lại socket TIME_WAIT cho connection đi ra. Đừng tìm `tcp_tw_recycle`: nó hỏng với client sau NAT và đã bị gỡ khỏi Linux 4.12.
- FIN nghĩa là "tôi gửi xong rồi"; RST nghĩa là "connection này không tồn tại / bỏ đi". Backlog đầy thì client connect chậm hoặc timeout.
- Giới hạn port và file descriptor chi tiết ở [I/O model và epoll](/posts/io-model-epoll-va-file-descriptor).
- Linux có hai hàng: SYN queue (đang bắt tay) và **accept queue** (đã xong, chờ `accept()`). Kích thước accept queue = `min(backlog app truyền vào listen(), net.core.somaxconn)`; `somaxconn` mặc định 4096 từ Linux 5.4 (trước đó 128). Tomcat truyền `server.tomcat.accept-count` (mặc định 100).
- Xem: `ss -lnt` với socket LISTEN, cột `Recv-Q` là số connection đang chờ accept, `Send-Q` là kích thước backlog. Bộ đếm tràn: `nstat -az TcpExtListenOverflows` hoặc `netstat -s | grep -i listen`.
- Accept queue đầy thường nghĩa là app không theo kịp (hết worker, GC dài); tăng backlog chỉ làm client chờ lâu hơn.
- Nagle + delayed ACK: client ghi header rồi body thành hai lần nhỏ. Nagle giữ lần thứ hai chờ ACK, bên kia hoãn ACK (Linux tới khoảng 40 ms). Mỗi request chậm thêm một khoảng cố định. Code tự viết bằng `Socket` thì gọi `setTcpNoDelay(true)` và gom dữ liệu thành một lần ghi.
::::

## 3. Connect timeout, read timeout và các lỗi hay gặp

**Ý chính:** đọc đúng tên lỗi là khoanh được tầng gây lỗi.

Chương trình JDK 21 ở Bài tập 2 tạo từng tình huống:

| Tình huống | Java báo | Đo | Nghĩa là |
| --- | --- | --- | --- |
| Không ai nghe port | `ConnectException: Connection refused` | 7 ms | Tới được máy, kernel trả RST (hoặc firewall REJECT) |
| SYN vào hư không (`10.255.255.1`) | `SocketTimeoutException: Connect timed out` | 1001 ms (timeout 1 s) | Firewall DROP, máy chết, IP sai, backlog đầy |
| Server nhận nhưng không trả lời | `SocketTimeoutException: Read timed out` | 504 ms (timeout 500 ms) | Bên kia chậm hoặc treo |
| Server đóng với `SO_LINGER=0` | `SocketException: Connection reset` | 1 ms | Bên kia gửi RST |
| Server đóng bình thường | `read()` trả `-1`; ghi tiếp thì `Broken pipe` | — | FIN, rồi RST khi ta cố ghi |

**Connect timeout** đặt 1–2 giây; **read timeout** đặt theo p99 của bên kia ([timeout và retry](/posts/timeout-retry-va-circuit-breaker)).

:::pitfall[Connection reset ngay sau một khoảng rảnh: connection cũ trong pool]{level=mid}
Request đầu sau vài phút rảnh báo `Connection reset` (Apache HttpClient: `NoHttpResponseException`): server hoặc LB đã đóng connection keep-alive rảnh, pool vẫn đem ra dùng.

Chữa: pool loại connection rảnh **trước** keep-alive timeout của server, retry một lần với request idempotent.
:::

::::deep[Connect và read timeout đo cái gì]
- Connect timeout đo việc mở TCP (client HTTP thường gộp cả TLS). Read timeout đo khoảng chờ giữa hai lần nhận dữ liệu.
- Không có connect timeout thì Linux thử lại SYN (`tcp_syn_retries=6`) khoảng 2 phút mới bỏ. Chọn giá trị và retry ở [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
- Lỗi reset sau khoảng rảnh: request sau lại bình thường; ví dụ server đóng connection rảnh sau 60 giây.
::::

## 4. Load balancer L4, L7, NAT và MTU

**Ý chính:** mỗi thiết bị giữa đường có idle timeout riêng; quên connection thì drop gói hoặc trả RST.

| | L4 (TCP/UDP) | L7 (HTTP) |
| --- | --- | --- |
| Nhìn thấy | IP, port | URL, header, cookie, từng request HTTP/2 |
| Cân bằng theo | Connection | Request |
| TLS | Chuyển nguyên (passthrough) hoặc terminate | Terminate để đọc HTTP |
| Ví dụ | AWS NLB, `kube-proxy` (Service ClusterIP) | AWS ALB, Nginx, Envoy, ingress |

L4 cân bằng theo connection nên connection sống lâu (HTTP/2, gRPC, pool JDBC) bám mãi một backend ([giao tiếp đồng bộ](/posts/giao-tiep-dong-bo-rest-grpc-http2)).

:::pitfall[Idle timeout của NAT, LB làm connection DB treo hàng chục phút]{level=senior}
AWS: NAT Gateway và NLB xoá connection rảnh sau 350 giây, ALB 60 giây; TCP keepalive Linux chỉ thăm dò sau **7200 giây**. Connection JDBC rảnh 10 phút "chết lặng", query sau treo khoảng 15 phút (`tcp_retries2=15`) nếu không có read timeout.

Chữa: `maxLifetime` ngắn hơn mọi timeout giữa đường, `keepaliveTime`, và luôn có socket/query timeout.
:::

**MTU** Ethernet 1500 byte (**MSS** 1460). Firewall chặn ICMP "fragmentation needed" thì request nhỏ chạy, response lớn treo.

:::til[Lỗi MTU thử được bằng ping không cho phân mảnh]{level=senior}
Linux: `ping -M do -s 1472 host` (1472 + 28 byte header = 1500); macOS: `ping -D -s 1472 host`. Giảm dần tới khi qua được là biết MTU thật.
:::

::::deep[NAT, conntrack và MTU]
- NAT đổi IP:port riêng thành IP công khai. **conntrack** của Linux là bảng theo dõi connection, dùng cho NAT và `kube-proxy`; mỗi connection một dòng. Rảnh quá idle timeout thì dòng bị xoá: gói sau bị drop hoặc nhận RST. Bảng đầy thì kernel log `nf_conntrack: table full, dropping packet`.
- Bẫy gRPC trên Kubernetes chi tiết ở [bài giao tiếp đồng bộ](/posts/giao-tiep-dong-bo-rest-grpc-http2).
- Pitfall NAT: TCP gửi lại khi không ai trả lời; `keepaliveTime` giữ connection rảnh còn sống. Chi tiết ở [Connection pool và HikariCP](/posts/connection-pool-hikaricp).
- MTU là gói lớn nhất một chặng truyền được; MSS là phần còn lại sau header IPv4 + TCP. VPN, overlay (VXLAN thêm 50 byte) làm MTU nhỏ hơn. Lỗi ICMP bị chặn làm Path MTU Discovery hỏng.
- Mình chưa thử ping MTU trên đường mạng có lỗi MTU thật.
::::

## 5. HTTP/1.1, HTTP/2, HTTP/3 ở tầng transport và mTLS

**Ý chính:** phiên bản HTTP quyết định số connection và tuổi thọ của chúng; mTLS thêm bước server kiểm tra certificate của client.

| Phiên bản | Connection | Điểm cần nhớ |
| --- | --- | --- |
| **HTTP/1.1** | Một request mỗi lúc, cần pool nhiều connection mỗi host | — |
| **HTTP/2** | Nhiều stream, thường một connection mỗi host | Head-of-line blocking ở TCP; L4 LB không chia được |
| **HTTP/3** | **QUIC** (UDP), định danh bằng connection ID | Đổi mạng không đứt; luôn có đường lùi về TCP |

**mTLS**: server đòi client trình certificate do CA nội bộ ký (zero-trust). Java: **keystore** chứa cert và private key của mình, **truststore** chứa CA mình tin; Spring Boot 3.1+ gom vào `spring.ssl.bundle`.

:::pitfall[Certificate hết hạn là sự cố mTLS phổ biến nhất]{level=mid}
Mọi lời gọi giữa service đồng loạt lỗi `certificate_expired` hoặc `bad_certificate`. Tự động xoay vòng, cảnh báo trước vài tuần, kiểm tra bằng `openssl s_client -connect host:443 -servername host | openssl x509 -noout -dates`.
:::

::::deep[HTTP/3, mTLS và service mesh]
- HTTP/2: mất một gói thì mọi stream chờ. HTTP/3 gộp bắt tay transport và TLS; firewall hay chặn UDP nên client cần đường lùi về TCP.
- Bảng so sánh đầy đủ ở [web và HTTP](/posts/web-va-rest-api); REST hay gRPC trên HTTP/2 ở [giao tiếp đồng bộ](/posts/giao-tiep-dong-bo-rest-grpc-http2).
- Zero-trust: không tin ai chỉ vì cùng mạng. Service mesh (Istio, Linkerd) tự cấp và xoay vòng certificate; ngoài mesh dùng cert-manager.
::::

## 6. Bộ công cụ debug

**Ý chính:** đi từ dưới lên: `dig` → `curl`, `openssl` → `ss` → `tcpdump`.

| Câu hỏi | Công cụ |
| --- | --- |
| Tên ra IP nào, TTL | `dig` |
| Chậm ở pha nào | `curl -w` |
| Certificate, TLS, ALPN | `openssl s_client` |
| Socket ở trạng thái gì | `ss` |
| Ai gửi RST | `tcpdump` |

:::til[curl đếm số connection mới bằng num_connects]{level=mid}
Thêm `%{num_connects}` vào `-w` và gọi hai URL trong một lệnh: lần đầu in `1`, lần hai in `0` với DNS, connect, TLS bằng 0, tức connection được dùng lại.
:::

::::deep[Lệnh debug đầy đủ, Wireshark và những gì chưa thử]
| Câu hỏi | Lệnh |
| --- | --- |
| Tên ra IP nào, TTL còn bao lâu | `dig +noall +answer api.example.com`, `dig +trace`, `dig @10.0.0.2 name` (hỏi resolver cụ thể) |
| Chậm ở pha nào | `curl -o /dev/null -sS -w '...time_connect...' URL`, `curl -v --trace-time URL` |
| Bỏ qua DNS, gọi thẳng một IP | `curl --resolve api.example.com:443:10.0.1.5 https://api.example.com/` |
| Certificate, TLS version, ALPN | `openssl s_client -connect host:443 -servername host -alpn h2` |
| Socket đang ở trạng thái gì | `ss -tan state time-wait \| wc -l`, `ss -tnp dst :5432`, `ss -ti` (RTT, retransmit); macOS: `netstat -an` |
| Ai gửi RST, SYN có ra không | `sudo tcpdump -i any -nn 'port 5432 and (tcp[tcpflags] & (tcp-syn\|tcp-rst) != 0)'` |

- `tcpdump -w file.pcap` rồi mở bằng **Wireshark**: lọc `tcp.flags.reset == 1` tìm ai gửi RST, `tcp.analysis.retransmission` tìm gói phải gửi lại.
- Mình chưa chạy `ss` (macOS không có), `tcpdump` (cần sudo) và các tham số kernel Linux; cần thử lại trên máy Linux.
::::

## Bài tập

### Bài 1: Đọc bảng thời gian của `curl -w`

Chạy lệnh dưới đây ba lần, rồi trả lời: RTT tới server là bao nhiêu, TLS tốn mấy RTT, server xử lý mất bao lâu? Nếu `time_connect` là 3 giây, `time_appconnect − time_connect` là 2 giây, hoặc `time_starttransfer − time_appconnect` là 2 giây, thì mỗi trường hợp nghi ngờ gì?

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total} new=%{num_connects}\n' https://example.com/
```

::::deep[Lời giải bài 1]
Kết quả của mình: `dns=0.001857 connect=0.047921 tls=0.106648 ttfb=0.165987 total=0.166090 new=1`.

Các mốc cộng dồn từ lúc bắt đầu, nên lấy hiệu:

| Pha | Cách tính | Kết quả |
| --- | --- | --- |
| DNS | `dns` | 1,9 ms (đã cache ở OS; lần đầu chưa cache là 32 ms) |
| TCP handshake | `connect − dns` | 46 ms ≈ 1 RTT |
| TLS 1.3 | `tls − connect` | 59 ms ≈ 1 RTT + chút CPU |
| Request tới byte đầu | `ttfb − tls` | 59 ms ≈ 1 RTT + thời gian server |
| Tải body | `total − ttfb` | 0,1 ms (trang nhỏ) |

RTT khoảng 46–48 ms, nên server (CDN) xử lý chỉ vài ms. Ba trường hợp bất thường:

- **connect = 3 s**: SYN bị mất và gửi lại (Linux chờ 1 s rồi tăng dần), backlog server đầy, hoặc firewall drop. `tcpdump` sẽ thấy nhiều SYN không có SYN-ACK.
- **TLS = 2 s**: server thiếu CPU cho handshake, hoặc client kiểm tra OCSP/CRL chậm. Dùng `openssl s_client` để tách khỏi app.
- **ttfb − tls = 2 s**: mạng ổn, chính ứng dụng chậm. Chuyển sang [distributed tracing](/posts/distributed-tracing-opentelemetry).

`new=0` và ba mốc đầu bằng 0 nghĩa là request đi trên connection cũ (52 ms ở lần đo của mình).
::::

### Bài 2: Phân biệt "connection reset" và "connect timeout"

Viết chương trình Java tạo lại năm tình huống ở mục 3. Sau đó chẩn đoán: (a) service báo `Connect timed out` tới DB sau khi đổi security group; (b) service báo `Connection reset` lác đác vào buổi sáng khi gọi một API nội bộ qua ALB.

::::deep[Lời giải bài 2: code và chẩn đoán]
```java
// Trích phần cốt lõi; ba tình huống còn lại (refused, read timeout, FIN) viết tương tự
try (Socket s = new Socket()) {                       // SYN vào hư không
    start(); s.connect(new InetSocketAddress("10.255.255.1", 80), 1000);
} catch (IOException e) { System.out.println("connect : " + e + " after " + ms()); }

try (ServerSocket server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
    Thread srv = Thread.ofPlatform().start(() -> {    // server huỷ connection bằng RST
        try { Socket c = server.accept(); c.setSoLinger(true, 0); c.close(); } catch (Exception ignored) {}
    });
    try (Socket s = new Socket()) {
        s.connect(server.getLocalSocketAddress(), 1000); srv.join(); Thread.sleep(100);
        start(); s.getInputStream().read();
    } catch (IOException e) { System.out.println("rst     : " + e + " after " + ms()); }
}
// Read timeout: server accept() rồi ngủ, client setSoTimeout(500) rồi read().
// FIN: server close() bình thường, client read() trả -1, ghi tiếp thì Broken pipe.
```

Kết quả trên JDK 21.0.13 (macOS):

```text
refused : java.net.ConnectException: Connection refused (connect failed) after 7 ms
connect : java.net.SocketTimeoutException: Connect timed out after 1001 ms
read    : java.net.SocketTimeoutException: Read timed out after 504 ms
rst     : java.net.SocketException: Connection reset after 1 ms
fin     : read returned -1
fin     : write after FIN -> java.net.SocketException: Broken pipe
```

**(a) Connect timeout sau khi đổi security group.** Security group **drop** gói chứ không trả RST, nên client thấy timeout chứ không phải refused. Kiểm tra: `dig` tên DB ra đúng IP chưa; `nc -vz -w 2 db-host 5432` từ chính máy app; `tcpdump` thấy SYN ra mà không có SYN-ACK; rồi rà inbound rule và NACL. Nếu là `Connection refused` thì mạng thông, chỉ là DB không nghe port đó.

**(b) Reset lác đác buổi sáng qua ALB.** Lác đác và sau khoảng rảnh gợi ý connection keep-alive cũ: ALB đóng connection rảnh sau 60 giây, pool client vẫn dùng lại. Xác nhận: lỗi chỉ ở request đầu trên mỗi connection, `tcpdump` thấy RST từ phía LB. Sửa: idle eviction của pool ngắn hơn idle timeout của ALB, retry một lần cho request idempotent. Reset giữa lúc tải cao thì nghĩ tới backend crash, deploy không drain connection, hoặc conntrack đầy.
::::

## Ghi nhớ

- [ ] Kể được các RTT của một lần gọi HTTPS mới và vì sao keep-alive cắt ~2/3 thời gian.
- [ ] Biết JVM cache DNS bao lâu, cấu hình ở đâu, vì sao pool không thấy DNS đổi.
- [ ] Phân biệt refused, connect timeout, read timeout, reset và tầng gây ra mỗi lỗi.
- [ ] Sửa TIME_WAIT ở ứng dụng (keep-alive, pool) trước khi chỉnh kernel.
- [ ] Đặt `maxLifetime` và keepalive ngắn hơn idle timeout của LB/NAT.
- [ ] Dùng được `curl -w`, `dig`, `openssl s_client`, `ss`, `tcpdump` để khoanh vùng lỗi.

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
